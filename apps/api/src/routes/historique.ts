/**
 * Historique des modifications et sauvegarde (étape 6d, js/13-sauvegarde.js).
 * - `GET /api/historique` : journal filtré selon le mode (catégories IADE et MAR réservées à leurs éditeurs), comme
 *   l'onglet Historique de l'ancienne appli ; 200 entrées au plus.
 * - `GET /api/sauvegarde` : fichier JSON des données enregistrées (planning, paie, journal, équipes sans coordonnées)
 *   pour les cadres IADE.
 * - `POST /api/sauvegarde/restauration` (étape 7g) : remet en place le planning et la paie d'un fichier de
 *   sauvegarde ; comptes, droits, journal et réel ne changent pas. L'état d'avant est gardé (une seule copie) :
 *   `GET` la décrit, `POST …/annulation` la remet en place. La synchronisation entre appareils de l'ancienne appli n'a plus lieu d'être : le serveur
 *   fait foi. Le planning réel n'y figure pas (il se réimporte depuis les tableurs).
 */
import type { FastifyInstance } from 'fastify';
import { desc, inArray } from 'drizzle-orm';
import {
  FORMAT_SAUVEGARDE,
  LIMITE_HISTORIQUE,
  SauvegardeInvalide,
  VERSION_SAUVEGARDE,
  categoriesHistorique,
  estEditeurIade,
  filtreHistorique,
  filtresHistorique,
  horodatageIso,
  infoRestauration,
  journalAnnulationRestauration,
  journalRestauration,
  lireSauvegarde,
  ongletVisible,
  toIso,
} from '@planning/domain';
import { z } from 'zod';
import type { Base } from '../db/client.js';
import { journal, personnes } from '../db/schema.js';
import type { Magasin } from './donnees.js';
import { ErreurHttp, exigerConnexion, valider } from './outils.js';

const RequeteHistorique = z.object({ filtre: z.string().max(20).optional() });

/** Taille maximale d'un fichier de sauvegarde envoyé pour restauration. */
const LIMITE_RESTAURATION = 20 * 1024 * 1024;

const exigerCadreIade = (req: Parameters<typeof exigerConnexion>[0]) => {
  const moi = exigerConnexion(req);
  if (!estEditeurIade(moi.mode)) throw new ErreurHttp(403, 'Sauvegarde réservée aux cadres IADE.');
  return moi;
};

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
    const moi = exigerCadreIade(req);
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

  app.get('/api/sauvegarde/restauration', async (req) => {
    exigerCadreIade(req);
    return { copie: infoRestauration(await magasin.lireCopie()) };
  });

  app.post('/api/sauvegarde/restauration', { bodyLimit: LIMITE_RESTAURATION }, async (req) => {
    const moi = exigerCadreIade(req);
    let s;
    try {
      s = lireSauvegarde(req.body);
    } catch (e) {
      if (e instanceof SauvegardeInvalide) throw new ErreurHttp(400, e.message);
      throw e;
    }
    const sauvegarde = s;
    return magasin.enSerie(async () => {
      const [avant, paie] = await Promise.all([magasin.lire(), magasin.lirePaie()]);
      const copie = {
        le: maintenant().toISOString(),
        par: moi.nom,
        exporteLe: sauvegarde.exporteLe,
        donnees: avant,
        paie,
      };
      await magasin.ecrireCopie(copie);
      await magasin.ecrirePaie(sauvegarde.paie, moi, []);
      const donnees = await magasin.ecrire(avant, sauvegarde.donnees, moi, [
        journalRestauration(sauvegarde.exporteLe),
      ]);
      return { donnees, copie: infoRestauration(copie) };
    });
  });

  app.post('/api/sauvegarde/restauration/annulation', async (req) => {
    const moi = exigerCadreIade(req);
    return magasin.enSerie(async () => {
      const copie = await magasin.lireCopie();
      if (!copie) throw new ErreurHttp(409, 'Aucune restauration à annuler.');
      await magasin.ecrirePaie(copie.paie, moi, []);
      const donnees = await magasin.ecrire(await magasin.lire(), copie.donnees, moi, [
        journalAnnulationRestauration(copie.exporteLe),
      ]);
      await magasin.ecrireCopie(null);
      return { donnees, copie: null };
    });
  });
}
