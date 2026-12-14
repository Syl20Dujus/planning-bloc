/**
 * Construction de l'application Fastify, séparée du démarrage (server.ts)
 * pour pouvoir la tester sans ouvrir de port (app.inject).
 */
import Fastify, { type FastifyInstance } from 'fastify';
import cookie from '@fastify/cookie';
import { parityFromDate, toIso, type IsoDate } from '@planning/domain';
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
  /** Date du jour (tests) : par défaut, l'horloge du serveur. */
  aujourdhui?: () => IsoDate;
  /** Horloge (tests) : horodatage des clôtures et des visas, année des compteurs. */
  maintenant?: () => Date;
}

export function buildApp(opts: OptionsApp): FastifyInstance {
  const app = Fastify({ logger: opts.logger ?? false });
  app.register(cookie);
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

  routesAuth(app, opts.db, opts.cookieSecurise ?? false);
  routesPersonnes(app, opts.db);
  const magasin = creerMagasin(opts.db);
  routesPlanning(app, opts.db, magasin);
  routesDemandes(app, magasin, opts.aujourdhui ?? (() => toIso(new Date())));
  routesPaie(app, opts.db, magasin, opts.maintenant ?? (() => new Date()));
  routesMar(app, magasin);
  routesChirurgiens(app, magasin);
  routesHistorique(app, opts.db, magasin, opts.maintenant ?? (() => new Date()));
  routesAgenda(app, opts.db, magasin, opts.maintenant ?? (() => new Date()));

  return app;
}
