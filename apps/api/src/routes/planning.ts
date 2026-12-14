/**
 * État du planning modifiable par les éditeurs (étape 5b) : modifications des cases datées (écrans de salles,
 * Programmation) et gabarit (Planning types). Lecture pour tout compte connecté, modification réservée aux éditeurs.
 * Le serveur fait foi : il relit la case dans le planning et applique lui-même les règles du paquet métier ;
 * le navigateur n'envoie que l'intention (quelle case, quelle valeur).
 */
import type { FastifyInstance } from 'fastify';
import { desc } from 'drizzle-orm';
import {
  AffectationImpossible,
  affecterCase,
  modifierCaseGabarit,
  programmer,
  supprimerModification,
} from '@planning/domain';
import type { Base } from '../db/client.js';
import { journal } from '../db/schema.js';
import { Affectation, ModificationGabarit, ParamModification, Programmation } from '../schemas.js';
import type { Magasin } from './donnees.js';
import { ErreurHttp, exigerConnexion, exigerEditeur, valider } from './outils.js';

export function routesPlanning(app: FastifyInstance, db: Base, magasin: Magasin): void {
  const { lire, ecrire, enSerie } = magasin;

  app.get('/api/planning', async (req) => {
    exigerConnexion(req);
    return { donnees: await lire() };
  });

  app.post('/api/planning/affectations', async (req) => {
    const moi = exigerEditeur(req);
    const demande = valider(Affectation, req.body);
    return enSerie(async () => {
      const donnees = await lire();
      const etat = await magasin.etat(donnees);
      let r;
      try {
        r = affecterCase(etat, demande);
      } catch (e) {
        if (e instanceof AffectationImpossible) throw new ErreurHttp(409, e.message);
        throw e;
      }
      if (!r.journal.length) return { donnees };
      return { donnees: await ecrire(donnees, { overrides: r.overrides }, moi, r.journal) };
    });
  });

  app.post('/api/planning/modifications', async (req) => {
    const moi = exigerEditeur(req);
    const p = valider(Programmation, req.body);
    return enSerie(async () => {
      const donnees = await lire();
      const r = programmer(donnees.overrides, p);
      return { donnees: await ecrire(donnees, { overrides: r.overrides }, moi, r.journal) };
    });
  });

  app.delete('/api/planning/modifications/:id', async (req) => {
    const moi = exigerEditeur(req);
    const { id } = valider(ParamModification, req.params);
    return enSerie(async () => {
      const donnees = await lire();
      const r = supprimerModification(donnees.overrides, id);
      if (!r) throw new ErreurHttp(404, 'Modification introuvable');
      return { donnees: await ecrire(donnees, { overrides: r.overrides }, moi, r.journal) };
    });
  });

  app.post('/api/planning/gabarit', async (req) => {
    const moi = exigerEditeur(req);
    const { action, ...position } = valider(ModificationGabarit, req.body);
    return enSerie(async () => {
      const donnees = await lire();
      const r = modifierCaseGabarit(donnees.casesGabarit, position, action);
      return { donnees: await ecrire(donnees, { casesGabarit: r.cases }, moi, r.journal) };
    });
  });

  /** Journal (lecture) : réservé aux éditeurs, du plus récent au plus ancien. */
  app.get('/api/planning/journal', async (req) => {
    exigerEditeur(req);
    const lignes = await db.select().from(journal).orderBy(desc(journal.id)).limit(500);
    return {
      journal: lignes.map(({ id, horodatage, role, cat, texte }) => ({ id, horodatage, role, cat, texte })),
    };
  });
}
