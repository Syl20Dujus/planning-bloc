/**
 * Planning réel (tableurs 2026 et 2027) et fiche horaire : lecture des cases, formats, saisie des corrections.
 * Porté de js/05-reel2026.js (les parties qui dépendent de l'état sont dans moteur.ts).
 */
import { parseIsoDate, toIso, type IsoDate } from '../calendrier/dates.js';
import type {
  AutrePersonne,
  CaseReel,
  Cellule,
  CorrectionFiche,
  JourTableur,
  PlanningReel,
} from './types.js';

/** Jusqu'au 2 janvier 2028, les plannings affichent les noms des tableurs, salle par salle, en lecture seule. */
export const R26R_END = '2028-01-03';
/** Première date lue dans le fichier 2027. */
export const R27_START = '2027-01-04';
export const R27_SRC = 'Planning_2027_Equipe11_v68 (09/12/2026)';
export const R26_FIRST = '2026-01-05';
export const R26_LAST = '2026-12-28';

export const R26_ABS: readonly (readonly [string, string])[] = [
  ['OFF', 'Repos'],
  ['REC', 'Récup.'],
  ['CA', 'Congé'],
  ['AM', 'Arrêt'],
  ['SS', 'Sans solde'],
];

export const REEL_ABS: Readonly<Record<string, readonly [string, string]>> = {
  CA: ['CA', 'Congé annuel'],
  REC: ['RH', 'Récupération heures supplémentaires'],
  RECF: ['RF', 'Récupération jour férié'],
  AM: ['AM', 'Arrêt maladie'],
  EF: ['EF', 'Congé événement familial'],
  SS: ['SS', 'Sans solde'],
  FO: ['FO', 'Formation'],
};

/** Absences assimilées à du temps de travail. */
export const REEL_ASSIM: readonly string[] = ['CA', 'REC', 'RECF', 'EF'];

export function reelOn(iso: IsoDate | null | undefined): boolean {
  return !!iso && iso < R26R_END;
}

/** Cases du planning réel du jour, ou null (hors période ou jour absent du tableur). */
export function reelDay(
  reel: PlanningReel,
  iso: IsoDate | null | undefined,
): Readonly<Record<string, CaseReel | 0>> | null {
  return (iso && iso < R26R_END && reel.d[iso]) || null;
}

/** Case d'une salle pour une demi-journée (l'après-midi peut différer du matin en 2027). */
export function reelDemi(
  reel: PlanningReel,
  iso: IsoDate,
  day: Readonly<Record<string, CaseReel | 0>>,
  rid: string,
  demi: string,
): CaseReel | 0 | undefined {
  const pm = demi === 'apresmidi' ? reel.pm[iso] : undefined;
  return pm && rid in pm ? pm[rid] : day[rid];
}

const TYPES: readonly Cellule['staffType'][] = [null, 'iade', 'mar'];

export function reelCell(reel: PlanningReel, v: CaseReel | 0 | null | undefined): Cellule {
  if (!v) return { chir: '', staff: '', reel: true };
  const S = reel.s;
  const also: AutrePersonne[] = (v[4] || []).map((e) => ({
    name: S[e[0]]!,
    hor: S[e[1]],
    abs: S[e[1]] === 'AM',
  }));
  return {
    chir: S[v[0]]!,
    staff: S[v[1]]!,
    hor: S[v[2]] || undefined,
    staffType: TYPES[v[3]],
    also: also.length ? also : null,
    reel: true,
  };
}

/**
 * Ajoute le fichier 2027 aux données 2026 : chaînes reprises dans `s`, cases recodées. Renvoie de nouveaux objets.
 */
export function reelFusion2027(
  reel: PlanningReel,
  jours: Readonly<Record<IsoDate, JourTableur>>,
  j: { R27: PlanningReel; REEL27: { days: Readonly<Record<IsoDate, JourTableur>> } },
): { reel: PlanningReel; jours: Record<IsoDate, JourTableur> } {
  const S = reel.s.slice();
  const idx = new Map(S.map((t, i) => [t, i]));
  const id = (i: number): number => {
    const t = j.R27.s[i]!;
    if (!idx.has(t)) {
      idx.set(t, S.length);
      S.push(t);
    }
    return idx.get(t)!;
  };
  const rec = (v: CaseReel | 0): CaseReel | 0 =>
    v
      ? v[4]
        ? [id(v[0]), id(v[1]), id(v[2]), v[3], v[4].map((e) => [id(e[0]), id(e[1])] as const)]
        : [id(v[0]), id(v[1]), id(v[2]), v[3]]
      : 0;
  const map = (o: PlanningReel['d']) => {
    const out: Record<IsoDate, Record<string, CaseReel | 0>> = {};
    Object.entries(o).forEach(([iso, rooms]) => {
      out[iso] = {};
      Object.entries(rooms).forEach(([rid, v]) => {
        out[iso]![rid] = rec(v);
      });
    });
    return out;
  };
  return {
    reel: { s: S, d: { ...reel.d, ...map(j.R27.d) }, pm: { ...reel.pm, ...map(j.R27.pm || {}) } },
    jours: { ...jours, ...j.REEL27.days },
  };
}

/** Horaire déduit d'une case de la fiche (arrivée `a`, départ `d`, en minutes). */
export function reelCode(c: { a?: number | undefined; d?: number | undefined }): string | null {
  if (c.a === 705) return '11H45';
  return ({ 1185: '20H', 1080: '18H', 960: '16H', 840: '14H' } as Record<number, string>)[c.d ?? -1] || null;
}

/** 465 → « 7h45 ». */
export function reelHm(min: number): string {
  return Math.floor(min / 60) + 'h' + String(min % 60).padStart(2, '0');
}

// ===================== FICHE HORAIRE =====================

export const FICHE_ORDER: readonly string[] = [
  'Philippe',
  'Sylvain',
  'Nadia',
  'Carol',
  'Alex',
  'Nathalie',
  'Jean Yves',
  'Christine',
  'Raphaël',
  'Cindy',
  'Sébastien',
  'Thibault',
];

/** Présente au tableur 2026 (20 h 30 par semaine), absente de l'équipe IADE. */
export const FICHE_HORS: Readonly<Record<string, { contrat: number }>> = { Nathalie: { contrat: 20.5 } };

export const FICHE_ALIAS: Readonly<Record<string, string>> = { CYNDIE: 'Cindy', RAPHAEL: 'Raphaël' };

export const FICHE_MOIS: readonly string[] = [
  'janv',
  'févr',
  'mars',
  'avr',
  'mai',
  'juin',
  'juil',
  'août',
  'sept',
  'oct',
  'nov',
  'déc',
];

export const FICHE_JOURS: readonly string[] = [
  'Dimanche',
  'Lundi',
  'Mardi',
  'Mercredi',
  'Jeudi',
  'Vendredi',
  'Samedi',
];

export const FICHE_KINDS: Readonly<Record<string, { bg: string; fg: string; label: string }>> = {
  REPOS: { bg: '#FFD633', fg: '#3A3000', label: 'REPOS' },
  CA: { bg: '#1E7FD6', fg: '#FFFFFF', label: 'CA' },
  REC: { bg: '#F5A73B', fg: '#3D2400', label: 'REC.' },
  RECF: { bg: '#7CCB5A', fg: '#12340A', label: 'REC.' },
  AM: { bg: '#B9A8DC', fg: '#2A1B52', label: 'A.MAL.' },
  EF: { bg: '#8FD3D0', fg: '#083B39', label: 'ÉV. FAM.' },
  SS: { bg: '#C9CFCD', fg: '#2B3533', label: 'SANS SOLDE' },
  FERIE: { bg: '#E23A3A', fg: '#FFFFFF', label: 'FÉRIÉ' },
  FO: { bg: '#CFE8E4', fg: '#0A4B45', label: 'FORMATION' },
};

/** Contrat antérieur : [date de fin exclue, heures par semaine]. Christine : 35 h jusqu'en juin 2026, puis 18 h. */
export const FICHE_CONTRAT_AVANT: Readonly<Record<string, readonly (readonly [IsoDate, number])[]>> = {
  Christine: [['2026-07-01', 35]],
};

export function ficheContrat(name: string, iso: IsoDate, base: number): number {
  const h = (FICHE_CONTRAT_AVANT[name] || []).find((x) => iso < x[0]);
  return h ? h[1] : base;
}

/** Arrivées : en disponibilité sans solde en 2026, reprise le 4 janvier 2027. */
export const FICHE_DEBUT: Readonly<Record<string, IsoDate>> = {
  Natacha: '2027-01-04',
  'Nouvelle IADE': '2027-01-04',
};

/** Dernier jour : Nathalie (retraite), Carol (fin de contrat ; roulement repris par « Nouvelle IADE »). */
export const FICHE_FIN: Readonly<Record<string, IsoDate>> = { Nathalie: '2026-10-19', Carol: '2026-12-04' };

/** Majuscules sans accents. */
export function ficheNorm(s: unknown): string {
  return String(s == null ? '' : s)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase();
}

export interface HeureTableur {
  readonly hh: number;
  readonly mm: number | null;
  readonly sup: boolean;
  readonly mtt?: boolean;
}

/** Arrivée et départ (minutes depuis minuit) d'après l'heure de fin notée au tableur. */
export function ficheTimes(wk: { hh: number; mm: number | null | undefined }): { a: number; d: number } {
  if (wk.hh === 11 && wk.mm === 45) return { a: 705, d: 1080 };
  if (wk.hh === 20 && wk.mm == null) return { a: 465, d: 1185 };
  const d = wk.hh * 60 + (wk.mm || 0);
  return d > 465 ? { a: 465, d } : { a: 465, d: 465 };
}

/** Semaines (lundi → dimanche) commençant dans le mois (`m` de 0 à 11). */
export function ficheWeeks(y: number, m: number): IsoDate[][] {
  const weeks: IsoDate[][] = [];
  const d = new Date(y, m, 1);
  while (d.getDay() !== 1) d.setDate(d.getDate() + 1);
  for (; d.getMonth() === m; d.setDate(d.getDate() + 7)) {
    const days: IsoDate[] = [];
    for (let i = 0; i < 7; i++) {
      const x = new Date(d);
      x.setDate(d.getDate() + i);
      days.push(toIso(x));
    }
    weeks.push(days);
  }
  return weeks;
}

/** Minutes → « 7:45 ». */
export function ficheHM(min: number): string {
  return Math.floor(min / 60) + ':' + String(Math.round(min % 60)).padStart(2, '0');
}

/** Heures → « 7:45 » (valeur absolue). */
export function ficheDur(h: number): string {
  const t = Math.round(Math.abs(h) * 60);
  return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
}

/** Heures → « 7H45 », « 7H ». */
export function ficheH(h: number): string {
  const t = Math.round(Math.abs(h) * 60);
  const mm = t % 60;
  return Math.floor(t / 60) + 'H' + (mm ? String(mm).padStart(2, '0') : '');
}

/** Heures → « 7H00 ». */
export function ficheEcart(h: number): string {
  const t = Math.round(Math.abs(h) * 60);
  return Math.floor(t / 60) + 'H' + String(t % 60).padStart(2, '0');
}

/** « Lundi 05-janv ». */
export function ficheDateLabel(iso: IsoDate): string {
  const d = parseIsoDate(iso);
  return (
    FICHE_JOURS[d.getDay()] + ' ' + String(d.getDate()).padStart(2, '0') + '-' + FICHE_MOIS[d.getMonth()]
  );
}

/** Case de la fiche horaire d'une personne un jour donné. */
export interface CaseFiche {
  /** W : travaillé ; REPOS, CA, REC, RECF, AM, EF, SS, FO, FERIE ; '' : rien. */
  readonly t: string;
  readonly a?: number;
  readonly d?: number;
  readonly h?: number;
  readonly sup?: boolean;
  readonly mtt?: boolean | undefined;
  readonly dbl?: string;
  readonly est?: boolean;
  readonly lab?: string | undefined;
  readonly edit?: boolean;
}

/** Libellé d'une case d'absence (« CA 2025/2026 », « REC. 3H30 », « A.MAL. »…). */
export function ficheLabel(c: Pick<CaseFiche, 't' | 'h' | 'est' | 'lab'>, iso: IsoDate): string {
  const k = FICHE_KINDS[c.t];
  if (!k) return '';
  if (c.t === 'CA') {
    const y = Number(iso.slice(0, 4));
    const mo = Number(iso.slice(5, 7));
    return 'CA ' + (mo >= 6 ? y + '/' + (y + 1) : y - 1 + '/' + y);
  }
  if (c.t === 'REC' && !c.est && c.h) return 'REC. ' + ficheH(c.h);
  if (c.t === 'RECF') return 'REC. ' + (c.lab || 'FÉRIÉ');
  return k.label;
}

/**
 * Saisie d'une correction : « 7h45-18h », « CA », « REC 3h30 », « - »…
 * null : retirer la correction ; undefined : saisie non comprise.
 */
export function ficheParseInput(v: unknown): CorrectionFiche | null | undefined {
  const s = String(v).trim();
  if (!s) return null;
  let m = /^(\d{1,2})\s*[:hH]\s*(\d{2})?\s*(?:-|–|à|\s)\s*(\d{1,2})\s*[:hH]\s*(\d{2})?$/.exec(s);
  if (m) {
    const m2 = Number(m[2]) || 0;
    const m4 = Number(m[4]) || 0;
    const a = Number(m[1]) * 60 + m2;
    const d = Number(m[3]) * 60 + m4;
    return d > a && d <= 1440 && m2 < 60 && m4 < 60 ? { t: 'W', a, d } : undefined;
  }
  const u = ficheNorm(s).replace(/\./g, '').trim();
  if (u === '-' || u === 'VIDE') return { t: 'X' };
  if (u === 'R') return { t: 'REPOS' };
  m = /^(REPOS|CA|REC|RECF|AM|AMAL|A MAL|FERIE|SS|EF|FO)\s*(?:(\d{1,2})\s*H\s*(\d{2})?)?$/.exec(u);
  if (!m) return undefined;
  const t = ({ AMAL: 'AM', 'A MAL': 'AM' } as Record<string, string>)[m[1]!] || m[1]!;
  return m[2] ? { t, h: Number(m[2]) + (Number(m[3]) || 0) / 60 } : { t };
}
