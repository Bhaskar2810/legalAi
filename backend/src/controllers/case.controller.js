import {
  createCase,
  listCases,
  getCaseById,
  updateCaseById,
  deleteCaseById,
} from '../services/case.service.js';

export const create = async (req, res) => {
  const legalCase = await createCase(req.body, req.user);
  res.status(201).json({
    success: true,
    message: 'Case created successfully',
    data: { legalCase },
  });
};

export const getAll = async (req, res) => {
  const cases = await listCases(
    {
      search: req.query.search,
      status: req.query.status,
      clientId: req.query.clientId,
    },
    req.user
  );
  res.status(200).json({
    success: true,
    message: 'Cases retrieved successfully',
    data: { cases },
  });
};

export const getOne = async (req, res) => {
  const result = await getCaseById(req.params.id, req.user);
  res.status(200).json({
    success: true,
    message: 'Case retrieved successfully',
    data: result,
  });
};

export const update = async (req, res) => {
  const legalCase = await updateCaseById(req.params.id, req.body, req.user);
  res.status(200).json({
    success: true,
    message: 'Case updated successfully',
    data: { legalCase },
  });
};

export const remove = async (req, res) => {
  await deleteCaseById(req.params.id, req.user);
  res.status(200).json({
    success: true,
    message: 'Case deleted successfully',
  });
};
