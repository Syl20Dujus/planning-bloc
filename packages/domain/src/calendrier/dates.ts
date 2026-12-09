/**
 * Dates, semaines ISO et parité.
 * Porté de l'ancienne appli : js/02-calendrier.js (comportement identique, couvert par tests).
 * Convention : une date « ISO » est une chaîne `AAAA-MM-JJ` en heure locale (pas de fuseau).
 */

export type IsoDate = string;
export type Parite = 'paire' | 'impaire';
export type JourOuvre = 'lundi' | 'mardi' | 'mercredi' | 'jeudi' | 'vendredi';

const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Convertit `AAAA-MM-JJ` en Date locale (minuit). Lève une erreur si le format est invalide. */
export function parseIsoDate(iso: IsoDate): Date {
  const m = ISO_RE.exec(iso);
  if (!m) throw new Error(`Date ISO invalide : « ${iso} »`);
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

/** Convertit une Date en `AAAA-MM-JJ` (heure locale). */
export function toIso(d: Date): IsoDate {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Numéro de semaine ISO 8601 (1 à 53). */
export function isoWeekNumber(d: Date): number {
  const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = (date.getUTCDay() + 6) % 7;
  date.setUTCDate(date.getUTCDate() - dayNum + 3);
  const firstThursday = new Date(Date.UTC(date.getUTCFullYear(), 0, 4));
  const diff = (date.getTime() - firstThursday.getTime()) / 86_400_000;
  return 1 + Math.round(diff / 7);
}

/** Parité de la semaine ISO : sert à choisir le gabarit de planning (semaine paire / impaire). */
export function parityFromDate(d: Date): Parite {
  return isoWeekNumber(d) % 2 === 0 ? 'paire' : 'impaire';
}

const JOURS: Record<number, JourOuvre> = { 1: 'lundi', 2: 'mardi', 3: 'mercredi', 4: 'jeudi', 5: 'vendredi' };

/** Jour ouvré de la date, ou `null` le week-end (non couvert par le roulement type). */
export function dayKeyFromDate(d: Date): JourOuvre | null {
  return JOURS[d.getDay()] ?? null;
}

/** Décale une date ISO de `n` jours (n négatif accepté). */
export function isoShift(iso: IsoDate, n: number): IsoDate {
  const d = parseIsoDate(iso);
  d.setDate(d.getDate() + n);
  return toIso(d);
}

/** Lundi de la semaine contenant la date. */
export function mondayIsoOf(iso: IsoDate): IsoDate {
  const d = parseIsoDate(iso);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return toIso(d);
}

/** Nombre de jours calendaires entre deux dates ISO, bornes incluses. */
export function calDays(debut: IsoDate, fin: IsoDate): number {
  return Math.round((parseIsoDate(fin).getTime() - parseIsoDate(debut).getTime()) / 86_400_000) + 1;
}

/** Premier et dernier jour d'un mois (`mois` de 0 à 11, comme Date). */
export function monthBounds(annee: number, mois: number): { s: Date; e: Date; si: IsoDate; ei: IsoDate } {
  const s = new Date(annee, mois, 1);
  const e = new Date(annee, mois + 1, 0);
  return { s, e, si: toIso(s), ei: toIso(e) };
}

/**
 * Clé de semaine `AAAA-S<n>`.
 * ⚠️ Reprend l'ancien comportement : l'année est l'année civile, pas l'année ISO
 * (ex. 2027-01-01 → « 2027-S53 »). À corriger lors d'une étape ultérieure si besoin.
 */
export function isoWeekKey(iso: IsoDate): string {
  const d = parseIsoDate(iso);
  return `${d.getFullYear()}-S${isoWeekNumber(d)}`;
}

/** `AAAA-MM-JJ` → `JJ/MM/AAAA` ; chaîne vide si absent. */
export function formatDateFr(iso: IsoDate | null | undefined): string {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}
