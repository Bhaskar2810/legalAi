import {
  uploadAndProcessDocument,
  listDocuments,
  getDocumentById,
  deleteDocumentById,
} from '../services/document.service.js';

export const upload = async (req, res) => {
  const document = await uploadAndProcessDocument({
    file: req.file,
    caseId: req.body.caseId,
    user: req.user,
  });

  res.status(201).json({
    success: true,
    message: 'Document uploaded and processed successfully',
    data: { document },
  });
};

export const getAll = async (req, res) => {
  const documents = await listDocuments({ caseId: req.query.caseId }, req.user);
  res.status(200).json({
    success: true,
    message: 'Documents retrieved successfully',
    data: { documents },
  });
};

export const getOne = async (req, res) => {
  const document = await getDocumentById(req.params.id, req.user);
  res.status(200).json({
    success: true,
    message: 'Document retrieved successfully',
    data: { document },
  });
};

export const remove = async (req, res) => {
  await deleteDocumentById(req.params.id, req.user);
  res.status(200).json({
    success: true,
    message: 'Document deleted successfully',
  });
};
