import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';

process.env.JWT_SECRET = 'test-jwt-secret-key';

const usersStore = [];

vi.mock('../src/models/User.js', () => {
  class MockUser {
    constructor(data) {
      this._id = data._id || new mongoose.Types.ObjectId();
      this.name = data.name;
      this.email = data.email.toLowerCase();
      this.password = data.password;
      this.role = data.role || 'LAWYER';
      this.createdAt = new Date();
    }

    async comparePassword(candidate) {
      return bcrypt.compare(candidate, this.password);
    }

    toJSON() {
      return {
        _id: this._id,
        name: this.name,
        email: this.email,
        role: this.role,
        createdAt: this.createdAt,
      };
    }

    static findOne({ email }) {
      const found = usersStore.find((u) => u.email === email.toLowerCase()) || null;
      return {
        select: async () => found,
        then: (resolve) => resolve(found),
      };
    }

    static async create(data) {
      const hashedPassword = await bcrypt.hash(data.password, 10);
      const user = new MockUser({ ...data, password: hashedPassword });
      usersStore.push(user);
      return user;
    }

    static findById(id) {
      const found = usersStore.find((u) => u._id.toString() === id.toString()) || null;
      return {
        select: async () => (found ? found.toJSON() : null),
        then: (resolve) => resolve(found),
      };
    }
  }

  return { default: MockUser };
});

const { default: app } = await import('../src/app.js');

describe('Authentication & Password Hashing', () => {
  beforeEach(() => {
    usersStore.length = 0;
  });

  it('registers a user, hashes the password, returns JWT, and hides password in response', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Priya Verma',
      email: 'priya@legalflow.ai',
      password: 'Password123!',
    });

    expect(res.statusCode).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.token).toBeTruthy();
    expect(res.body.data.user.email).toBe('priya@legalflow.ai');
    expect(res.body.data.user.password).toBeUndefined();

    // Verify stored password in store is a bcrypt hash, not plaintext
    expect(usersStore[0].password).not.toBe('Password123!');
    const matches = await bcrypt.compare('Password123!', usersStore[0].password);
    expect(matches).toBe(true);
  });

  it('rejects duplicate registration with 409', async () => {
    await request(app).post('/api/auth/register').send({
      name: 'Priya Verma',
      email: 'priya@legalflow.ai',
      password: 'Password123!',
    });

    const dup = await request(app).post('/api/auth/register').send({
      name: 'Priya Verma',
      email: 'priya@legalflow.ai',
      password: 'Password123!',
    });

    expect(dup.statusCode).toBe(409);
    expect(dup.body.success).toBe(false);
  });

  it('logs in with valid credentials and rejects wrong password', async () => {
    await request(app).post('/api/auth/register').send({
      name: 'Rohan Mehta',
      email: 'rohan@legalflow.ai',
      password: 'SecretPass99',
    });

    const badLogin = await request(app).post('/api/auth/login').send({
      email: 'rohan@legalflow.ai',
      password: 'WrongPassword',
    });
    expect(badLogin.statusCode).toBe(401);

    const goodLogin = await request(app).post('/api/auth/login').send({
      email: 'rohan@legalflow.ai',
      password: 'SecretPass99',
    });
    expect(goodLogin.statusCode).toBe(200);
    expect(goodLogin.body.data.token).toBeTruthy();
    expect(goodLogin.body.data.user.password).toBeUndefined();

    const decoded = jwt.verify(goodLogin.body.data.token, process.env.JWT_SECRET);
    expect(decoded.role).toBe('LAWYER');
  });

  it('protects GET /api/auth/me with JWT middleware', async () => {
    const noTokenRes = await request(app).get('/api/auth/me');
    expect(noTokenRes.statusCode).toBe(401);

    const badTokenRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer invalid.jwt.token');
    expect(badTokenRes.statusCode).toBe(401);

    const reg = await request(app).post('/api/auth/register').send({
      name: 'Ananya Sen',
      email: 'ananya@legalflow.ai',
      password: 'Password123!',
    });

    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${reg.body.data.token}`);

    expect(meRes.statusCode).toBe(200);
    expect(meRes.body.data.user.email).toBe('ananya@legalflow.ai');
    expect(meRes.body.data.user.password).toBeUndefined();
  });
});
