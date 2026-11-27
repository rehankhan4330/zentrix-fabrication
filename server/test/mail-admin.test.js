import { test, before, after, beforeEach, describe } from 'node:test';
import assert from 'node:assert/strict';
import { setupDb, teardownDb, clearDb } from './helpers.js';

const { createMailer, buildLeadEmail } = await import('../src/services/mailer.js');
const { ensureAdminFromEnv } = await import('../src/services/adminBootstrap.js');
const { Admin } = await import('../src/models/Admin.js');

const quiet = { log() {}, warn() {} };
const smtp = { host: '', port: 587, user: '', pass: '' };
const lead = { name: 'Ravi', phone: '9876543210', jobType: 'glass-work', city: 'Test', channel: 'meta' };

function fakeFetch(status = 200, body = { id: 'x' }) {
  const calls = [];
  const fn = async (url, opts) => {
    calls.push({ url, opts });
    return { ok: status < 300, status, json: async () => body };
  };
  fn.calls = calls;
  return fn;
}

describe('mailer', () => {
  test('resend: posts to the Resend API with bearer key, from, and all recipients', async () => {
    const f = fakeFetch();
    const m = createMailer(
      { transport: 'resend', resendApiKey: 're_test_key', from: 'Leads <leads@example.com>', notify: 'a@example.com, b@example.com' },
      smtp,
      { fetchImpl: f, logger: quiet }
    );
    assert.equal(m.enabled, true);
    assert.equal(await m.send(buildLeadEmail(lead)), true);
    const { url, opts } = f.calls[0];
    assert.equal(url, 'https://api.resend.com/emails');
    assert.equal(opts.headers.Authorization, 'Bearer re_test_key');
    const body = JSON.parse(opts.body);
    assert.deepEqual(body.to, ['a@example.com', 'b@example.com']);
    assert.equal(body.from, 'Leads <leads@example.com>');
    assert.match(body.subject, /Ravi \(Glass work\)/);
    assert.match(body.text, /Phone: 9876543210/);
  });

  test('resend error is reported without the key', async () => {
    const m = createMailer(
      { transport: 'resend', resendApiKey: 're_secret', from: 'x@example.com', notify: 'a@example.com' },
      smtp,
      { fetchImpl: fakeFetch(403, { name: 'validation_error', message: 'domain not verified' }), logger: quiet }
    );
    await assert.rejects(m.send({ subject: 's', text: 't' }), (err) => {
      assert.match(err.message, /403: domain not verified/);
      assert.ok(!err.message.includes('re_secret'));
      return true;
    });
  });

  test('disabled states never call fetch', async () => {
    const f = fakeFetch();
    const cases = [
      [{ transport: 'none', notify: 'a@example.com', from: 'x@example.com' }, /off/],
      [{ transport: 'resend', notify: '', from: 'x@example.com', resendApiKey: 'k' }, /LEAD_NOTIFY_EMAIL/],
      [{ transport: 'resend', notify: 'a@example.com', from: '', resendApiKey: 'k' }, /MAIL_FROM/],
      [{ transport: 'resend', notify: 'a@example.com', from: 'x@example.com', resendApiKey: '' }, /RESEND_API_KEY/],
      [{ transport: 'carrier-pigeon', notify: 'a@example.com', from: 'x@example.com' }, /unknown MAIL_TRANSPORT/],
    ];
    for (const [cfg, rx] of cases) {
      const m = createMailer(cfg, smtp, { fetchImpl: f, logger: quiet });
      assert.equal(m.enabled, false);
      assert.match(m.describe(), rx);
      assert.equal(await m.send({ subject: 's', text: 't' }), false);
    }
    assert.equal(f.calls.length, 0);
  });

  test('fake / console transport only logs, never calls fetch', async () => {
    for (const transport of ['fake', 'console']) {
      const lines = [];
      const f = fakeFetch();
      const m = createMailer({ transport, notify: 'a@example.com' }, smtp, {
        fetchImpl: f,
        logger: { log: (l) => lines.push(l), warn() {} },
      });
      assert.equal(await m.send({ subject: 'Hello', text: 't' }), true);
      assert.match(lines[0], /would send "Hello"/);
      assert.equal(f.calls.length, 0);
    }
  });
});

describe('ensureAdminFromEnv', () => {
  before(setupDb);
  after(teardownDb);
  beforeEach(clearDb);

  test('creates the admin once, then leaves it alone', async () => {
    const env = { email: 'owner@example.com', password: 'long-enough-pass' };
    assert.equal(await ensureAdminFromEnv(env, quiet), 'created');
    assert.equal(await ensureAdminFromEnv(env, quiet), 'exists');
    assert.equal(await Admin.countDocuments(), 1);
    assert.equal(await ensureAdminFromEnv({ ...env, password: 'another-password' }, quiet), 'differs');
  });

  test('skips incomplete, invalid or weak values', async () => {
    assert.equal(await ensureAdminFromEnv({ email: '', password: '' }, quiet), 'skipped');
    assert.equal(await ensureAdminFromEnv({ email: 'owner@example.com', password: '' }, quiet), 'incomplete');
    assert.equal(await ensureAdminFromEnv({ email: 'not-an-email', password: 'long-enough-pass' }, quiet), 'invalid');
    assert.equal(await ensureAdminFromEnv({ email: 'owner@example.com', password: 'short' }, quiet), 'weak');
    assert.equal(await Admin.countDocuments(), 0);
  });
});
