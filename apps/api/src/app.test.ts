import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { appDeTest } from './test-outils.js';

let app: FastifyInstance;
beforeAll(async () => {
  ({ app } = await appDeTest());
});
afterAll(() => app.close());

describe('API', () => {
  it('GET /health répond ok', async () => {
    const res = await app.inject({ method: 'GET', url: '/health' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: 'ok' });
  });
  it('GET /api/aujourdhui renvoie la date et la parité', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/aujourdhui' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      parite: expect.stringMatching(/^(paire|impaire)$/),
    });
  });
  it('route inconnue → 404', async () => {
    const res = await app.inject({ method: 'GET', url: '/inconnue' });
    expect(res.statusCode).toBe(404);
  });
  it('JSON mal formé → 400', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/connexion',
      headers: { 'content-type': 'application/json' },
      payload: '{',
    });
    expect(res.statusCode).toBe(400);
  });
});
