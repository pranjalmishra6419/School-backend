const dns = require('dns');
const mongoose = require('mongoose');

const isSrvDnsError = (error) =>
  Boolean(error && (/query(Srv|Txt)/i.test(error.message) || error.code === 'ECONNREFUSED'));

let cached = global.__mongooseCache;
if (!cached) {
  cached = global.__mongooseCache = { conn: null, promise: null };
}

const connectWithFallback = async (uri) => {
  const opts = {
    serverSelectionTimeoutMS: 10000,
    maxPoolSize: 10,
  };
  try {
    return await mongoose.connect(uri, opts);
  } catch (error) {
    // On Windows/Node.js, c-ares can default to 127.0.0.1 and fail SRV/TXT lookups for mongodb+srv://
    if (uri.startsWith('mongodb+srv://') && isSrvDnsError(error)) {
      dns.setServers(['8.8.8.8', '1.1.1.1']);
      return await mongoose.connect(uri, opts);
    }
    throw error;
  }
};

const connectDB = async () => {
  if (cached.conn && mongoose.connection.readyState === 1) {
    return cached.conn;
  }

  const uri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/school_erp';
  if (uri.includes('<db_password>') || uri.includes('<password>')) {
    const msg = 'MongoDB Connection Error: Replace <db_password> in environment variables with your actual MongoDB Atlas password.';
    console.error(msg);
    if (process.env.VERCEL) throw new Error(msg);
    process.exit(1);
  }

  if (!cached.promise) {
    cached.promise = connectWithFallback(uri)
      .then((conn) => {
        console.log(`MongoDB Connected: ${conn.connection.host} (${conn.connection.name})`);
        return conn;
      })
      .catch((error) => {
        cached.promise = null;
        console.error(`MongoDB Connection Error: ${error.message}`);
        if (process.env.VERCEL) throw error;
        process.exit(1);
      });
  }

  cached.conn = await cached.promise;
  return cached.conn;
};

module.exports = connectDB;
