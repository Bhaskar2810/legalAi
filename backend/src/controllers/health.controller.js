import { env } from '../config/env.js';
import { getDatabaseStatus } from '../config/db.js';

export const getHealth = (req, res) => {
  res.status(200).json({
    success: true,
    message: 'LegalFlow AI API is running',
    data: {
      status: 'ok',
      environment: env.nodeEnv,
      database: getDatabaseStatus(),
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    },
  });
};
