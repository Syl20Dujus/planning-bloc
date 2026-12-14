/**
 * Onglet « Réalisé » (`renderReel2026`, js/05) : le tableur « PLANNING 2026 » semaine par semaine, colonnes du
 * tableur, absences IADE pour les cadres, et bilan des créneaux non tenus par les chirurgiens. Lecture seule.
 */
import { isoShift, mondayIsoOf, parseIsoDate, type IsoDate } from '../calendrier/dates.js';
import type { DonneesReel } from '../edition/donnees.js';

/** Première et dernière semaine du tableur 2026 (lundis). */
export const REALISE_PREMIER = '2026-01-05';
export const REALISE_DERNIER = '2026-12-28';

/** Les jours suivants viennent du tableur 2027 (fusion `reelFusion2027`), absent de cet écran. */
const DEBUT_REEL_2027 = '2027-01-04';

/** Absences du tableur affichées aux cadres, dans l'ordre (`R26_ABS`). */
export const ABSENCES_REALISE: readonly (readonly [string, string])[] = [
  ['OFF', 'Repos'],
  ['REC', 'Récup.'],
  ['CA', 'Congé'],
  ['AM', 'Arrêt'],
  ['SS', 'Sans solde'],
];

const JOURS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
const MOIS_COURTS = [
  'janv.',
  'févr.',
  'mars',
  'avr.',
  'mai',
  'juin',
  'juil.',
  'août',
  'sept.',
  'oct.',
  'nov.',
  'déc.',
];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']; // prettier-ignore

/** Lundi affiché pour une date : celui de sa semaine, ramené dans l'année 2026 du tableur. */
export function lundiRealise(iso: IsoDate): IsoDate {
  const m = mondayIsoOf(iso);
  return m < REALISE_PREMIER || m > REALISE_DERNIER ? REALISE_PREMIER : m;
}

/** Semaine précédente (-1) ou suivante (+1), sans sortir du tableur. */
export function decalerSemaineRealise(lundi: IsoDate, n: number): IsoDate {
  const iso = isoShift(lundi, 7 * n);
  return iso < REALISE_PREMIER ? REALISE_PREMIER : iso > REALISE_DERNIER ? REALISE_DERNIER : iso;
}

/** « lun. 5 janv. » */
export function jourRealise(iso: IsoDate): string {
  const d = parseIsoDate(iso);
  return `${JOURS[d.getDay()]} ${d.getDate()} ${MOIS_COURTS[d.getMonth()]}`;
}

export interface CaseRealise {
  /** Ligne du haut : chirurgien et salle. */
  readonly haut: string;
  /** Ligne du bas : IADE (avec horaire) ou MAR. */
  readonly bas: string;
  /** Nom barré dans le tableur (créneau non tenu), en partie barré, ou rien. */
  readonly barre: 'non-tenu' | 'en-partie' | null;
}

export interface LigneRealise {
  readonly iso: IsoDate;
  readonly libelle: string;
  /** Une case par colonne affichée (null : case vide). */
  readonly cases: readonly (CaseRealise | null)[];
  /** Absences IADE du jour (cadres IADE seulement) : [libellé, noms]. */
  readonly absences: readonly (readonly [string, string])[];
}

export interface SemaineRealise {
  readonly lundi: IsoDate;
  readonly titre: string;
  readonly premiere: boolean;
  readonly derniere: boolean;
  /** null : aucune donnée pour cette semaine. */
  readonly tableau: {
    readonly colonnes: readonly string[];
    readonly lignes: readonly LigneRealise[];
  } | null;
}

/** Semaine du lundi au vendredi, avec les colonnes utilisées par le tableau de son premier jour renseigné. */
export function semaineRealise(reel: DonneesReel, lundi: IsoDate, absences: boolean): SemaineRealise {
  const d0 = parseIsoDate(lundi);
  const jours = [0, 1, 2, 3, 4].map((i) => isoShift(lundi, i));
  const recs = jours.map((iso) => (iso < DEBUT_REEL_2027 ? reel.reelJours[iso] : undefined) ?? null);
  const base = {
    lundi,
    titre: `Semaine du ${d0.getDate()} ${MOIS[d0.getMonth()]} ${d0.getFullYear()}`,
    premiere: lundi <= REALISE_PREMIER,
    derniere: lundi >= REALISE_DERNIER,
  };
  const premier = recs.find((r) => r);
  if (!premier) return { ...base, tableau: null };
  const p = premier.p;
  const entetes = (p !== undefined && reel.colonnes?.[String(p)]) || [];
  const utilisees = new Set<number>();
  for (const r of recs) if (r && r.p === p) for (const c of r.r ?? []) utilisees.add(c[0]);
  const idx = [...utilisees].sort((a, b) => a - b);
  return {
    ...base,
    tableau: {
      colonnes: idx.map((j) => entetes[j] || '·'),
      lignes: jours.map((iso, k) => {
        const r = recs[k];
        const par = new Map((r?.r ?? []).map((c) => [c[0], c]));
        const x = r?.x ?? {};
        return {
          iso,
          libelle: jourRealise(iso),
          cases: idx.map((j) => {
            const c = par.get(j);
            if (!c) return null;
            return {
              haut: c[1],
              bas: c[3],
              barre: c[2] === 2 ? 'non-tenu' : c[2] === 1 ? 'en-partie' : null,
            };
          }),
          absences: absences
            ? ABSENCES_REALISE.filter(([k]) => x[k]?.length).map(([k, l]) => [l, x[k]!.join(', ')] as const)
            : [],
        };
      }),
    },
  };
}

export interface LigneBilanChirurgien {
  readonly nom: string;
  readonly prevus: number;
  readonly nonTenus: number;
  readonly barres: number;
  /** « 12 % » */
  readonly pourcentage: string;
  /** Équivalent en semaines sur 52 : « 6,2 » */
  readonly semaines: string;
}

/** Nom du tableur (majuscules) mis en forme : « TOURNE / BASSIL » → « Tourné / Bassil ». */
export function nomChirurgienTableur(n: string): string {
  return n
    .split('/')
    .map((p) =>
      p
        .trim()
        .toLowerCase()
        .replace(/(^|[ -])([a-zé])/g, (_m, a: string, b: string) => a + b.toUpperCase()),
    )
    .join(' / ')
    .replace('Tourne', 'Tourné');
}

const ligneBilan = (nom: string, prevus: number, nonTenus: number, barres: number): LigneBilanChirurgien => ({
  nom,
  prevus,
  nonTenus,
  barres,
  pourcentage: `${((100 * nonTenus) / prevus).toFixed(0)} %`,
  semaines: ((52 * nonTenus) / prevus).toFixed(1).replace('.', ','),
});

/** Bilan des créneaux non tenus, avec une ligne « Ensemble » s'il y a des jours prévus. */
export function bilanChirurgiensRealise(reel: DonneesReel): LigneBilanChirurgien[] {
  const L = reel.bilanChirurgiens ?? [];
  const lignes = L.map(([n, e, a, s]) => ligneBilan(nomChirurgienTableur(n), e, a, s));
  const te = L.reduce((t, r) => t + r[1], 0);
  if (te) {
    const ta = L.reduce((t, r) => t + r[2], 0);
    const ts = L.reduce((t, r) => t + r[3], 0);
    lignes.push(ligneBilan('Ensemble', te, ta, ts));
  }
  return lignes;
}

export const NOTE_BILAN_CHIRURGIENS =
  "« Jours prévus » : jours où le chirurgien figure habituellement au tableur (même jour, même parité de semaine), hors jours fériés. « Barrés » : nom barré dans le tableur (certain). Le reste est déduit d'un nom absent de sa case habituelle (estimation). Octobre à décembre sont des prévisions à la date de l'export.";

export const NOTE_REALISE =
  'Données reprises du tableur « PLANNING 2026 » (export du 02/10/2026 ; septembre à décembre mis à jour le 21/10/2026), en lecture seule. Ligne du haut : chirurgien et salles ; ligne du bas : IADE (avec horaire) ou MAR. Un nom barré indique un créneau non tenu. Les colonnes sont celles du tableur.';
