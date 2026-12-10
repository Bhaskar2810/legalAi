import Client from '../models/Client.js';
import Case from '../models/Case.js';
import { ApiError } from '../utils/ApiError.js';
import {
  buildClientOwnershipFilter,
  canAccessClient,
  validateObjectId,
} from '../utils/authorization.js';

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const createClient = async (payload, user) => {
  return Client.create({
    ...payload,
    createdBy: user._id,
  });
};

export const listClients = async ({ search }, user) => {
  const filter = { ...buildClientOwnershipFilter(user) };

  if (search && search.trim()) {
    const regex = new RegExp(escapeRegex(search.trim()), 'i');
    filter.$or = [{ name: regex }, { email: regex }];
  }

  return Client.find(filter)
    .populate('createdBy', 'name email role')
    .sort({ createdAt: -1 });
};

export const getClientById = async (id, user) => {
  validateObjectId(id, 'client ID');
  const client = await Client.findById(id).populate('createdBy', 'name email role');
  if (!client) {
    throw new ApiError(404, 'Client not found');
  }
  if (!canAccessClient(user, client)) {
    throw new ApiError(403, 'You do not have permission to access this client');
  }

  const cases = await Case.find({ clientId: client._id })
    .select('caseNumber title caseType status createdAt')
    .sort({ createdAt: -1 });

  return { client, cases };
};

export const updateClientById = async (id, payload, user) => {
  validateObjectId(id, 'client ID');
  const client = await Client.findById(id);
  if (!client) {
    throw new ApiError(404, 'Client not found');
  }
  if (!canAccessClient(user, client)) {
    throw new ApiError(403, 'You do not have permission to update this client');
  }

  Object.assign(client, payload);
  await client.save();
  return client;
};

export const deleteClientById = async (id, user) => {
  validateObjectId(id, 'client ID');
  const client = await Client.findById(id);
  if (!client) {
    throw new ApiError(404, 'Client not found');
  }
  if (!canAccessClient(user, client)) {
    throw new ApiError(403, 'You do not have permission to delete this client');
  }

  const linkedCasesCount = await Case.countDocuments({ clientId: client._id });
  if (linkedCasesCount > 0) {
    throw new ApiError(
      400,
      'Cannot delete client with associated cases. Delete or reassign their cases first.'
    );
  }

  await client.deleteOne();
  return client;
};
