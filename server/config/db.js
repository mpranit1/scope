const mongoose = require('mongoose');

/**
 * Connect to MongoDB using the configured URI.
 * Throws in production if connection fails so process managers can restart cleanly.
 */
const connectDB = async (uri) => {
  const mongoUri = uri || process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/scopeguard';
  mongoose.set('strictQuery', true);
  const conn = await mongoose.connect(mongoUri);
  return conn;
};

module.exports = connectDB;
