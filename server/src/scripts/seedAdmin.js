/**
 * Creates or updates the admin login.
 *   npm run seed:admin
 * If ADMIN_EMAIL and ADMIN_PASSWORD are set in server/.env they are used.
 * Otherwise it asks for e-mail and password (password input is hidden).
 * Non-interactive use (CI): pipe two lines "email\npassword" into stdin.
 * The password is never printed.
 */
import readline from 'node:readline';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { connectDb, disconnectDb } from '../db.js';
import { Admin } from '../models/Admin.js';
import { config } from '../config.js';
import { MIN_PASSWORD } from '../services/adminBootstrap.js';

function askVisible(rl, q) {
  return new Promise((resolve) => rl.question(q, (a) => resolve(a.trim())));
}

function askHidden(q) {
  return new Promise((resolve, reject) => {
    const stdin = process.stdin;
    process.stdout.write(q);
    let value = '';
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');
    const onData = (ch) => {
      for (const c of ch) {
        if (c === '\r' || c === '\n') {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off('data', onData);
          process.stdout.write('\n');
          return resolve(value);
        }
        if (c === '\u0003') {
          stdin.setRawMode(false);
          process.stdout.write('\n');
          return reject(new Error('Cancelled'));
        }
        if (c === '\u0008' || c === '\u007f') {
          if (value.length) {
            value = value.slice(0, -1);
            process.stdout.write('\b \b');
          }
        } else if (c >= ' ') {
          value += c;
          process.stdout.write('*');
        }
      }
    };
    stdin.on('data', onData);
  });
}

async function readPiped() {
  const rl = readline.createInterface({ input: process.stdin });
  const lines = [];
  for await (const line of rl) lines.push(line.trim());
  return { email: lines[0] || '', password: lines[1] || '' };
}

async function main() {
  let email;
  let password;
  if (config.admin.email && config.admin.password) {
    ({ email, password } = config.admin);
    console.log('Using ADMIN_EMAIL / ADMIN_PASSWORD from server/.env');
  } else if (process.stdin.isTTY) {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    email = await askVisible(rl, 'Admin e-mail: ');
    rl.close();
    password = await askHidden(`Password (min ${MIN_PASSWORD} characters): `);
    const again = await askHidden('Repeat password: ');
    if (password !== again) throw new Error('Passwords do not match.');
  } else {
    ({ email, password } = await readPiped());
  }

  const parsed = z
    .object({ email: z.string().trim().toLowerCase().email(), password: z.string().min(MIN_PASSWORD).max(200) })
    .safeParse({ email, password });
  if (!parsed.success) {
    throw new Error(`Enter a valid e-mail and a password of at least ${MIN_PASSWORD} characters.`);
  }

  await connectDb();
  const passwordHash = await bcrypt.hash(parsed.data.password, 12);
  const existing = await Admin.findOne({ email: parsed.data.email });
  if (existing) {
    existing.passwordHash = passwordHash;
    await existing.save();
    console.log(`Updated password for admin ${parsed.data.email}`);
  } else {
    await Admin.create({ email: parsed.data.email, passwordHash });
    console.log(`Created admin ${parsed.data.email}`);
  }
}

main()
  .then(() => disconnectDb())
  .then(() => process.exit(0))
  .catch(async (err) => {
    console.error(`seed:admin failed: ${err.message}`);
    await disconnectDb().catch(() => {});
    process.exit(1);
  });
