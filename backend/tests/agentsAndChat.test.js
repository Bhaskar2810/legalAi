import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';

process.env.JWT_SECRET = 'test-jwt-secret-key';
process.env.GROQ_API_KEY = 'gsk_test_mock_key';

const userAId = new mongoose.Types.ObjectId();
const userBId = new mongoose.Types.ObjectId();
const caseId = new mongoose.Types.ObjectId();

const usersMap = new Map([
  [userAId.toString(), { _id: userAId, name: 'Counsel A', email: 'a@firm.com', role: 'LAWYER' }],
  [userBId.toString(), { _id: userBId, name: 'Counsel B', email: 'b@firm.com', role: 'LAWYER' }],
]);

const sessionsStore = [];
const messagesStore = [];

const makeQuery = (result) => ({
  populate: () => makeQuery(result),
  sort: () => makeQuery(result),
  limit: () => makeQuery(result),
  lean: () => Promise.resolve(result),
  then: (resolve) => resolve(result),
});

vi.mock('../src/models/User.js', () => ({
  default: {
    findById: (id) => ({
      select: async () => usersMap.get(id.toString()) || null,
    }),
  },
}));

vi.mock('../src/models/Case.js', () => ({
  CASE_STATUSES: ['OPEN', 'IN_PROGRESS', 'CLOSED', 'PENDING'],
  default: {
    findById: (id) => {
      const legalCase =
        id?.toString() === caseId.toString()
          ? {
              _id: caseId,
              caseNumber: 'LF-2026-301',
              title: 'Employment Agreement Review',
              caseType: 'Employment',
              status: 'OPEN',
              description: 'Review non-compete clause',
              clientId: { _id: new mongoose.Types.ObjectId(), name: 'Vanguard Tech' },
              createdBy: userAId,
              assignedLawyerId: userAId,
            }
          : null;
      return makeQuery(legalCase);
    },
  },
}));

vi.mock('../src/models/Document.js', () => ({
  default: {
    countDocuments: async () => 1,
  },
}));

vi.mock('../src/models/ChatSession.js', () => ({
  default: {
    create: async (data) => {
      const session = {
        _id: new mongoose.Types.ObjectId(),
        ...data,
        createdAt: new Date(),
        updatedAt: new Date(),
        async save() {
          return this;
        },
        async deleteOne() {
          const idx = sessionsStore.findIndex((s) => s._id.toString() === this._id.toString());
          if (idx !== -1) sessionsStore.splice(idx, 1);
        },
      };
      sessionsStore.push(session);
      return session;
    },
    find: ({ userId }) => {
      const items = sessionsStore.filter((s) => s.userId.toString() === userId.toString());
      return makeQuery(items);
    },
    findById: (id) => {
      const found = sessionsStore.find((s) => s._id.toString() === id.toString()) || null;
      return makeQuery(found);
    },
  },
}));

vi.mock('../src/models/ChatMessage.js', () => ({
  default: {
    create: async (data) => {
      const msg = {
        _id: new mongoose.Types.ObjectId(),
        ...data,
        createdAt: new Date(),
      };
      messagesStore.push(msg);
      return msg;
    },
    find: ({ sessionId }) => {
      const items = messagesStore.filter(
        (m) => m.sessionId.toString() === sessionId.toString()
      );
      return makeQuery(items);
    },
    deleteMany: async ({ sessionId }) => {
      for (let i = messagesStore.length - 1; i >= 0; i -= 1) {
        if (messagesStore[i].sessionId.toString() === sessionId.toString()) {
          messagesStore.splice(i, 1);
        }
      }
      return { deletedCount: 1 };
    },
  },
}));

vi.mock('../src/services/rag.service.js', () => ({
  retrieveRelevantChunks: vi.fn(async () => [
    {
      documentId: new mongoose.Types.ObjectId(),
      caseId,
      fileName: 'employment_contract.pdf',
      chunkIndex: 2,
      content: 'Employee notice period is 60 days in writing.',
    },
  ]),
}));

const mockInvokeIntent = vi.fn();
const mockInvokeText = vi.fn();

vi.mock('@langchain/groq', async () => {
  const { RunnableLambda } = await import('@langchain/core/runnables');
  return {
    ChatGroq: class {
      withStructuredOutput() {
        return RunnableLambda.from(async (input) => mockInvokeIntent(input));
      }
      invoke(input) {
        return mockInvokeText(input).then((content) => ({ content }));
      }
      pipe() {
        return RunnableLambda.from(async (input) => ({
          content: await mockInvokeText(input),
        }));
      }
    },
  };
});

const { default: app } = await import('../src/app.js');
const { routeByIntent } = await import('../src/agents/legalGraph.js');

const tokenA = jwt.sign({ userId: userAId.toString(), role: 'LAWYER' }, process.env.JWT_SECRET);
const tokenB = jwt.sign({ userId: userBId.toString(), role: 'LAWYER' }, process.env.JWT_SECRET);

describe('LangGraph Routing, Chat Persistence & Ownership Authorization', () => {
  beforeEach(() => {
    sessionsStore.length = 0;
    messagesStore.length = 0;
    mockInvokeIntent.mockReset();
    mockInvokeText.mockReset();
  });

  it('routes all 4 intents to the correct LangGraph agent nodes', () => {
    expect(routeByIntent({ intent: 'LEGAL_RESEARCH' })).toBe('research_agent');
    expect(routeByIntent({ intent: 'CASE_SUMMARY' })).toBe('summary_agent');
    expect(routeByIntent({ intent: 'LEGAL_DRAFTING' })).toBe('drafting_agent');
    expect(routeByIntent({ intent: 'GENERAL_QUERY' })).toBe('general_query');
  });

  it('persists chat sessions and messages across turns and enforces ownership', async () => {
    mockInvokeIntent.mockResolvedValueOnce({ intent: 'LEGAL_RESEARCH' });
    mockInvokeText.mockResolvedValueOnce(
      'The notice period is 60 days in writing [employment_contract.pdf, Chunk #2].'
    );

    const firstTurn = await request(app)
      .post('/api/ai/chat')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        caseId: caseId.toString(),
        message: 'What is the employee notice period?',
      });

    expect(firstTurn.statusCode).toBe(200);
    expect(firstTurn.body.data.intent).toBe('LEGAL_RESEARCH');
    expect(firstTurn.body.data.assistantMessage.selectedAgent).toBe('Research Agent');
    expect(firstTurn.body.data.assistantMessage.citations).toHaveLength(1);
    expect(firstTurn.body.data.assistantMessage.citations[0].fileName).toBe(
      'employment_contract.pdf'
    );

    const sessionId = firstTurn.body.data.session._id;

    // Continue the conversation via Drafting Agent
    mockInvokeIntent.mockResolvedValueOnce({ intent: 'LEGAL_DRAFTING' });
    mockInvokeText.mockResolvedValueOnce('Draft Client Letter regarding 60-day notice period.');

    const secondTurn = await request(app)
      .post('/api/ai/chat')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        sessionId,
        message: 'Draft a client letter explaining this notice clause.',
      });

    expect(secondTurn.statusCode).toBe(200);
    expect(secondTurn.body.data.assistantMessage.selectedAgent).toBe('Drafting Agent');

    // Fetch persisted messages for User A
    const historyRes = await request(app)
      .get(`/api/chat/sessions/${sessionId}/messages`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(historyRes.statusCode).toBe(200);
    expect(historyRes.body.data.messages).toHaveLength(4);

    // User B must be blocked (403) from reading, messaging, or deleting User A's chat session
    const forbiddenRead = await request(app)
      .get(`/api/chat/sessions/${sessionId}/messages`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(forbiddenRead.statusCode).toBe(403);

    const forbiddenPost = await request(app)
      .post('/api/ai/chat')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ sessionId, message: 'Steal context' });
    expect(forbiddenPost.statusCode).toBe(403);

    const forbiddenDelete = await request(app)
      .delete(`/api/chat/sessions/${sessionId}`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(forbiddenDelete.statusCode).toBe(403);

    // User A can delete their own session
    const deleteRes = await request(app)
      .delete(`/api/chat/sessions/${sessionId}`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(deleteRes.statusCode).toBe(200);
    expect(sessionsStore).toHaveLength(0);
    expect(messagesStore).toHaveLength(0);
  });
});
