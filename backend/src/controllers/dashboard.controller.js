import { getDashboardStats } from '../services/dashboard.service.js';

export const getStats = async (req, res) => {
  const stats = await getDashboardStats(req.user);
  res.status(200).json({
    success: true,
    message: 'Dashboard statistics retrieved successfully',
    data: stats,
  });
};
