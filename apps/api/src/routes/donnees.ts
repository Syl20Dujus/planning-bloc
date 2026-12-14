/**
 * Magasin des données du planning (`planning_donnees`, une ligne JSON par partie) et du journal. Partagé par les
 * routes du planning et des demandes : toutes les écritures passent par une seule file, chacune relit l'état laissé
 * par la précédente. Le planning réel (`reel`) et la paie (`paie`) ont chacun leur ligne, lue à part : ils ne
 * repartent pas avec les données du planning.
 */
import {
  DONNEES_VIDES,
  MODE_LABELS,
  PAIE_VIDE,
  REEL_VIDE,
  etatComplet,
  type CopieRestauration,
  type DonneesPaie,
  type DonneesPlanning,
  type DonneesReel,
  type EtatPlanning,
  type LigneJournal,
} from '@planning/domain';
import { eq } from 'drizzle-orm';
import type { Base } from '../db/client.js';
import { journal, planningDonnees, type Personne } from '../db/schema.js';

export type CleDonnees = keyof DonneesPlanning;

export interface Magasin {
  lire(): Promise<DonneesPlanning>;
  /** Enregistre les parties modifiées et les lignes du journal ; rend les données à jour. */
  ecrire(
    avant: DonneesPlanning,
    maj: Partial<DonneesPlanning>,
    /** null : import en ligne de commande, sans compte connecté. */
    auteur: Personne | null,
    lignes: readonly LigneJournal[],
  ): Promise<DonneesPlanning>;
  enSerie<T>(f: () => Promise<T>): Promise<T>;
  lireReel(): Promise<DonneesReel>;
  ecrireReel(r: DonneesReel): Promise<void>;
  /** État complet du planning (données enregistrées et réel), pour rejouer les règles. */
  etat(donnees: DonneesPlanning): Promise<EtatPlanning>;
  lirePaie(): Promise<DonneesPaie>;
  ecrirePaie(paie: DonneesPaie, auteur: Personne, lignes: readonly LigneJournal[]): Promise<DonneesPaie>;
  /** État d'avant la dernière restauration d'une sauvegarde (null : rien à annuler). */
  lireCopie(): Promise<CopieRestauration | null>;
  ecrireCopie(copie: CopieRestauration | null): Promise<void>;
}

/** Ligne de `planning_donnees` qui garde la copie d'avant restauration (ignorée par `lire`). */
const CLE_COPIE = 'avantRestauration';

export function creerMagasin(db: Base): Magasin {
  let file: Promise<unknown> = Promise.resolve();
  let reelEnCache: DonneesReel | null = null;
  const lireLigne = async (cle: string) =>
    (await db.select().from(planningDonnees).where(eq(planningDonnees.cle, cle)))[0]?.valeur;
  const ecrireLigne = async (cle: string, valeur: unknown) => {
    const maintenant = new Date().toISOString();
    await db
      .insert(planningDonnees)
      .values({ cle, valeur })
      .onConflictDoUpdate({ target: planningDonnees.cle, set: { valeur, modifieLe: maintenant } });
  };
  const ecrireJournal = async (auteur: Personne | null, lignes: readonly LigneJournal[]) => {
    if (lignes.length)
      await db.insert(journal).values(
        lignes.map((l) => ({
          personneId: auteur ? auteur.id : null,
          role: auteur ? MODE_LABELS[auteur.mode] : 'Import du tableur',
          cat: l.cat,
          texte: l.text,
        })),
      );
  };
  const lireReel = async () =>
    (reelEnCache ??= ((await lireLigne('reel')) as DonneesReel | undefined) ?? REEL_VIDE);
  return {
    lireReel,
    async ecrireReel(r) {
      await ecrireLigne('reel', r);
      reelEnCache = r;
    },
    async etat(donnees) {
      return etatComplet(donnees, await lireReel());
    },
    async lirePaie() {
      return { ...PAIE_VIDE, ...((await lireLigne('paie')) as DonneesPaie | undefined) };
    },
    async ecrirePaie(paie, auteur, lignes) {
      await ecrireLigne('paie', paie);
      await ecrireJournal(auteur, lignes);
      return paie;
    },
    async lireCopie() {
      return ((await lireLigne(CLE_COPIE)) as CopieRestauration | undefined) ?? null;
    },
    async ecrireCopie(copie) {
      if (copie) await ecrireLigne(CLE_COPIE, copie);
      else await db.delete(planningDonnees).where(eq(planningDonnees.cle, CLE_COPIE));
    },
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
      for (const [cle, valeur] of Object.entries(maj)) await ecrireLigne(cle, valeur);
      await ecrireJournal(auteur, lignes);
      return { ...avant, ...maj };
    },
  };
}
