/**
 * Équivalents exacts des opérations Python utilisées par les anciens scripts (str(), upper(), capitalize()…),
 * pour que le port produise les mêmes chaînes.
 */
import type { Valeur } from './classeur.js';

const p2 = (n: number) => String(n).padStart(2, '0');

/** `str(v)` de Python pour une valeur de cellule lue par openpyxl. */
export function pyStr(v: Valeur): string {
  if (v === null) return 'None';
  if (typeof v === 'boolean') return v ? 'True' : 'False';
  if (v instanceof Date) {
    return `${v.getUTCFullYear()}-${p2(v.getUTCMonth() + 1)}-${p2(v.getUTCDate())} ${p2(v.getUTCHours())}:${p2(v.getUTCMinutes())}:${p2(v.getUTCSeconds())}`;
  }
  return String(v);
}

/** Valeur « vraie » au sens de Python (`if v:`). */
export function truthy(v: Valeur): boolean {
  return !(v === null || v === '' || v === 0 || v === false);
}

/** Majuscules sans accents ; tout caractère non ASCII est supprimé (`encode('ascii', 'ignore')`). */
export function plain(t: Valeur): string {
  return pyStr(t)
    .normalize('NFD')
    .replace(/[^\p{ASCII}]/gu, '')
    .toUpperCase();
}

/** Espaces normalisés : `re.sub(r'\s+', ' ', str(t or '')).strip()`. */
export function sp(t: Valeur): string {
  return pyStr(truthy(t) ? t : '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function capitalize(w: string): string {
  return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
}

/** `str.isupper()` : au moins une lettre à casse, aucune minuscule. */
export function isUpper(w: string): boolean {
  return w === w.toUpperCase() && w !== w.toLowerCase();
}

/** `re.escape` de Python ≥ 3.7. */
export function pyEscape(s: string): string {
  return s.replace(/[()[\]{}?*+\-|^$\\.&~# \t\n\r\v\f]/g, '\\$&');
}

/** `'%g' % x` (6 chiffres significatifs, zéros finaux retirés). */
export function pyG(x: number): string {
  return String(Number(x.toPrecision(6)));
}

/** Date (lue en UTC, comme les dates « naïves » d'openpyxl) → `AAAA-MM-JJ`. */
export function isoUtc(d: Date): string {
  return `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`;
}
