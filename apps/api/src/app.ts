/**
 * Construction de l'application Fastify, séparée du démarrage (server.ts)
 * pour pouvoir la tester sans ouvrir de port (app.inject).
 */
import Fastify, { type FastifyInstance } from 'fastify';
import cookie from '@fastify/cookie';
import fastifyStatic from '@fastify/static';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { parityFromDate, toIso, type IsoDate } from '@planning/domain';
import type { LimiteConnexion } from './auth/limite-connexion.js';
import type { Base } from './db/client.js';
import { routesAgenda } from './routes/agenda.js';
import { routesAuth } from './routes/auth.js';
import { routesPersonnes } from './routes/personnes.js';
import { routesDemandes } from './routes/demandes.js';
import { creerMagasin } from './routes/donnees.js';
import { routesHistorique } from './routes/historique.js';
import { routesChirurgiens } from './routes/chirurgiens.js';
import { routesMar } from './routes/mar.js';
import { routesPaie } from './routes/paie.js';
import { routesPlanning } from './routes/planning.js';
import { ErreurHttp, chargerSession } from './routes/outils.js';

export interface OptionsApp {
  db: Base;
  logger?: boolean;
  cookieSecurise?: boolean;
  /** Derrière un proxy (Caddy, tunnel) : adresse du client lue dans X-Forwarded-For (limite des connexions). */
  derriereProxy?: boolean;
  /** Dossier de l'appli web construite (`apps/web/dist`) : servie par l'API, avec retour à index.html. */
  dossierWeb?: string;
  /** Limite des tentatives de connexion (tests). */
  limiteConnexion?: LimiteConnexion;
  /** Date du jour (tests) : par défaut, l'horloge du serveur. */
  aujourdhui?: () => IsoDate;
  /** Horloge (tests) : horodatage des clôtures et des visas, année des compteurs. */
  maintenant?: () => Date;
}

export function buildApp(opts: OptionsApp): FastifyInstance {
  const app = Fastify({ logger: opts.logger ?? false, trustProxy: opts.derriereProxy ?? false });
  app.register(cookie);
  app.addHook('onSend', async (_req, reply) => {
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('Referrer-Policy', 'same-origin');
    reply.header('X-Frame-Options', 'DENY');
    reply.header(
      'Content-Security-Policy',
      "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
    );
  });
  app.decorateRequest('personne', null);
  app.addHook('preHandler', chargerSession(opts.db));

  app.setErrorHandler((err, req, reply) => {
    if (err instanceof ErreurHttp) {
      return reply
        .code(err.statusCode)
        .send({ erreur: err.message, ...(err.details ? { details: err.details } : {}) });
    }
    const code = (err as { statusCode?: number }).statusCode;
    if (code && code < 500) return reply.code(code).send({ erreur: (err as Error).message });
    req.log.error(err);
    return reply.code(500).send({ erreur: 'Erreur interne' });
  });

  app.get('/health', async () => ({ status: 'ok' }));

  // Route de démonstration : prouve que l'API utilise bien le paquet métier.
  app.get('/api/aujourdhui', async () => {
    const now = new Date();
    return { date: toIso(now), parite: parityFromDate(now) };
  });

  routesAuth(app, opts.db, opts.cookieSecurise ?? false, opts.limiteConnexion);
  routesPersonnes(app, opts.db);
  const magasin = creerMagasin(opts.db);
  routesPlanning(app, opts.db, magasin);
  routesDemandes(app, magasin, opts.aujourdhui ?? (() => toIso(new Date())));
  routesPaie(app, opts.db, magasin, opts.maintenant ?? (() => new Date()));
  routesMar(app, magasin);
  routesChirurgiens(app, magasin);
  routesHistorique(app, opts.db, magasin, opts.maintenant ?? (() => new Date()));
  routesAgenda(app, opts.db, magasin, opts.maintenant ?? (() => new Date()));

  if (opts.dossierWeb) servirWeb(app, resolve(opts.dossierWeb));

  return app;
}

/** Sert l'appli web construite ; toute adresse inconnue hors `/api` renvoie index.html (navigation côté client). */
function servirWeb(app: FastifyInstance, dossier: string): void {
  if (!existsSync(resolve(dossier, 'index.html')))
    throw new Error(
      `${dossier}/index.html introuvable : construire l'appli web (pnpm --filter @planning/web build).`,
    );
  app.register(fastifyStatic, { root: dossier, wildcard: false, index: 'index.html' });
  app.setNotFoundHandler((req, reply) => {
    if (req.method === 'GET' && !req.url.startsWith('/api/')) return reply.sendFile('index.html');
    return reply.code(404).send({ erreur: 'Introuvable' });
  });
}
