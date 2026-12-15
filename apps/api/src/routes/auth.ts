/** Connexion, déconnexion, session courante et changement de son propre mot de passe. */
import type { FastifyInstance } from 'fastify';
import { eq } from 'drizzle-orm';
import type { Base } from '../db/client.js';
import { personnes } from '../db/schema.js';
import { estArgon2, hacher, verifier } from '../auth/mots-de-passe.js';
import {
  COOKIE_SESSION,
  DUREE_SESSION_MS,
  fermerSession,
  fermerSessionsDe,
  ouvrirSession,
} from '../auth/sessions.js';
import { creerLimiteConnexion, type LimiteConnexion } from '../auth/limite-connexion.js';
import { ChangementMotDePasse, Connexion } from '../schemas.js';
import { ErreurHttp, valider, vuePersonne } from './outils.js';

export function routesAuth(
  app: FastifyInstance,
  db: Base,
  cookieSecurise: boolean,
  limite: LimiteConnexion = creerLimiteConnexion(),
): void {
  const poserCookie = (reply: import('fastify').FastifyReply, jeton: string) =>
    reply.setCookie(COOKIE_SESSION, jeton, {
      httpOnly: true,
      sameSite: 'strict',
      secure: cookieSecurise,
      path: '/',
      maxAge: DUREE_SESSION_MS / 1000,
    });

  app.post('/api/auth/connexion', async (req, reply) => {
    const { identifiant, motDePasse } = valider(Connexion, req.body);
    const attente = limite.attente(identifiant, req.ip);
    if (attente)
      throw new ErreurHttp(
        429,
        `Trop de tentatives de connexion : réessayez dans ${attente} minute${attente > 1 ? 's' : ''}.`,
      );
    const [p] = await db.select().from(personnes).where(eq(personnes.identifiant, identifiant));
    const ok = await verifier(p?.motDePasseHash ?? null, motDePasse);
    if (!p || !ok) {
      limite.echec(identifiant, req.ip);
      throw new ErreurHttp(401, 'Identifiant ou mot de passe incorrect');
    }
    limite.succes(identifiant);
    if (p.motDePasseHash && !estArgon2(p.motDePasseHash)) {
      await db
        .update(personnes)
        .set({ motDePasseHash: await hacher(motDePasse) })
        .where(eq(personnes.id, p.id));
    }
    poserCookie(reply, await ouvrirSession(db, p.id));
    return { personne: vuePersonne(p, p) };
  });

  app.post('/api/auth/deconnexion', async (req, reply) => {
    const jeton = req.cookies[COOKIE_SESSION];
    if (jeton) await fermerSession(db, jeton);
    reply.clearCookie(COOKIE_SESSION, { path: '/' });
    return reply.code(204).send();
  });

  app.get('/api/auth/moi', async (req) => {
    if (!req.personne) throw new ErreurHttp(401, 'Connexion requise');
    return { personne: vuePersonne(req.personne, req.personne) };
  });

  app.post('/api/auth/mot-de-passe', async (req, reply) => {
    const moi = req.personne;
    if (!moi) throw new ErreurHttp(401, 'Connexion requise');
    const { actuel, nouveau } = valider(ChangementMotDePasse, req.body);
    if (!(await verifier(moi.motDePasseHash, actuel)))
      throw new ErreurHttp(403, 'Mot de passe actuel incorrect');
    await db
      .update(personnes)
      .set({ motDePasseHash: await hacher(nouveau), doitChangerMotDePasse: false })
      .where(eq(personnes.id, moi.id));
    await fermerSessionsDe(db, moi.id);
    poserCookie(reply, await ouvrirSession(db, moi.id));
    return reply.code(204).send();
  });
}
