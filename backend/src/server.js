import dns from 'node:dns';
import app from './app.js';
import { env } from './config/env.js';
import { connectDB } from './config/db.js';

// Prefer IPv4 DNS resolution to prevent Windows Node fetch IPv6 timeouts
dns.setDefaultResultOrder('ipv4first');

const startServer = async () => {
  try {
    await connectDB();

    app.listen(env.port, () => {
      console.log(`Server running in ${env.nodeEnv} mode on port ${env.port}`);
    });
  } catch (error) {
    console.error('Failed to start server:', error.message);
    process.exit(1);
  }
};

startServer();
