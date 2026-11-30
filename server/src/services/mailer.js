/**
 * Lead notification e-mails.
 *   MAIL_TRANSPORT=resend   -> Resend HTTP API (RESEND_API_KEY)
 *   MAIL_TRANSPORT=smtp     -> nodemailer (SMTP_HOST / SMTP_PORT / SMTP_USER / SMTP_PASS)
 *   MAIL_TRANSPORT=fake     -> only logs that a mail would be sent (dev); "console" works too
 *   MAIL_TRANSPORT=none     -> off
 * Recipients: LEAD_NOTIFY_EMAIL (comma separated). Sender: MAIL_FROM.
 * Failures are logged (never the API key) and never break the enquiry request.
 */
import { config } from '../config.js';

const OFF = new Set(['', 'none', 'off', 'disabled', 'false', '0']);
const LOG_ONLY = new Set(['console', 'log', 'fake']); // "fake" = dev/test mode, nothing is sent

const JOB_LABELS = {
  'shop-racks': 'Shop racks',
  'display-counter': 'Display counter',
  'glass-work': 'Glass work',
  'window-grills': 'Window grills',
  'steel-fabrication': 'Steel fabrication',
  other: 'Other',
  'staircase-railing': 'Staircase railing',
  'glass-railing': 'Glass railing',
  'cylinder-trolley': 'Gas cylinder trolley',
  'ss-table': 'SS table or frame',
  'food-cart': 'SS food cart',
  'other-steel': 'Other steel work',
};

const FIELDS = [
  ['name', 'Name'],
  ['phone', 'Phone'],
  ['jobType', 'Job'],
  ['shopType', 'Shop type'],
  ['city', 'City / area'],
  ['size', 'Shop size'],
  ['message', 'Message'],
  ['channel', 'Channel'],
  ['utmSource', 'utm_source'],
  ['utmCampaign', 'utm_campaign'],
  ['landingPath', 'Landing page'],
];

export function buildLeadEmail(e) {
  const job = JOB_LABELS[e.jobType] || 'General';
  const lines = FIELDS.filter(([k]) => e[k]).map(([k, label]) => `${label}: ${k === 'jobType' ? job : e[k]}`);
  return {
    subject: `New enquiry: ${e.name} (${job})`,
    text: `${lines.join('\n')}\n\nCall back: +91${e.phone}\nOpen the admin panel to update the status.`,
  };
}

/**
 * @param {typeof config.mail} mail
 * @param {typeof config.smtp} smtp
 * @param {{ fetchImpl?: typeof fetch, logger?: Console }} deps
 */
export function createMailer(mail = config.mail, smtp = config.smtp, { fetchImpl = globalThis.fetch, logger = console } = {}) {
  const transport = String(mail.transport || '').trim().toLowerCase();
  const to = String(mail.notify || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  let reason = null;
  if (OFF.has(transport)) reason = 'off (MAIL_TRANSPORT=none)';
  else if (!to.length) reason = 'LEAD_NOTIFY_EMAIL is empty';
  else if (LOG_ONLY.has(transport)) reason = null;
  else if (!mail.from) reason = 'MAIL_FROM is empty';
  else if (transport === 'resend') reason = mail.resendApiKey ? null : 'RESEND_API_KEY is empty';
  else if (transport === 'smtp') reason = smtp.host ? null : 'SMTP_HOST is empty';
  else reason = `unknown MAIL_TRANSPORT "${transport}" (use resend, smtp, fake or none)`;

  let smtpTransporter = null;

  async function send({ subject, text }) {
    if (reason) return false;
    if (LOG_ONLY.has(transport)) {
      logger.log(`[mailer] (console) would send "${subject}" to ${to.length} recipient(s)`);
      return true;
    }
    if (transport === 'resend') {
      const res = await fetchImpl('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${mail.resendApiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: mail.from, to, subject, text }),
        signal: AbortSignal.timeout(10000),
      });
      if (!res.ok) {
        let detail = '';
        try {
          const j = await res.json();
          detail = j?.message || j?.name || '';
        } catch {
          /* no JSON body */
        }
        throw new Error(`Resend responded ${res.status}${detail ? `: ${detail}` : ''}`);
      }
      return true;
    }
    // smtp
    if (!smtpTransporter) {
      const { default: nodemailer } = await import('nodemailer');
      smtpTransporter = nodemailer.createTransport({
        host: smtp.host,
        port: smtp.port,
        secure: smtp.port === 465,
        auth: smtp.user ? { user: smtp.user, pass: smtp.pass } : undefined,
      });
    }
    await smtpTransporter.sendMail({ from: mail.from, to, subject, text });
    return true;
  }

  return {
    transport,
    enabled: !reason,
    reason,
    recipients: to.length,
    send,
    /** One line for the startup log (no secrets, no addresses). */
    describe: () => (reason ? `lead e-mails disabled: ${reason}` : `lead e-mails via ${transport} to ${to.length} recipient(s)`),
  };
}

let mailer = null;
export function getMailer() {
  if (!mailer) mailer = createMailer();
  return mailer;
}

/** Sends the notification for a new enquiry. Never throws. */
export async function notifyNewEnquiry(enquiry) {
  if (config.isTest) return false;
  const m = getMailer();
  if (!m.enabled) return false;
  try {
    return await m.send(buildLeadEmail(enquiry));
  } catch (err) {
    console.warn('[mailer] lead notification failed:', err.message);
    return false;
  }
}
