/**
 * Abonnement à l'agenda (étape 7c) : chaque personne peut créer un lien privé que son téléphone (Google Agenda,
 * Calendrier d'Apple…) relit tout seul. Le lien porte un jeton aléatoire ; seule son empreinte est en base, il n'est
 * montré qu'à la création, et en créer un nouveau révoque l'ancien. Le flux couvre 2 semaines passées et 10 à venir.
 *
 * L'appli tourne pour l'instant en local : l'abonnement ne fonctionnera qu'une fois le serveur joignable depuis
 * Internet (les agendas viennent lire le flux eux-mêmes). L'export .ics manuel reste disponible.
 */
import { createHash, randomBytes } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { eq } from 'drizzle-orm';
import {
  construireIcs,
  creerPlanningComplet,
  evenementsAgenda,
  isoShift,
  mondayIsoOf,
  toIso,
} from '@planning/domain';
import type { Base } from '../db/client.js';
import { agendaJetons, personnes } from '../db/schema.js';
import type { Magasin } from './donnees.js';
import { ErreurHttp, exigerConnexion } from './outils.js';

const empreinte = (jeton: string): string => createHash('sha256').update(jeton).digest('hex');
/** 32 octets en base64url : 43 caractères. */
const FICHIER = /^([A-Za-z0-9_-]{43})\.ics$/;
export const SEMAINES_PASSEES = 2;
export const SEMAINES_FLUX = 12;

export function routesAgenda(app: FastifyInstance, db: Base, magasin: Magasin, maintenant: () => Date) {
  app.get('/api/agenda/lien', async (req) => {
    const moi = exigerConnexion(req);
    const [l] = await db.select().from(agendaJetons).where(eq(agendaJetons.personneId, moi.id));
    return l ? { actif: true, creeLe: l.creeLe } : { actif: false };
  });

  app.post('/api/agenda/lien', async (req) => {
    const moi = exigerConnexion(req);
    const jeton = randomBytes(32).toString('base64url');
    const creeLe = maintenant().toISOString();
    await db
      .insert(agendaJetons)
      .values({ personneId: moi.id, empreinte: empreinte(jeton), creeLe })
      .onConflictDoUpdate({ target: agendaJetons.personneId, set: { empreinte: empreinte(jeton), creeLe } });
    return { jeton, creeLe };
  });

  app.delete('/api/agenda/lien', async (req, reply) => {
    const moi = exigerConnexion(req);
    await db.delete(agendaJetons).where(eq(agendaJetons.personneId, moi.id));
    return reply.code(204).send();
  });

  // Public : le jeton tient lieu de connexion (les agendas n'envoient pas de cookie).
  app.get('/api/agenda/:fichier', async (req, reply) => {
    const m = FICHIER.exec((req.params as { fichier: string }).fichier);
    if (!m) throw new ErreurHttp(404, 'Agenda introuvable');
    const [l] = await db
      .select({ personne: personnes })
      .from(agendaJetons)
      .innerJoin(personnes, eq(personnes.id, agendaJetons.personneId))
      .where(eq(agendaJetons.empreinte, empreinte(m[1]!)));
    if (!l) throw new ErreurHttp(404, 'Agenda introuvable');
    const p = l.personne;
    const instant = maintenant();
    const P = creerPlanningComplet(await magasin.etat(await magasin.lire()));
    const lundi = isoShift(mondayIsoOf(toIso(instant)), -7 * SEMAINES_PASSEES);
    const evenements =
      p.categorie === 'iade' || p.categorie === 'mar'
        ? evenementsAgenda(P, { name: p.nom, roleType: p.categorie }, lundi, SEMAINES_FLUX)
        : [];
    return reply
      .type('text/calendar; charset=utf-8')
      .header('Cache-Control', 'private, max-age=900')
      .send(construireIcs(p.nom, evenements, instant));
  });
}
