/**
 * Sauvegarde JSON (cadres IADE) : format du fichier, lecture et contrôle avant restauration (étape 7g), résumé de son
 * contenu. La restauration remplace le planning enregistré et la paie ; comptes, droits, journal et planning réel ne
 * changent pas. Le serveur garde une copie de l'état d'avant, que l'on peut remettre en place.
 */
import type { DonneesPlanning } from '../edition/donnees.js';
import { DONNEES_VIDES } from '../edition/donnees.js';
import { PAIE_VIDE, type DonneesPaie } from '../paie/paie.js';
import type { LigneJournal } from '../planning/modifications.js';

export const FORMAT_SAUVEGARDE = 'planning-bloc/sauvegarde';
export const VERSION_SAUVEGARDE = 1;

/** Fichier refusé : le message dit pourquoi, en français, pour l'écran. */
export class SauvegardeInvalide extends Error {}

export interface ResumeSauvegarde {
  readonly modifications: number;
  readonly demandes: number;
  readonly echanges: number;
  readonly souhaits: number;
  readonly joursMar: number;
  readonly corrections: number;
  readonly ecritures: number;
  readonly clotures: number;
  readonly visas: number;
}

export interface SauvegardeLue {
  readonly exporteLe: string;
  readonly exportePar: string;
  readonly donnees: DonneesPlanning;
  readonly paie: DonneesPaie;
  readonly resume: ResumeSauvegarde;
}

const estObjet = (x: unknown): x is Record<string, unknown> =>
  typeof x === 'object' && x !== null && !Array.isArray(x);

/** Reprend les parties connues, au type attendu (liste ou table) ; une partie absente garde sa valeur vide. */
function parties<T extends object>(source: unknown, vide: T, nom: string): T {
  if (!estObjet(source)) throw new SauvegardeInvalide(`La partie « ${nom} » est absente ou illisible.`);
  const out: Record<string, unknown> = { ...(vide as Record<string, unknown>) };
  for (const [cle, defaut] of Object.entries(vide)) {
    if (!(cle in source)) continue;
    const v = source[cle];
    const ok = Array.isArray(defaut) ? Array.isArray(v) && v.every(estObjet) : estObjet(v);
    if (!ok) throw new SauvegardeInvalide(`La partie « ${nom}.${cle} » est illisible.`);
    out[cle] = v;
  }
  return out as T;
}

export function resumeSauvegarde(donnees: DonneesPlanning, paie: DonneesPaie): ResumeSauvegarde {
  return {
    modifications: donnees.overrides.length,
    demandes: donnees.leaveRequests.length,
    echanges: donnees.exchanges.length,
    souhaits: donnees.souhaits.length,
    joursMar: Object.keys(donnees.marExtra).length,
    corrections: Object.keys(donnees.ficheCorrections).length,
    ecritures: paie.ecritures.length,
    clotures: Object.keys(paie.clotures).length,
    visas: Object.values(paie.visas).reduce((s, m) => s + Object.keys(m).length, 0),
  };
}

/** Lit un fichier de sauvegarde (objet JSON déjà analysé) ; lève `SauvegardeInvalide` s'il n'est pas utilisable. */
export function lireSauvegarde(x: unknown): SauvegardeLue {
  if (!estObjet(x) || x.format !== FORMAT_SAUVEGARDE)
    throw new SauvegardeInvalide('Ce fichier n’est pas une sauvegarde du planning.');
  if (typeof x.version !== 'number' || x.version < 1 || x.version > VERSION_SAUVEGARDE)
    throw new SauvegardeInvalide(
      'Version de sauvegarde inconnue : faite par une version plus récente de l’application ?',
    );
  const exporteLe = typeof x.exporteLe === 'string' ? x.exporteLe : '';
  if (!exporteLe || Number.isNaN(Date.parse(exporteLe)))
    throw new SauvegardeInvalide('Date de la sauvegarde illisible.');
  const donnees = parties(x.donnees, DONNEES_VIDES, 'donnees');
  const paie = parties(x.paie, PAIE_VIDE, 'paie');
  return {
    exporteLe,
    exportePar: typeof x.exportePar === 'string' ? x.exportePar : '',
    donnees,
    paie,
    resume: resumeSauvegarde(donnees, paie),
  };
}

const pluriel = (n: number, un: string, plusieurs: string) => `${n} ${n > 1 ? plusieurs : un}`;

/** Lignes de l'aperçu : ce que la restauration va remettre en place. */
export function lignesResume(r: ResumeSauvegarde): { planning: string; paie: string } {
  return {
    planning: [
      pluriel(r.modifications, 'modification', 'modifications'),
      pluriel(r.demandes, 'demande', 'demandes'),
      pluriel(r.echanges, 'échange', 'échanges'),
      pluriel(r.souhaits, 'souhait', 'souhaits'),
      pluriel(r.joursMar, 'jour de vacations MAR', 'jours de vacations MAR'),
      pluriel(r.corrections, 'correction de fiche', 'corrections de fiche'),
    ].join(', '),
    paie: [
      pluriel(r.ecritures, 'écriture d’heures', 'écritures d’heures'),
      pluriel(r.clotures, 'mois clôturé', 'mois clôturés'),
      pluriel(r.visas, 'visa', 'visas'),
    ].join(', '),
  };
}

/** Copie de l'état d'avant la dernière restauration, gardée par le serveur pour pouvoir l'annuler. */
export interface CopieRestauration {
  /** Horodatage ISO de la restauration. */
  readonly le: string;
  readonly par: string;
  /** Date de la sauvegarde restaurée. */
  readonly exporteLe: string;
  readonly donnees: DonneesPlanning;
  readonly paie: DonneesPaie;
}

/** Ce que l'écran affiche de la copie (sans les données). */
export type InfoRestauration = Pick<CopieRestauration, 'le' | 'par' | 'exporteLe'>;

export const infoRestauration = (c: CopieRestauration | null): InfoRestauration | null =>
  c && { le: c.le, par: c.par, exporteLe: c.exporteLe };

/** JJ/MM/AAAA d'un horodatage ISO (UTC, comme le fichier). */
export const jourSauvegarde = (iso: string) => {
  const [a, m, j] = iso.slice(0, 10).split('-');
  return `${j}/${m}/${a}`;
};

/** Lignes du journal (catégorie générale, visible de tous les éditeurs). */
export const journalRestauration = (exporteLe: string): LigneJournal => ({
  cat: 'general',
  text: `Sauvegarde du ${jourSauvegarde(exporteLe)} restaurée (planning et paie ; état précédent conservé)`,
});
export const journalAnnulationRestauration = (exporteLe: string): LigneJournal => ({
  cat: 'general',
  text: `Restauration de la sauvegarde du ${jourSauvegarde(exporteLe)} annulée : planning et paie remis comme avant`,
});
