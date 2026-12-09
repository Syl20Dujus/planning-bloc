/**
 * Vacations MAR 2027 : classeur Google « Planning MAR 2027 » (export .xlsx, onglets « Janvier 2027 »…) → data/mar2027.json.
 * Port de tests/outil-tableur/convertirMar2027.py (même sortie).
 * Colonnes reprises : astreinte → astreinteOp, astreinte II → astreinte2, coro-cs → coroCs, cs-coro → csCoro,
 * endo-cs → csApresMidi, cs-J → csJournee, colonnes OFF → off. Les salles restent dans le planning 2027 (IADE).
 */
import { MAR_NAMES_BASE } from '@planning/domain';
import type { Classeur, Valeur } from './classeur.js';
import { getCloseMatches } from './difflib.js';
import { isoUtc, pyStr, truthy } from './texte.js';

export const COLS: Readonly<Record<string, keyof Omit<JourMar, 'off'>>> = {
  astreinte: 'astreinteOp',
  'astreinte ii': 'astreinte2',
  'coro-cs': 'coroCs',
  'cs-coro': 'csCoro',
  'endo-cs': 'csApresMidi',
  'cs-j': 'csJournee',
};

const MOIS: Readonly<Record<string, number>> = {
  janvier: 1,
  fevrier: 2,
  février: 2,
  mars: 3,
  avril: 4,
  mai: 5,
  juin: 6,
  juillet: 7,
  aout: 8,
  août: 8,
  septembre: 9,
  octobre: 10,
  novembre: 11,
  decembre: 12,
  décembre: 12,
};

export interface JourMar {
  astreinteOp: string;
  astreinte2: string;
  coroCs: string;
  csCoro: string;
  csApresMidi: string;
  csJournee: string;
  off: string[];
}

export interface Mar2027 {
  src: string;
  d: Record<string, JourMar>;
}

const LOW: ReadonlyMap<string, string> = new Map(MAR_NAMES_BASE.map((m) => [m.toLowerCase(), m]));

/**
 * Nom de MAR d'une cellule : texte entre parenthèses retiré, « IADE » et les cellules à plusieurs noms ignorées,
 * faute de frappe rapprochée d'un nom connu (similarité ≥ 0,75), sinon le texte tel quel.
 */
export function nom(v: Valeur): string {
  if (typeof v !== 'string') return '';
  const t = v.replace(/\(.*?\)?$/, '').trim();
  if (!t || t.includes('/') || t.toUpperCase() === 'IADE') return '';
  const exact = LOW.get(t.toLowerCase());
  if (exact) return exact;
  const [proche] = getCloseMatches(t.toLowerCase(), [...LOW.keys()], 1, 0.75);
  return proche ? (LOW.get(proche) as string) : t;
}

const p2 = (n: number) => String(n).padStart(2, '0');

export function convertirMar2027(
  wb: Classeur,
  src = 'Planning MAR 2027',
): { sortie: Mar2027; inconnus: string[] } {
  const out: Record<string, JourMar> = {};
  const inconnus = new Set<string>();
  for (const ws of wb.feuilles()) {
    const mots = ws.nom.trim().split(/\s+/);
    const mois = MOIS[(mots[0] ?? '').toLowerCase()];
    const an = Number(mots[mots.length - 1]);
    if (!Number.isInteger(an)) throw new Error(`Onglet inattendu : « ${ws.nom} »`);
    const hdr = Array.from({ length: ws.nbColonnes }, (_, i) => {
      const v = ws.cell(2, i + 1);
      return truthy(v) ? pyStr(v).trim().toLowerCase() : '';
    });
    for (let r = 3; r <= ws.nbLignes; r++) {
      const a = ws.cell(r, 1);
      if (!truthy(a)) continue;
      const m = /^\s*(\d+)(?:\/(\d+))?/.exec(pyStr(a));
      if (!m) continue;
      const j = Number(m[1]);
      const mm = m[2] ? Number(m[2]) : mois;
      const iso = `${an}-${p2(mm ?? 0)}-${p2(j)}`;
      if (mm === undefined || isoUtc(new Date(Date.UTC(an, mm - 1, j))) !== iso) {
        throw new Error(`Date invalide « ${pyStr(a)} » dans l'onglet « ${ws.nom} »`);
      }
      const e: JourMar = {
        astreinteOp: '',
        astreinte2: '',
        coroCs: '',
        csCoro: '',
        csApresMidi: '',
        csJournee: '',
        off: [],
      };
      hdr.forEach((h, i) => {
        if (i === 0) return;
        const n = nom(ws.cell(r, i + 1));
        if (!n) return;
        if (!MAR_NAMES_BASE.includes(n)) inconnus.add(n);
        const col = COLS[h];
        if (col) e[col] = n;
        else if (h === 'off' && !e.off.includes(n)) e.off.push(n);
      });
      out[iso] = e;
    }
  }
  return { sortie: { src, d: out }, inconnus: [...inconnus].sort() };
}
