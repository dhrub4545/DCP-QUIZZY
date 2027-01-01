const dns = require('dns');
const mongoose = require('mongoose');

let connectionPromise = null;

const connectDB = async () => {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  if (connectionPromise) {
    return connectionPromise;
  }

  const options = {
    maxPoolSize: 10, // Optimal for Vercel serverless + MongoDB Atlas Free M0 (500 conn cap)
    minPoolSize: 1,  // Keep 1 warm socket without exhausting connections across instances
    serverSelectionTimeoutMS: 5000,
    socketTimeoutMS: 45000,
  };

  connectionPromise = (async () => {
    try {
      const conn = await mongoose.connect(process.env.MONGO_URI, options);
      console.log(`MongoDB Connected: ${conn.connection.host}`);
      return conn;
    } catch (error) {
      const isSrvDnsError =
        error &&
        typeof error.message === 'string' &&
        (error.message.includes('querySrv') || error.code === 'ECONNREFUSED');

      if (isSrvDnsError && process.env.MONGO_URI?.startsWith('mongodb+srv://')) {
        try {
          dns.setServers(['8.8.8.8', '1.1.1.1']);
          const conn = await mongoose.connect(process.env.MONGO_URI, options);
          console.log(`MongoDB Connected (via public DNS fallback): ${conn.connection.host}`);
          return conn;
        } catch (retryError) {
          console.error(`MongoDB Connection Error: ${retryError.message}`);
          return null;
        }
      }

      console.error(`MongoDB Connection Error: ${error.message}`);
      return null;
    } finally {
      if (mongoose.connection.readyState !== 1) {
        connectionPromise = null;
      }
    }
  })();

  return connectionPromise;
};

module.exports = connectDB;
