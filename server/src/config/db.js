import mongoose from 'mongoose';
import { env } from './env.js';

export const connectDB = async () => {
  if (!env.mongodbUri) {
    console.warn('[DB] MONGODB_URI is not configured. Database connection skipped.');
    return false;
  }

  try {
    await mongoose.connect(env.mongodbUri, {
      serverSelectionTimeoutMS: 5000,
    });

    if (mongoose.connection.readyState !== 1) {
      throw new Error('Mongoose connection did not reach connected state.');
    }

    console.log('[DB] Connected to MongoDB.');
    return true;
  } catch (error) {
    console.error('[DB] Failed to connect to MongoDB:', error.message);
    throw error;
  }
};

export const disconnectDB = async () => {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
    console.log('[DB] Disconnected from MongoDB.');
  }
};
