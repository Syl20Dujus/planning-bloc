/**
 * Magasin des données du planning (`planning_donnees`, une ligne JSON par partie) et du journal. Partagé par les
 * routes du planning et des demandes : toutes les écritures passent par une seule file, chacune relit l'état laissé
 * par la précédente.
 */
import { DONNEES_VIDES, MODE_LABELS, type DonneesPlanning, type LigneJournal } from '@planning/domain';
import type { Base } from '../db/client.js';
import { journal, planningDonnees, type Personne } from '../db/schema.js';

export type CleDonnees = keyof DonneesPlanning;

export interface Magasin {
  lire(): Promise<DonneesPlanning>;
  /** Enregistre les parties modifiées et les lignes du journal ; rend les données à jour. */
  ecrire(
    avant: DonneesPlanning,
    maj: Partial<DonneesPlanning>,
    auteur: Personne,
    lignes: readonly LigneJournal[],
  ): Promise<DonneesPlanning>;
  enSerie<T>(f: () => Promise<T>): Promise<T>;
}

export function creerMagasin(db: Base): Magasin {
  let file: Promise<unknown> = Promise.resolve();
  return {
    enSerie<T>(f: () => Promise<T>): Promise<T> {
      const r = file.then(f, f);
      file = r.catch(() => undefined);
      return r;
    },

    async lire() {
      const lignes = await db.select().from(planningDonnees);
      const d: Record<string, unknown> = { ...DONNEES_VIDES };
      for (const l of lignes) if (l.cle in DONNEES_VIDES) d[l.cle] = l.valeur;
      return d as unknown as DonneesPlanning;
    },

    async ecrire(avant, maj, auteur, lignes) {
      const maintenant = new Date().toISOString();
      for (const [cle, valeur] of Object.entries(maj)) {
        await db
          .insert(planningDonnees)
          .values({ cle, valeur })
          .onConflictDoUpdate({ target: planningDonnees.cle, set: { valeur, modifieLe: maintenant } });
      }
      if (lignes.length)
        await db.insert(journal).values(
          lignes.map((l) => ({
            personneId: auteur.id,
            role: MODE_LABELS[auteur.mode],
            cat: l.cat,
            texte: l.text,
          })),
        );
      return { ...avant, ...maj };
    },
  };
}
