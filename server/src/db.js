import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { config } from './config.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
let memoryServer = null;

mongoose.set('strictQuery', true);

function isLocalUri(uri) {
  return !uri || /^mongodb:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(uri);
}

/**
 * Connects to MONGODB_URI. In development, when the URI points to a local Mongo that
 * is not running, it starts a persistent mongodb-memory-server on the same port with
 * data stored in server/.dev-db so data survives restarts.
 */
export async function connectDb(uri = config.mongoUri) {
  const target = uri || 'mongodb://127.0.0.1:27017/zentrix';
  try {
    await mongoose.connect(target, { serverSelectionTimeoutMS: 2500 });
    console.log(`[db] connected to ${redact(target)}`);
    return mongoose.connection;
  } catch (err) {
    if (config.isProd || !isLocalUri(uri)) {
      console.error(`[db] could not connect to ${redact(target)}: ${err.message}`);
      throw err;
    }
  }

  console.warn('');
  console.warn('[db] ------------------------------------------------------------');
  console.warn('[db] Local MongoDB is not reachable. Starting a DEV fallback');
  console.warn('[db] (mongodb-memory-server). Data is kept in server/.dev-db.');
  console.warn('[db] Put a real MONGODB_URI (Atlas or local) in server/.env to use your own DB.');
  console.warn('[db] ------------------------------------------------------------');
  console.warn('');

  let MongoMemoryServer;
  try {
    ({ MongoMemoryServer } = await import('mongodb-memory-server'));
  } catch {
    throw new Error('mongodb-memory-server is not installed (npm i -D mongodb-memory-server -w server).');
  }
  const url = new URL(target.replace(/^mongodb:/, 'http:'));
  const port = Number(url.port) || 27017;
  const dbName = url.pathname.replace(/^\//, '') || 'zentrix';
  const dbPath = path.resolve(__dirname, '..', '.dev-db');
  fs.mkdirSync(dbPath, { recursive: true });

  memoryServer = await MongoMemoryServer.create({
    instance: { port, dbPath, storageEngine: 'wiredTiger', dbName },
  });
  const memUri = memoryServer.getUri(dbName);
  await mongoose.connect(memUri, { serverSelectionTimeoutMS: 5000 });
  console.log(`[db] connected to DEV fallback ${memUri}`);
  return mongoose.connection;
}

export async function disconnectDb() {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop({ doCleanup: false });
    memoryServer = null;
  }
}

function redact(uri) {
  return uri.replace(/\/\/([^@/]+)@/, '//***@');
}
