import mongoose from 'mongoose';
import { ApiError } from './ApiError.js';

export const validateObjectId = (id, label = 'ID') => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, `Invalid ${label}`);
  }
};

export const isAdmin = (user) => user?.role === 'ADMIN';

export const buildClientOwnershipFilter = (user) => {
  if (isAdmin(user)) return {};
  return { createdBy: user._id };
};

export const buildCaseOwnershipFilter = (user) => {
  if (isAdmin(user)) return {};
  return {
    $or: [{ createdBy: user._id }, { assignedLawyerId: user._id }],
  };
};

export const canAccessClient = (user, client) => {
  if (!user || !client) return false;
  if (isAdmin(user)) return true;
  const ownerId = client.createdBy?._id || client.createdBy;
  return ownerId?.toString() === user._id.toString();
};

export const canAccessCase = (user, legalCase) => {
  if (!user || !legalCase) return false;
  if (isAdmin(user)) return true;
  const userId = user._id.toString();
  const createdById = (legalCase.createdBy?._id || legalCase.createdBy)?.toString();
  const assignedId = (legalCase.assignedLawyerId?._id || legalCase.assignedLawyerId)?.toString();
  return createdById === userId || assignedId === userId;
};
