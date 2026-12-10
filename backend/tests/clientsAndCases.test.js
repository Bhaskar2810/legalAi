import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';

process.env.JWT_SECRET = 'test-jwt-secret-key';

const lawyerAId = new mongoose.Types.ObjectId();
const lawyerBId = new mongoose.Types.ObjectId();

const usersMap = new Map([
  [lawyerAId.toString(), { _id: lawyerAId, name: 'Lawyer A', email: 'a@firm.com', role: 'LAWYER' }],
  [lawyerBId.toString(), { _id: lawyerBId, name: 'Lawyer B', email: 'b@firm.com', role: 'LAWYER' }],
]);

const clientsStore = [];
const casesStore = [];

const makeQuery = (result) => ({
  populate: () => makeQuery(result),
  select: () => makeQuery(result),
  sort: () => Promise.resolve(result),
  then: (resolve) => resolve(result),
});

vi.mock('../src/models/User.js', () => ({
  default: {
    findById: (id) => ({
      select: async () => usersMap.get(id.toString()) || null,
      then: (resolve) => resolve(usersMap.get(id.toString()) || null),
    }),
  },
}));

vi.mock('../src/models/Client.js', () => ({
  default: {
    create: async (data) => {
      const client = {
        _id: new mongoose.Types.ObjectId(),
        ...data,
        createdAt: new Date(),
        updatedAt: new Date(),
        async save() {
          this.updatedAt = new Date();
          return this;
        },
        async deleteOne() {
          const idx = clientsStore.findIndex((c) => c._id.toString() === this._id.toString());
          if (idx !== -1) clientsStore.splice(idx, 1);
        },
      };
      clientsStore.push(client);
      return client;
    },
    find: (filter = {}) => {
      let items = [...clientsStore];
      if (filter.createdBy) {
        items = items.filter((c) => c.createdBy.toString() === filter.createdBy.toString());
      }
      if (filter.$or) {
        items = items.filter((c) =>
          filter.$or.some((cond) => {
            if (cond.name instanceof RegExp) return cond.name.test(c.name);
            if (cond.email instanceof RegExp) return cond.email.test(c.email);
            return false;
          })
        );
      }
      return makeQuery(items);
    },
    findById: (id) => {
      const found = clientsStore.find((c) => c._id.toString() === id.toString()) || null;
      return makeQuery(found);
    },
  },
}));

vi.mock('../src/models/Case.js', () => ({
  CASE_STATUSES: ['OPEN', 'IN_PROGRESS', 'CLOSED', 'PENDING'],
  default: {
    create: async (data) => {
      const item = {
        _id: new mongoose.Types.ObjectId(),
        ...data,
        createdAt: new Date(),
        updatedAt: new Date(),
        async save() {
          this.updatedAt = new Date();
          return this;
        },
        async deleteOne() {
          const idx = casesStore.findIndex((c) => c._id.toString() === this._id.toString());
          if (idx !== -1) casesStore.splice(idx, 1);
        },
      };
      casesStore.push(item);
      return item;
    },
    find: (filter = {}) => {
      let items = [...casesStore];
      if (filter.status) {
        items = items.filter((c) => c.status === filter.status);
      }
      if (filter.clientId) {
        items = items.filter((c) => c.clientId.toString() === filter.clientId.toString());
      }
      if (filter.$or) {
        items = items.filter((c) =>
          filter.$or.some((cond) => {
            if (cond.createdBy) return c.createdBy.toString() === cond.createdBy.toString();
            if (cond.assignedLawyerId)
              return c.assignedLawyerId.toString() === cond.assignedLawyerId.toString();
            return false;
          })
        );
      }
      return makeQuery(items);
    },
    findById: (id) => {
      const found = casesStore.find((c) => c._id.toString() === id.toString()) || null;
      return makeQuery(found);
    },
    countDocuments: async ({ clientId }) =>
      casesStore.filter((c) => c.clientId.toString() === clientId.toString()).length,
  },
}));

vi.mock('../src/models/Document.js', () => ({
  default: {
    find: () => makeQuery([]),
    deleteMany: async () => ({ deletedCount: 0 }),
  },
}));

vi.mock('../src/models/DocumentChunk.js', () => ({
  default: {
    deleteMany: async () => ({ deletedCount: 0 }),
  },
}));

const { default: app } = await import('../src/app.js');

const tokenA = jwt.sign({ userId: lawyerAId.toString(), role: 'LAWYER' }, process.env.JWT_SECRET);
const tokenB = jwt.sign({ userId: lawyerBId.toString(), role: 'LAWYER' }, process.env.JWT_SECRET);

describe('Client & Case CRUD and Ownership Authorization', () => {
  beforeEach(() => {
    clientsStore.length = 0;
    casesStore.length = 0;
  });

  it('creates, lists, searches, updates, and deletes a client', async () => {
    const createRes = await request(app)
      .post('/api/clients')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        name: 'Acme Holdings',
        email: 'legal@acme.com',
        phone: '+91-9876543210',
        address: 'Bengaluru, India',
      });

    expect(createRes.statusCode).toBe(201);
    const clientId = createRes.body.data.client._id;

    const searchRes = await request(app)
      .get('/api/clients?search=Acme')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(searchRes.statusCode).toBe(200);
    expect(searchRes.body.data.clients).toHaveLength(1);

    // Lawyer B cannot view Lawyer A's client
    const forbiddenRes = await request(app)
      .get(`/api/clients/${clientId}`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(forbiddenRes.statusCode).toBe(403);

    const updateRes = await request(app)
      .patch(`/api/clients/${clientId}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ phone: '+91-9000000000' });
    expect(updateRes.statusCode).toBe(200);
    expect(updateRes.body.data.client.phone).toBe('+91-9000000000');

    const delRes = await request(app)
      .delete(`/api/clients/${clientId}`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(delRes.statusCode).toBe(200);
  });

  it('validates client relationship and performs full Case CRUD', async () => {
    const badCaseRes = await request(app)
      .post('/api/cases')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        title: 'Invalid Client Case',
        clientId: new mongoose.Types.ObjectId().toString(),
        caseType: 'Civil Litigation',
      });
    expect(badCaseRes.statusCode).toBe(404);

    const clientRes = await request(app)
      .post('/api/clients')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        name: 'Northstar Pvt Ltd',
        email: 'info@northstar.com',
        phone: '9988776655',
      });
    const clientId = clientRes.body.data.client._id;

    const createCaseRes = await request(app)
      .post('/api/cases')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        caseNumber: 'LF-2026-101',
        title: 'Vendor SLA Breach',
        description: 'Breach of software delivery milestones',
        clientId,
        caseType: 'Contract Dispute',
        status: 'OPEN',
      });
    expect(createCaseRes.statusCode).toBe(201);
    const caseId = createCaseRes.body.data.legalCase._id;

    const filterRes = await request(app)
      .get('/api/cases?status=OPEN')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(filterRes.statusCode).toBe(200);
    expect(filterRes.body.data.cases).toHaveLength(1);

    const updateRes = await request(app)
      .patch(`/api/cases/${caseId}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ status: 'IN_PROGRESS' });
    expect(updateRes.statusCode).toBe(200);
    expect(updateRes.body.data.legalCase.status).toBe('IN_PROGRESS');

    const deleteRes = await request(app)
      .delete(`/api/cases/${caseId}`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(deleteRes.statusCode).toBe(200);
  });
});
