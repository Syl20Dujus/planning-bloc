/**
 * Historique des modifications et sauvegarde (étape 6d, js/13-sauvegarde.js).
 * - `GET /api/historique` : journal filtré selon le mode (catégories IADE et MAR réservées à leurs éditeurs), comme
 *   l'onglet Historique de l'ancienne appli ; 200 entrées au plus.
 * - `GET /api/sauvegarde` : fichier JSON des données enregistrées (planning, paie, journal, équipes sans coordonnées)
 *   pour les cadres IADE. La synchronisation entre appareils de l'ancienne appli n'a plus lieu d'être : le serveur
 *   fait foi. Le planning réel n'y figure pas (il se réimporte depuis les tableurs).
 */
import type { FastifyInstance } from 'fastify';
import { desc, inArray } from 'drizzle-orm';
import {
  LIMITE_HISTORIQUE,
  categoriesHistorique,
  estEditeurIade,
  filtreHistorique,
  filtresHistorique,
  horodatageIso,
  ongletVisible,
  toIso,
} from '@planning/domain';
import { z } from 'zod';
import type { Base } from '../db/client.js';
import { journal, personnes } from '../db/schema.js';
import type { Magasin } from './donnees.js';
import { ErreurHttp, exigerConnexion, valider } from './outils.js';

const RequeteHistorique = z.object({ filtre: z.string().max(20).optional() });

/** Format du fichier de sauvegarde. */
export const FORMAT_SAUVEGARDE = 'planning-bloc/sauvegarde';
export const VERSION_SAUVEGARDE = 1;

export function routesHistorique(
  app: FastifyInstance,
  db: Base,
  magasin: Magasin,
  maintenant: () => Date,
): void {
  app.get('/api/historique', async (req) => {
    const moi = exigerConnexion(req);
    if (!ongletVisible(moi.mode, 'historique')) throw new ErreurHttp(403, 'Historique réservé aux éditeurs.');
    const { filtre } = valider(RequeteHistorique, req.query);
    const f = filtreHistorique(moi.mode, filtre);
    const cats = f === 'tout' ? categoriesHistorique(moi.mode) : [f];
    const lignes = await db
      .select()
      .from(journal)
      .where(inArray(journal.cat, cats))
      .orderBy(desc(journal.id))
      .limit(LIMITE_HISTORIQUE);
    return {
      filtre: f,
      filtres: filtresHistorique(moi.mode),
      entrees: lignes.map((l) => ({
        id: l.id,
        ts: horodatageIso(l.horodatage),
        role: l.role,
        cat: l.cat,
        text: l.texte,
      })),
    };
  });

  app.get('/api/sauvegarde', async (req, reply) => {
    const moi = exigerConnexion(req);
    if (!estEditeurIade(moi.mode)) throw new ErreurHttp(403, 'Sauvegarde réservée aux cadres IADE.');
    const quand = maintenant();
    const [donnees, paie, lignes, equipe] = await Promise.all([
      magasin.lire(),
      magasin.lirePaie(),
      db.select().from(journal).orderBy(desc(journal.id)),
      db
        .select({
          nom: personnes.nom,
          categorie: personnes.categorie,
          mode: personnes.mode,
          identifiant: personnes.identifiant,
          dateEntree: personnes.dateEntree,
          anciennetePrecedente: personnes.anciennetePrecedente,
        })
        .from(personnes),
    ]);
    reply.header('content-disposition', `attachment; filename="sauvegarde-planning-${toIso(quand)}.json"`);
    return {
      format: FORMAT_SAUVEGARDE,
      version: VERSION_SAUVEGARDE,
      exporteLe: quand.toISOString(),
      exportePar: moi.nom,
      donnees,
      paie,
      equipe,
      journal: lignes.map((l) => ({
        ts: horodatageIso(l.horodatage),
        role: l.role,
        cat: l.cat,
        text: l.texte,
      })),
    };
  });
}
