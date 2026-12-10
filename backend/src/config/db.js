import mongoose from 'mongoose';
import { env } from './env.js';

import dns from 'node:dns';


dns.setServers(['8.8.8.8', '8.8.4.4']);
const READY_STATE_LABELS = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

export const getDatabaseStatus = () => {
  return READY_STATE_LABELS[mongoose.connection.readyState] || 'unknown';
};

export const connectDB = async () => {
  if (!env.mongodbUri) {
    console.warn('Warning: MONGODB_URI is not set. Skipping MongoDB connection.');
    return null;
  }

  try {
    const conn = await mongoose.connect(env.mongodbUri);
    console.log(`MongoDB connected: ${conn.connection.host}`);
    return conn;
  } catch (error) {
    console.error(`MongoDB connection error: ${error.message}`);
    throw error;
  }
};
