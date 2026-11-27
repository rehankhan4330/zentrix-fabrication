import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-'.padEnd(64, 'x');
process.env.CLIENT_ORIGIN = 'http://localhost:5173';
process.env.UPLOAD_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'zx-uploads-'));
// Keep real server/.env values (admin, mail keys, Cloudinary) out of tests: dotenv never overrides set keys.
// Without Cloudinary values the server uses local-disk storage; cloudinary.test.js sets fake ones + mocks the client.
for (const k of [
  'ADMIN_EMAIL',
  'ADMIN_PASSWORD',
  'RESEND_API_KEY',
  'LEAD_NOTIFY_EMAIL',
  'MAIL_FROM',
  'MAIL_TRANSPORT',
  'MONGODB_URI',
  'CLOUDINARY_CLOUD_NAME',
  'CLOUDINARY_API_KEY',
  'CLOUDINARY_API_SECRET',
  'CLOUDINARY_URL',
]) {
  process.env[k] = '';
}

const { MongoMemoryServer } = await import('mongodb-memory-server');
const mongoose = (await import('mongoose')).default;

let mem;

export async function setupDb() {
  mem = await MongoMemoryServer.create();
  await mongoose.connect(mem.getUri('zentrix-test'));
}

export async function teardownDb() {
  await mongoose.disconnect();
  await mem?.stop();
  fs.rmSync(process.env.UPLOAD_DIR, { recursive: true, force: true });
}

export async function clearDb() {
  const cols = await mongoose.connection.db.collections();
  await Promise.all(cols.map((c) => c.deleteMany({})));
}

export async function makeApp() {
  const { createApp } = await import('../src/app.js');
  return createApp();
}

export async function createAdmin(email = 'owner@example.com', password = 'correct-horse-battery') {
  const bcrypt = (await import('bcryptjs')).default;
  const { Admin } = await import('../src/models/Admin.js');
  await Admin.create({ email, passwordHash: await bcrypt.hash(password, 4) });
  return { email, password };
}

export const validEnquiry = {
  name: 'Ravi Kumar',
  phone: '+91 98765 43210',
  shopType: 'grocery',
  jobType: 'shop-racks',
  city: 'Test area',
  sizeLength: '20',
  sizeWidth: '12',
  message: 'Need wall racks',
};
