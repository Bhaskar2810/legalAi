import { registerUser, loginUser } from '../services/auth.service.js';

export const register = async (req, res) => {
  const result = await registerUser(req.body);
  res.status(201).json({
    success: true,
    message: 'User registered successfully',
    data: result,
  });
};

export const login = async (req, res) => {
  const result = await loginUser(req.body);
  res.status(200).json({
    success: true,
    message: 'Login successful',
    data: result,
  });
};

export const getCurrentUser = async (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Authenticated user retrieved',
    data: { user: req.user },
  });
};

export const logout = async (_req, res) => {
  res.status(200).json({
    success: true,
    message: 'Logged out successfully',
  });
};
