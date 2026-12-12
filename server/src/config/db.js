const mongoose = require('mongoose');
const env = require('./env');

let memoryServer = null;
let dbMode = 'unconnected';

async function connectDB() {
  if (mongoose.connection.readyState === 1) {
    return { mode: dbMode, uri: mongoose.connection.host };
  }

  try {
    await mongoose.connect(env.mongodbUri, {
      serverSelectionTimeoutMS: 3000,
    });
    dbMode = 'mongodb';
    console.log(`[DB] Connected to MongoDB: ${env.mongodbUri}`);
    return { mode: dbMode, uri: env.mongodbUri };
  } catch (err) {
    if (!env.useInMemoryFallback) {
      throw err;
    }
    console.warn(`[DB] Local MongoDB unavailable (${err.message}). Starting mongodb-memory-server demo fallback...`);
    const fs = require('fs');
    const os = require('os');
    const path = require('path');
    const { MongoMemoryServer } = require('mongodb-memory-server');
    const cachedBinary = path.join(os.homedir(), '.cache', 'mongodb-binaries', 'mongod-win32-x64-7.0.24.exe');
    const binaryOpts = fs.existsSync(cachedBinary) ? { systemBinary: cachedBinary } : {};
    memoryServer = await MongoMemoryServer.create({
      instance: { dbName: 'smart_ambulance_system' },
      binary: binaryOpts,
    });
    const memUri = memoryServer.getUri();
    await mongoose.connect(memUri);
    dbMode = 'memory-demo';
    console.log(`[DB] Connected to in-memory MongoDB (DEMO fallback): ${memUri}`);
    return { mode: dbMode, uri: memUri };
  }
}

async function disconnectDB() {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}

function getDbMode() {
  return dbMode;
}

module.exports = {
  connectDB,
  disconnectDB,
  getDbMode,
};
