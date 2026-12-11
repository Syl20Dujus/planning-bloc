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
  DONNEES_VIDES,
  MODE_LABELS,
  affecterCase,
  etatDepuisDonnees,
  modifierCaseGabarit,
  programmer,
  supprimerModification,
  type CasesGabarit,
  type DonneesPlanning,
  type LigneJournal,
  type Modification,
} from '@planning/domain';
import type { Base } from '../db/client.js';
import { journal, planningDonnees, type Personne } from '../db/schema.js';
import { Affectation, ModificationGabarit, ParamModification, Programmation } from '../schemas.js';
import { ErreurHttp, exigerConnexion, exigerEditeur, valider } from './outils.js';

type Cle = keyof DonneesPlanning;

export function routesPlanning(app: FastifyInstance, db: Base): void {
  /** Les modifications sont sérialisées : chacune relit l'état laissé par la précédente. */
  let file: Promise<unknown> = Promise.resolve();
  const enSerie = <T>(f: () => Promise<T>): Promise<T> => {
    const r = file.then(f, f);
    file = r.catch(() => undefined);
    return r;
  };

  const lire = async (): Promise<DonneesPlanning> => {
    const lignes = await db.select().from(planningDonnees);
    const v = (cle: Cle) => lignes.find((l) => l.cle === cle)?.valeur;
    return {
      overrides: (v('overrides') as Modification[] | undefined) ?? DONNEES_VIDES.overrides,
      casesGabarit: (v('casesGabarit') as CasesGabarit | undefined) ?? DONNEES_VIDES.casesGabarit,
    };
  };

  const ecrire = async (cle: Cle, valeur: unknown, auteur: Personne, lignes: readonly LigneJournal[]) => {
    await db
      .insert(planningDonnees)
      .values({ cle, valeur })
      .onConflictDoUpdate({
        target: planningDonnees.cle,
        set: { valeur, modifieLe: new Date().toISOString() },
      });
    if (lignes.length)
      await db.insert(journal).values(
        lignes.map((l) => ({
          personneId: auteur.id,
          role: MODE_LABELS[auteur.mode],
          cat: l.cat,
          texte: l.text,
        })),
      );
  };

  app.get('/api/planning', async (req) => {
    exigerConnexion(req);
    return { donnees: await lire() };
  });

  app.post('/api/planning/affectations', async (req) => {
    const moi = exigerEditeur(req);
    const demande = valider(Affectation, req.body);
    return enSerie(async () => {
      const donnees = await lire();
      let r;
      try {
        r = affecterCase(etatDepuisDonnees(donnees), demande);
      } catch (e) {
        if (e instanceof AffectationImpossible) throw new ErreurHttp(409, e.message);
        throw e;
      }
      if (r.journal.length) await ecrire('overrides', r.overrides, moi, r.journal);
      return { donnees: { ...donnees, overrides: r.journal.length ? r.overrides : donnees.overrides } };
    });
  });

  app.post('/api/planning/modifications', async (req) => {
    const moi = exigerEditeur(req);
    const p = valider(Programmation, req.body);
    return enSerie(async () => {
      const donnees = await lire();
      const r = programmer(donnees.overrides, p);
      await ecrire('overrides', r.overrides, moi, r.journal);
      return { donnees: { ...donnees, overrides: r.overrides } };
    });
  });

  app.delete('/api/planning/modifications/:id', async (req) => {
    const moi = exigerEditeur(req);
    const { id } = valider(ParamModification, req.params);
    return enSerie(async () => {
      const donnees = await lire();
      const r = supprimerModification(donnees.overrides, id);
      if (!r) throw new ErreurHttp(404, 'Modification introuvable');
      await ecrire('overrides', r.overrides, moi, r.journal);
      return { donnees: { ...donnees, overrides: r.overrides } };
    });
  });

  app.post('/api/planning/gabarit', async (req) => {
    const moi = exigerEditeur(req);
    const { action, ...position } = valider(ModificationGabarit, req.body);
    return enSerie(async () => {
      const donnees = await lire();
      const r = modifierCaseGabarit(donnees.casesGabarit, position, action);
      await ecrire('casesGabarit', r.cases, moi, r.journal);
      return { donnees: { ...donnees, casesGabarit: r.cases } };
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
