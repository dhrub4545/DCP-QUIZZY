const dns = require('dns');
const mongoose = require('mongoose');

const connectDB = async () => {
  const options = {
    maxPoolSize: 10, // Optimal for Vercel serverless + MongoDB Atlas Free M0 (500 conn cap)
    minPoolSize: 1,  // Keep 1 warm socket without exhausting connections across instances
    serverSelectionTimeoutMS: 5000,
    socketTimeoutMS: 45000,
  };

  try {
    const conn = await mongoose.connect(process.env.MONGO_URI, options);
    console.log(`MongoDB Connected: ${conn.connection.host}`);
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
        return;
      } catch (retryError) {
        console.error(`MongoDB Connection Error: ${retryError.message}`);
        process.exit(1);
      }
    }

    console.error(`MongoDB Connection Error: ${error.message}`);
    process.exit(1);
  }
};

module.exports = connectDB;
