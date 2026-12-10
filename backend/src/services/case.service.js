import Case, { CASE_STATUSES } from '../models/Case.js';
import Client from '../models/Client.js';
import User from '../models/User.js';
import Document from '../models/Document.js';
import { ApiError } from '../utils/ApiError.js';
import {
  buildCaseOwnershipFilter,
  canAccessCase,
  canAccessClient,
  validateObjectId,
} from '../utils/authorization.js';
import { deleteFromCloudinary } from '../config/cloudinary.js';
import { deleteChunksByCaseId } from './rag.service.js';

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const generateCaseNumber = () => {
  const year = new Date().getFullYear();
  const suffix = Math.floor(100000 + Math.random() * 900000);
  return `LF-${year}-${suffix}`;
};

export const createCase = async (payload, user) => {
  validateObjectId(payload.clientId, 'client ID');
  const client = await Client.findById(payload.clientId);
  if (!client) {
    throw new ApiError(404, 'Selected client does not exist');
  }
  if (!canAccessClient(user, client)) {
    throw new ApiError(403, 'You do not have permission to create a case for this client');
  }

  let assignedLawyerId = user._id;
  if (payload.assignedLawyerId) {
    validateObjectId(payload.assignedLawyerId, 'assigned lawyer ID');
    const lawyer = await User.findById(payload.assignedLawyerId);
    if (!lawyer) {
      throw new ApiError(404, 'Assigned lawyer not found');
    }
    assignedLawyerId = lawyer._id;
  }

  const caseNumber = (payload.caseNumber || '').trim() || generateCaseNumber();

  const newCase = await Case.create({
    ...payload,
    caseNumber,
    assignedLawyerId,
    createdBy: user._id,
  });

  return Case.findById(newCase._id)
    .populate('clientId', 'name email phone address')
    .populate('assignedLawyerId', 'name email role');
};

export const listCases = async ({ search, status, clientId }, user) => {
  const filter = { ...buildCaseOwnershipFilter(user) };

  if (status && CASE_STATUSES.includes(status)) {
    filter.status = status;
  }

  if (clientId) {
    validateObjectId(clientId, 'client ID');
    filter.clientId = clientId;
  }

  if (search && search.trim()) {
    const regex = new RegExp(escapeRegex(search.trim()), 'i');
    const searchCondition = {
      $or: [{ caseNumber: regex }, { title: regex }, { caseType: regex }],
    };
    if (filter.$or) {
      filter.$and = [{ $or: filter.$or }, searchCondition];
      delete filter.$or;
    } else {
      Object.assign(filter, searchCondition);
    }
  }

  return Case.find(filter)
    .populate('clientId', 'name email phone')
    .populate('assignedLawyerId', 'name email role')
    .sort({ createdAt: -1 });
};

export const getCaseById = async (id, user) => {
  validateObjectId(id, 'case ID');
  const legalCase = await Case.findById(id)
    .populate('clientId', 'name email phone address')
    .populate('assignedLawyerId', 'name email role')
    .populate('createdBy', 'name email role');

  if (!legalCase) {
    throw new ApiError(404, 'Case not found');
  }
  if (!canAccessCase(user, legalCase)) {
    throw new ApiError(403, 'You do not have permission to access this case');
  }

  const documents = await Document.find({ caseId: legalCase._id })
    .select('-extractedText')
    .populate('uploadedBy', 'name email')
    .sort({ createdAt: -1 });

  return { legalCase, documents };
};

export const updateCaseById = async (id, payload, user) => {
  validateObjectId(id, 'case ID');
  const legalCase = await Case.findById(id);
  if (!legalCase) {
    throw new ApiError(404, 'Case not found');
  }
  if (!canAccessCase(user, legalCase)) {
    throw new ApiError(403, 'You do not have permission to update this case');
  }

  if (payload.clientId) {
    validateObjectId(payload.clientId, 'client ID');
    const client = await Client.findById(payload.clientId);
    if (!client) {
      throw new ApiError(404, 'Selected client does not exist');
    }
    if (!canAccessClient(user, client)) {
      throw new ApiError(403, 'You do not have permission to assign this client');
    }
  }

  if (payload.assignedLawyerId) {
    validateObjectId(payload.assignedLawyerId, 'assigned lawyer ID');
    const lawyer = await User.findById(payload.assignedLawyerId);
    if (!lawyer) {
      throw new ApiError(404, 'Assigned lawyer not found');
    }
  }

  Object.assign(legalCase, payload);
  await legalCase.save();

  return Case.findById(legalCase._id)
    .populate('clientId', 'name email phone address')
    .populate('assignedLawyerId', 'name email role');
};

export const deleteCaseById = async (id, user) => {
  validateObjectId(id, 'case ID');
  const legalCase = await Case.findById(id);
  if (!legalCase) {
    throw new ApiError(404, 'Case not found');
  }
  if (!canAccessCase(user, legalCase)) {
    throw new ApiError(403, 'You do not have permission to delete this case');
  }

  const docs = await Document.find({ caseId: legalCase._id });
  for (const doc of docs) {
    if (doc.publicId) {
      await deleteFromCloudinary(doc.publicId, doc.resourceType || 'raw').catch(() => {});
    }
  }

  await deleteChunksByCaseId(legalCase._id);
  await Document.deleteMany({ caseId: legalCase._id });
  await legalCase.deleteOne();

  return legalCase;
};
