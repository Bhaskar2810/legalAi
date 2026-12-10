import request from 'supertest';
import { describe, it, expect } from 'vitest';
import app from '../src/app.js';

describe('Health and Error Handling', () => {
  it('GET /api/health should return 200 and service status', async () => {
    const res = await request(app).get('/api/health');

    expect(res.statusCode).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.message).toBe('LegalFlow AI API is running');
    expect(res.body.data).toMatchObject({
      status: 'ok',
      database: expect.any(String),
      environment: expect.any(String),
    });
    expect(typeof res.body.data.uptimeSeconds).toBe('number');
    expect(res.body.data.timestamp).toBeTruthy();
  });

  it('GET /api/non-existent should return 404 JSON error', async () => {
    const res = await request(app).get('/api/non-existent');

    expect(res.statusCode).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toContain('Route not found');
  });
});
