const dns = require('dns');
const mongoose = require('mongoose');

const isSrvDnsError = (error) =>
  Boolean(error && (/query(Srv|Txt)/i.test(error.message) || error.code === 'ECONNREFUSED'));

const connectWithFallback = async (uri) => {
  try {
    return await mongoose.connect(uri);
  } catch (error) {
    // On Windows/Node.js, c-ares can default to 127.0.0.1 and fail SRV/TXT lookups for mongodb+srv://
    if (uri.startsWith('mongodb+srv://') && isSrvDnsError(error)) {
      dns.setServers(['8.8.8.8', '1.1.1.1']);
      return await mongoose.connect(uri);
    }
    throw error;
  }
};

const connectDB = async () => {
  const uri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/school_erp';

  if (uri.includes('<db_password>') || uri.includes('<password>')) {
    console.error('MongoDB Connection Error: Replace <db_password> in backend/.env with your actual MongoDB Atlas password.');
    process.exit(1);
  }

  try {
    const conn = await connectWithFallback(uri);
    console.log(`MongoDB Connected: ${conn.connection.host} (${conn.connection.name})`);
  } catch (error) {
    console.error(`MongoDB Connection Error: ${error.message}`);
    process.exit(1);
  }
};

module.exports = connectDB;
