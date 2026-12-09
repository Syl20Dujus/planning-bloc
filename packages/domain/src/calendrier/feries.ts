/** Jours fériés de France métropolitaine. Porté de js/02-calendrier.js. */
import { type IsoDate, toIso } from './dates.js';

/** Dimanche de Pâques (algorithme de Meeus/Jones/Butcher). */
export function easterDate(annee: number): Date {
  const a = annee % 19;
  const b = Math.floor(annee / 100);
  const c = annee % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(annee, month - 1, day);
}

const cache = new Map<number, Readonly<Record<IsoDate, string>>>();

/** Table date ISO → nom du férié, pour une année. Résultat mis en cache et figé. */
export function feriesOfYear(annee: number): Readonly<Record<IsoDate, string>> {
  const cached = cache.get(annee);
  if (cached) return cached;
  const iso = (m: number, d: number) =>
    `${annee}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const paques = easterDate(annee);
  const plus = (n: number) => {
    const d = new Date(paques);
    d.setDate(paques.getDate() + n);
    return toIso(d);
  };
  const map: Record<IsoDate, string> = {
    [iso(1, 1)]: "Jour de l'An",
    [iso(5, 1)]: 'Fête du Travail',
    [iso(5, 8)]: 'Victoire 1945',
    [iso(7, 14)]: 'Fête nationale',
    [iso(8, 15)]: 'Assomption',
    [iso(11, 1)]: 'Toussaint',
    [iso(11, 11)]: 'Armistice 1918',
    [iso(12, 25)]: 'Noël',
    [plus(1)]: 'Lundi de Pâques',
    [plus(39)]: 'Ascension',
    [plus(50)]: 'Lundi de Pentecôte',
  };
  const frozen = Object.freeze(map);
  cache.set(annee, frozen);
  return frozen;
}

/** Nom du férié à cette date, ou `null`. */
export function ferieName(iso: IsoDate): string | null {
  return feriesOfYear(Number(iso.slice(0, 4)))[iso] ?? null;
}
