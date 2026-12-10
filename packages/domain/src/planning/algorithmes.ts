/** Briques de la répartition automatique des IADE : classes d'horaires, tirage stable, affectation de coût minimal. Porté de js/04. */
import { HORAIRES } from '../referentiels/horaires.js';

/** À partir de cette date, chaque repère « IADE n » du gabarit est attribué à une personne, semaine par semaine. */
export const AUTO_IADE_START = '2027-01-04';

/** Mi-temps thérapeutique : 3 jours par semaine en 6 h 15. */
export const AUTO_FLEX_MAX_DAYS = 3;

export type ClasseHoraire = 'L' | 'S16' | 'SH';

/** L : journée (18H, 20H) ; S16 : 16H ; SH : 6 h 15 (14H, 11H45). */
export function codeClass(code: string | null | undefined): ClasseHoraire | null {
  if (code === '18H' || code === '20H') return 'L';
  if (code === '16H') return 'S16';
  return code === '14H' || code === '11H45' ? 'SH' : null;
}

/** Demi-journées couvertes par un horaire (m : matin, a : après-midi). */
export function autoCodeCover(code: string | null | undefined): { m: 0 | 1; a: 0 | 1 } {
  if (code === '18H' || code === '20H') return { m: 1, a: 1 };
  if (code === '11H45') return { m: 0, a: 1 };
  return { m: 1, a: 0 };
}

/** « 7h45 » → 7.75 ; null si illisible. */
export function hhmmToNum(str: string | null | undefined): number | null {
  const m = /(\d+)h(\d+)/.exec(str || '');
  return m ? Number(m[1]) + Number(m[2]) / 60 : null;
}

/** Début et fin d'un horaire, en heures décimales. */
export function codeTimes(
  code: string | null | undefined,
): { start: number | null; end: number | null } | null {
  const info = HORAIRES.find((h) => h.code === code);
  if (!info) return null;
  const parts = info.desc.split('→');
  return { start: hhmmToNum(parts[0]), end: hhmmToNum(parts[1]) };
}

/** Tirage pseudo-aléatoire stable (0 à 1) : départage à situation égale, sans dépendre des semaines précédentes. */
export function autoNoise(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 13;
  h = Math.imul(h, 0x5bd1e995);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

/** Affectation de coût minimal (algorithme hongrois) : cost[n][m], n ≤ m ; renvoie la colonne choisie pour chaque ligne. */
export function hungarianAssign(cost: readonly (readonly number[])[]): number[] {
  const n = cost.length;
  const m = cost[0]!.length;
  const INF = 1e15;
  const u = new Array<number>(n + 1).fill(0);
  const v = new Array<number>(m + 1).fill(0);
  const p = new Array<number>(m + 1).fill(0);
  const way = new Array<number>(m + 1).fill(0);
  for (let i = 1; i <= n; i++) {
    p[0] = i;
    let j0 = 0;
    const minv = new Array<number>(m + 1).fill(INF);
    const used = new Array<boolean>(m + 1).fill(false);
    do {
      used[j0] = true;
      const i0 = p[j0]!;
      let delta = INF;
      let j1 = 0;
      for (let j = 1; j <= m; j++)
        if (!used[j]) {
          const cur = cost[i0 - 1]![j - 1]! - u[i0]! - v[j]!;
          if (cur < minv[j]!) {
            minv[j] = cur;
            way[j] = j0;
          }
          if (minv[j]! < delta) {
            delta = minv[j]!;
            j1 = j;
          }
        }
      for (let j = 0; j <= m; j++) {
        if (used[j]) {
          u[p[j]!]! += delta;
          v[j]! -= delta;
        } else minv[j]! -= delta;
      }
      j0 = j1;
    } while (p[j0] !== 0);
    do {
      const j1 = way[j0]!;
      p[j0] = p[j1]!;
      j0 = j1;
    } while (j0);
  }
  const a = new Array<number>(n).fill(-1);
  for (let j = 1; j <= m; j++) if (p[j]) a[p[j]! - 1] = j - 1;
  return a;
}

/** Toutes les façons distinctes d'ordonner une liste d'horaires (doublons ignorés). */
export function autoPerms<T>(list: readonly T[]): T[][] {
  const out: T[][] = [];
  const seen = new Set<string>();
  const go = (rest: readonly T[], acc: T[]): void => {
    if (!rest.length) {
      const k = acc.join('|');
      if (!seen.has(k)) {
        seen.add(k);
        out.push(acc);
      }
      return;
    }
    const used = new Set<T>();
    rest.forEach((c, i) => {
      if (used.has(c)) return;
      used.add(c);
      go(rest.slice(0, i).concat(rest.slice(i + 1)), acc.concat([c]));
    });
  };
  go(list, []);
  return out;
}

/** Arrondi au centième. */
export function r2(x: number): number {
  return Math.round(x * 100) / 100;
}
