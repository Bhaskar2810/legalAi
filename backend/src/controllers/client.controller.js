import {
  createClient,
  listClients,
  getClientById,
  updateClientById,
  deleteClientById,
} from '../services/client.service.js';

export const create = async (req, res) => {
  const client = await createClient(req.body, req.user);
  res.status(201).json({
    success: true,
    message: 'Client created successfully',
    data: { client },
  });
};

export const getAll = async (req, res) => {
  const clients = await listClients({ search: req.query.search }, req.user);
  res.status(200).json({
    success: true,
    message: 'Clients retrieved successfully',
    data: { clients },
  });
};

export const getOne = async (req, res) => {
  const result = await getClientById(req.params.id, req.user);
  res.status(200).json({
    success: true,
    message: 'Client retrieved successfully',
    data: result,
  });
};

export const update = async (req, res) => {
  const client = await updateClientById(req.params.id, req.body, req.user);
  res.status(200).json({
    success: true,
    message: 'Client updated successfully',
    data: { client },
  });
};

export const remove = async (req, res) => {
  await deleteClientById(req.params.id, req.user);
  res.status(200).json({
    success: true,
    message: 'Client deleted successfully',
  });
};
