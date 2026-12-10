import Document from '../models/Document.js';
import Case from '../models/Case.js';
import { ApiError } from '../utils/ApiError.js';
import {
  buildCaseOwnershipFilter,
  canAccessCase,
  validateObjectId,
} from '../utils/authorization.js';
import {
  uploadBufferToCloudinary,
  generateSignedDocumentUrl,
  deleteFromCloudinary,
} from '../config/cloudinary.js';
import { extractTextFromBuffer } from './documentProcessor.service.js';
import { ingestDocumentChunks, deleteChunksByDocumentId } from './rag.service.js';

export const uploadAndProcessDocument = async ({ file, caseId, user }) => {
  if (!file) {
    throw new ApiError(400, 'Please attach a PDF or DOCX file to upload');
  }

  validateObjectId(caseId, 'case ID');
  const legalCase = await Case.findById(caseId);
  if (!legalCase) {
    throw new ApiError(404, 'Case not found');
  }
  if (!canAccessCase(user, legalCase)) {
    throw new ApiError(403, 'You do not have permission to upload documents to this case');
  }

  const uploadResult = await uploadBufferToCloudinary(
    file.buffer,
    file.originalname,
    legalCase._id.toString()
  );

  const doc = await Document.create({
    fileName: file.originalname,
    fileUrl: uploadResult.secure_url,
    publicId: uploadResult.public_id,
    resourceType: uploadResult.resource_type || 'raw',
    mimeType: file.mimetype,
    fileSize: file.size,
    caseId: legalCase._id,
    uploadedBy: user._id,
    processingStatus: 'PENDING',
  });

  try {
    const extractedText = await extractTextFromBuffer(
      file.buffer,
      file.mimetype,
      file.originalname
    );

    if (!extractedText) {
      throw new ApiError(422, 'No readable text could be extracted from the uploaded document');
    }

    doc.extractedText = extractedText;
    const { chunkCount } = await ingestDocumentChunks({
      documentId: doc._id,
      caseId: legalCase._id,
      userId: user._id,
      fileName: doc.fileName,
      extractedText,
    });

    doc.chunkCount = chunkCount;
    doc.processingStatus = 'COMPLETED';
    doc.processingError = '';
    await doc.save();
  } catch (error) {
    doc.processingStatus = 'FAILED';
    doc.processingError = error.message;
    await doc.save();
    throw error;
  }

  const safeDoc = doc.toObject();
  delete safeDoc.extractedText;
  return safeDoc;
};

export const listDocuments = async ({ caseId }, user) => {
  if (caseId) {
    validateObjectId(caseId, 'case ID');
    const legalCase = await Case.findById(caseId);
    if (!legalCase) {
      throw new ApiError(404, 'Case not found');
    }
    if (!canAccessCase(user, legalCase)) {
      throw new ApiError(403, 'You do not have permission to view documents for this case');
    }

    return Document.find({ caseId })
      .select('-extractedText')
      .populate('caseId', 'caseNumber title')
      .populate('uploadedBy', 'name email')
      .sort({ createdAt: -1 });
  }

  const accessibleCases = await Case.find(buildCaseOwnershipFilter(user)).select('_id');
  const accessibleCaseIds = accessibleCases.map((c) => c._id);

  return Document.find({ caseId: { $in: accessibleCaseIds } })
    .select('-extractedText')
    .populate('caseId', 'caseNumber title')
    .populate('uploadedBy', 'name email')
    .sort({ createdAt: -1 });
};

export const getDocumentById = async (id, user) => {
  validateObjectId(id, 'document ID');
  const doc = await Document.findById(id)
    .populate('caseId', 'caseNumber title createdBy assignedLawyerId')
    .populate('uploadedBy', 'name email');

  if (!doc) {
    throw new ApiError(404, 'Document not found');
  }
  if (!canAccessCase(user, doc.caseId)) {
    throw new ApiError(403, 'You do not have permission to access this document');
  }

  let signedUrl = null;
  try {
    signedUrl = generateSignedDocumentUrl(
      doc.publicId,
      doc.fileName,
      doc.resourceType || 'raw'
    );
  } catch {
    signedUrl = null;
  }

  const docObj = doc.toObject();
  return {
    ...docObj,
    signedUrl,
  };
};

export const deleteDocumentById = async (id, user) => {
  validateObjectId(id, 'document ID');
  const doc = await Document.findById(id).populate(
    'caseId',
    'createdBy assignedLawyerId'
  );

  if (!doc) {
    throw new ApiError(404, 'Document not found');
  }
  if (!canAccessCase(user, doc.caseId)) {
    throw new ApiError(403, 'You do not have permission to delete this document');
  }

  if (doc.publicId) {
    await deleteFromCloudinary(doc.publicId, doc.resourceType || 'raw').catch(() => {});
  }

  await deleteChunksByDocumentId(doc._id);
  await doc.deleteOne();
  return doc;
};
