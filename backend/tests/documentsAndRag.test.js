import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';

process.env.JWT_SECRET = 'test-jwt-secret-key';
process.env.GROQ_API_KEY = 'gsk_test_mock_key';

const lawyerId = new mongoose.Types.ObjectId();
const caseId = new mongoose.Types.ObjectId();

const mockChromaAdd = vi.fn();
const mockChromaQuery = vi.fn();
const mockChromaDelete = vi.fn();
const mockGetOrCreateCollection = vi.fn(async () => ({
  add: mockChromaAdd,
  query: mockChromaQuery,
  delete: mockChromaDelete,
}));

vi.mock('chromadb', () => ({
  ChromaClient: class {
    getOrCreateCollection(args) {
      return mockGetOrCreateCollection(args);
    }
  },
  CloudClient: class {
    getOrCreateCollection(args) {
      return mockGetOrCreateCollection(args);
    }
  },
}));

vi.mock('../src/models/User.js', () => ({
  default: {
    findById: () => ({
      select: async () => ({
        _id: lawyerId,
        name: 'Test Lawyer',
        email: 'lawyer@firm.com',
        role: 'LAWYER',
      }),
    }),
  },
}));

vi.mock('../src/models/Case.js', () => ({
  CASE_STATUSES: ['OPEN', 'IN_PROGRESS', 'CLOSED', 'PENDING'],
  default: {
    findById: async (id) =>
      id.toString() === caseId.toString()
        ? {
            _id: caseId,
            caseNumber: 'LF-2026-200',
            title: 'NDA Review',
            createdBy: lawyerId,
            assignedLawyerId: lawyerId,
          }
        : null,
    find: () => ({ select: async () => [{ _id: caseId }] }),
  },
}));

vi.mock('../src/models/Document.js', () => ({
  default: {
    create: async (data) => ({
      _id: new mongoose.Types.ObjectId(),
      ...data,
      async save() {
        return this;
      },
      toObject() {
        return { ...this };
      },
    }),
  },
}));

vi.mock('../src/config/cloudinary.js', () => ({
  uploadBufferToCloudinary: vi.fn(async () => ({
    secure_url: 'https://res.cloudinary.com/demo/raw/authenticated/mock.docx',
    public_id: 'legalflow/cases/mock.docx',
    resource_type: 'raw',
  })),
  generateSignedDocumentUrl: vi.fn(() => 'https://signed.mock/doc'),
  deleteFromCloudinary: vi.fn(async () => ({ result: 'ok' })),
}));

vi.mock('@huggingface/transformers', () => ({
  pipeline: vi.fn(async () => async (texts) => ({
    tolist: () => texts.map(() => new Array(384).fill(0.1)),
  })),
}));

vi.mock('@langchain/groq', () => ({
  ChatGroq: class {},
}));

const { default: app } = await import('../src/app.js');
const { ingestDocumentChunks, retrieveRelevantChunks } = await import(
  '../src/services/rag.service.js'
);

const token = jwt.sign({ userId: lawyerId.toString(), role: 'LAWYER' }, process.env.JWT_SECRET);

describe('Document Validation & ChromaDB RAG Vector Retrieval', () => {
  beforeEach(() => {
    mockChromaAdd.mockReset();
    mockChromaQuery.mockReset();
    mockChromaDelete.mockReset();
    mockGetOrCreateCollection.mockClear();
  });

  it('rejects unsupported file extensions like .txt with 400', async () => {
    const res = await request(app)
      .post('/api/documents/upload')
      .set('Authorization', `Bearer ${token}`)
      .field('caseId', caseId.toString())
      .attach('file', Buffer.from('plain text'), {
        filename: 'notes.txt',
        contentType: 'text/plain',
      });

    expect(res.statusCode).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toContain('Only PDF and DOCX');
  });

  it('rejects upload request when no file is attached', async () => {
    const res = await request(app)
      .post('/api/documents/upload')
      .set('Authorization', `Bearer ${token}`)
      .field('caseId', caseId.toString());

    expect(res.statusCode).toBe(400);
    expect(res.body.message).toContain('attach a PDF or DOCX');
  });

  it('ingests chunks into ChromaDB with document and case metadata', async () => {
    const documentId = new mongoose.Types.ObjectId();
    const result = await ingestDocumentChunks({
      documentId,
      caseId,
      userId: lawyerId,
      fileName: 'nda.pdf',
      extractedText: 'Confidentiality obligations survive termination for 3 years.',
    });

    expect(result.chunkCount).toBe(1);
    expect(mockChromaAdd).toHaveBeenCalledTimes(1);
    const addArgs = mockChromaAdd.mock.calls[0][0];
    expect(addArgs.metadatas[0].caseId).toBe(caseId.toString());
    expect(addArgs.metadatas[0].documentId).toBe(documentId.toString());
  });

  it('retrieves relevant chunks from ChromaDB scoped by caseId', async () => {
    const docId = new mongoose.Types.ObjectId().toString();
    mockChromaQuery.mockResolvedValueOnce({
      ids: [[`${docId}_chunk_0`]],
      documents: [['Confidentiality obligations survive termination for 3 years.']],
      metadatas: [[{ documentId: docId, caseId: caseId.toString(), fileName: 'nda.pdf', chunkIndex: 0 }]],
      distances: [[0.12]],
    });

    const chunks = await retrieveRelevantChunks({
      query: 'How long does confidentiality last?',
      caseId: caseId.toString(),
      topK: 4,
    });

    expect(chunks).toHaveLength(1);
    expect(chunks[0].fileName).toBe('nda.pdf');
    expect(chunks[0].score).toBeCloseTo(0.88);
    expect(mockChromaQuery).toHaveBeenCalledWith(
      expect.objectContaining({
        nResults: 4,
        where: { caseId: caseId.toString() },
      })
    );
  });

  it('throws a clear configuration error when ChromaDB is unreachable', async () => {
    mockGetOrCreateCollection.mockRejectedValueOnce(new Error('connect ECONNREFUSED 127.0.0.1:8000'));

    await expect(
      retrieveRelevantChunks({
        query: 'Test query',
        caseId: caseId.toString(),
      })
    ).rejects.toThrow(/ChromaDB is not reachable/);
  });
});
