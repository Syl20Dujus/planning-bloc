/**
 * Construction de l'application Fastify, séparée du démarrage (server.ts)
 * pour pouvoir la tester sans ouvrir de port (app.inject).
 */
import Fastify, { type FastifyInstance } from 'fastify';
import { parityFromDate, toIso } from '@planning/domain';

export function buildApp(opts: { logger?: boolean } = {}): FastifyInstance {
  const app = Fastify({ logger: opts.logger ?? false });

  app.get('/health', async () => ({ status: 'ok' }));

  // Route de démonstration : prouve que l'API utilise bien le paquet métier.
  app.get('/api/aujourdhui', async () => {
    const now = new Date();
    return { date: toIso(now), parite: parityFromDate(now) };
  });

  return app;
}
