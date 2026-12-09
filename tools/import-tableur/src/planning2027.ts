/**
 * Planning 2027 : classeur « Planning_2027_Equipe11_vNN.xlsx » (onglets « Janvier 2027 » … « Décembre 2027 ») → data/reel2027.json.
 * Port de tests/outil-tableur/convertir2027.py (même sortie, octet pour octet).
 *
 * Un jour dans le classeur : 4 lignes (chirurgiens matin, anesthésie matin, chirurgiens après-midi, anesthésie après-midi),
 * une colonne par salle dans l'ordre des salles de l'application (C à T), puis Renfort (U), Repos (W), Férié posé (X),
 * CP pris (Z), IADE HS / récup (AB, + en AC, − en AD), date du jour en AF. Absences longues : onglet « Congés », lignes 20 à 34.
 *
 * Sortie : { R27: { s, d (matin), pm (après-midi, seulement ce qui change) }, REEL27: { days: { iso: { p, r, x } } } }
 *  - s : table des chaînes ; une case de salle = [libellé, nom, horaire, type (1 IADE, 2 MAR), [[nom, horaire]…]?] en indices de s ;
 *  - r : une entrée par IADE et par jour, « NOM 18H » (heure de fin, 11H45 pour une arrivée à 11 h 45) ;
 *  - x : OFF (repos), CA, RF (récupération de férié), REC (« NOM 2H »), AM (arrêt).
 */
import { isoWeekNumber, ROOMS } from '@planning/domain';
import type { Classeur, Valeur } from './classeur.js';
import { capitalize, isoUtc, isUpper, plain, pyEscape, pyG, sp, truthy } from './texte.js';

/** En-têtes attendus des colonnes C à T (vérifiés sur chaque ligne PAIRE / IMPAIRE), dans l'ordre de ROOMS. */
export const HDR = [
  'SALLE 1', 'SALLE 2', 'SALLE 3', 'SALLE 4', 'SALLE 5', 'SALLE 10', 'SALLE 6', 'SALLE 7', 'SALLE 8', 'SALLE 9',
  'SALLE 11', 'SALLE 12', 'CORO 1', 'CORO 2', 'CORO 3 RYTHMO', 'CORO ETO', 'ENDOS 1', 'ENDOS 2',
]; // prettier-ignore

const MOIS = [
  'Janvier',
  'Février',
  'Mars',
  'Avril',
  'Mai',
  'Juin',
  'Juillet',
  'Août',
  'Septembre',
  'Octobre',
  'Novembre',
  'Décembre',
];

const IADE: Readonly<Record<string, string>> = {
  ALEX: 'Alex',
  RAPHAEL: 'Raphaël',
  NADIA: 'Nadia',
  CYNDIE: 'Cindy',
  CINDY: 'Cindy',
  'JEAN-YVES': 'Jean Yves',
  'JEAN YVES': 'Jean Yves',
  PHILIPPE: 'Philippe',
  SEBASTIEN: 'Sébastien',
  NATACHA: 'Natacha',
  SYLVAIN: 'Sylvain',
  THIBAULT: 'Thibault',
  CHRISTINE: 'Christine',
  'NOUVELLE IADE': 'Nouvelle IADE',
  MARION: 'Marion',
  CAROL: 'Carol',
  NATHALIE: 'Nathalie',
  LAURINE: 'Laurine',
};

const MAR: Readonly<Record<string, string>> = {
  RADUTOIU: 'Radutoiu',
  WOLTER: 'Wolter',
  CACHEUX: 'Cacheux',
  TARTAGLIA: 'Tartaglia',
  LANDI: 'Landi',
  DOBROWOLSKA: 'Dobrowolska',
  MAGHREBI: 'Maghrebi',
  BIANCA: 'Bianca',
  CHAARANI: 'Chaarani',
  CHESSA: 'Chessa',
  CUIGNET: 'Cuignet',
  CUINGNET: 'Cuignet',
  FRATANI: 'Fratani',
  GUINOT: 'Guinot',
  MARCHESAN: 'Marchesan',
  MERIEM: 'Meriem',
  MISSAOUI: 'Missaoui',
  MONTIS: 'Montis',
  MUANASAKA: 'Muanasaka',
  PEREZ: 'Perez',
  SOLTANI: 'Soltani',
  MATRIC: 'Matric',
  DANILA: 'Danila',
  'DR MAS': 'Mas',
};

const CHIR: Readonly<Record<string, string>> = {
  'MARTINEZ QUENTIN': 'Martinez Q',
  'MARTINEZ Q': 'Martinez Q',
  'MARTINEZ CLAUDINE': 'Martinez C',
  'MARTINEZ C': 'Martinez C',
  MUNETONE: 'Muneton',
  MUNETON: 'Muneton',
  TOURNE: 'Tourné',
  MITRA: 'Mitraclips',
  'TAVI CH': 'Tavi CH',
  ETO: 'ETO',
  FIV: 'FIV',
  CARDIO: 'Cardio',
  RYTHMO: 'Rythmo',
  TAVI: 'Tavi',
  GARDE: 'Garde',
};

const SURG: ReadonlySet<string> = new Set(
  'BASSIL TOURNE BAISSAS BERGES RIZK MUNETONE MUNETON NICOLAU PELISSIER LANFREY MAURICE LASSAVE BEAUFIGEAU PERET FLAGIELLO MONASSIER BARDOU DUGUE BENBRAHEM PERU BONNET DIAZ KOUAOUCI PONSODA BILLES BOUGNOL LAFONT MENARD PETIT MARTINEZ'.split(
    ' ',
  ),
);

/** Libellé de salle normalisé (« congé X » → salle fermée, chirurgiens reconnus remis en forme). */
export function label(raw: Valeur): string {
  let t = sp(raw);
  if (!t) return '';
  let m = /^cong[ée]\s+(.*)$/i.exec(t);
  if (m) return `Salle fermée — ${label(m[1] as string)} (absent)`;
  m = /^ferm[ée]e\s*(.*)$/i.exec(t);
  if (m) return `Salle fermée ${m[1] as string}`.trim();
  t = t.replace(/\bmartinez\s+(c|q)[a-zé]+/gi, (_, l: string) => `MARTINEZ ${l.toUpperCase()}`);
  const parts = t
    .split(/\s*[/:]\s*/)
    .map((p) => p.trim())
    .filter(Boolean);
  const out: string[] = [];
  for (const p of parts) {
    const u = plain(p);
    if (CHIR[u]) {
      out.push(CHIR[u]);
      continue;
    }
    const ws = p.split(' ');
    if (ws.length > 1 && ws.every((w) => SURG.has(plain(w))) && !CHIR[plain(p)]) {
      out.push(...ws.map((w) => CHIR[plain(w)] ?? capitalize(w)));
      continue;
    }
    const words = ws.map((w) => {
      const uw = plain(w);
      if (CHIR[uw]) return CHIR[uw];
      if (/^\d/.test(w) || uw === 'CH' || uw === 'FIV') return w;
      if (isUpper(w)) return capitalize(w);
      return w;
    });
    out.push(words.join(' '));
  }
  return out.join(' / ');
}

const NAMEPAT = new RegExp(
  '(' +
    [...Object.keys(IADE).map(pyEscape), ...Object.keys(MAR).map(pyEscape), 'MAR \\d+', 'MAR(?= \\(|$)']
      .sort((a, b) => b.length - a.length)
      .join('|') +
    ')',
);

export interface Personne {
  nom: string;
  /** Horaire tel qu'affiché (« 18H », « 14H + HS 19H », « renfort après-midi »…). */
  hor: string;
  /** 1 IADE, 2 MAR. */
  type: 1 | 2;
  /** Heure de fin en minutes, ou null. */
  fin: number | null;
  /** Arrivée à 11 h 45. */
  debut1145: boolean;
}

const pers = (
  nom: string,
  hor: string,
  type: 1 | 2,
  fin: number | null = null,
  debut1145 = false,
): Personne => ({
  nom,
  hor,
  type,
  fin,
  debut1145,
});

/** Personnel d'une cellule d'anesthésie (« NADIA 18H / WOLTER », « HS 7H45-14H »…). */
export function staff(raw: Valeur): Personne[] {
  const t = sp(raw);
  if (!t) return [];
  const u = plain(t.replaceAll('·', ' / '));
  const out: Personne[] = [];
  for (const brut of u.split(/\s*\/\s*/)) {
    const part = brut.trim();
    if (!part) continue;
    const m = NAMEPAT.exec(part);
    if (!m) {
      const hs = /^HS\s+(.*)$/.exec(part);
      if (hs) out.push(pers('—', 'HS ' + (hs[1] as string).replaceAll(' ', ''), 1));
      continue;
    }
    const k = m[1] as string;
    if (k === 'MAR' || k.startsWith('MAR ')) {
      out.push(pers(k, '', 2));
      continue;
    }
    if (MAR[k]) {
      out.push(pers(MAR[k], '', 2));
      continue;
    }
    const rest = part
      .slice(m.index + k.length)
      .trim()
      .replace(/\(.*?\)/g, '')
      .trim();
    const start = /^11H45/.test(rest);
    let ends = [...rest.matchAll(/(\d{1,2})H(\d{2})?(?!\d)/g)].map(
      (x) => Number(x[1]) * 60 + Number(x[2] ?? 0),
    );
    if (start) ends = ends.length > 1 ? ends.slice(1) : [18 * 60];
    const end = ends.length ? Math.max(...ends) : null;
    let hor = rest;
    const mm = /^(\d{1,2}H(?:\d{2})?)\s*\+\s*HS\s+\d{1,2}H(?:\d{2})?-(\d{1,2}H(?:\d{2})?)$/.exec(rest);
    if (mm) hor = `${mm[1] as string} + HS ${mm[2] as string}`;
    if (rest.includes('RENFORT')) hor = 'renfort' + (rest.includes('APRES') ? ' après-midi' : '');
    out.push(pers(IADE[k] as string, hor, 1, end, start));
  }
  return out;
}

/** 1065 → « 17H45 », 1080 → « 18H ». */
export function hhmm(m: number): string {
  return `${Math.floor(m / 60)}H${m % 60 ? String(m % 60).padStart(2, '0') : ''}`;
}

type Case = [number, number, number, number] | [number, number, number, number, [number, number][]];

export interface Reel2027 {
  R27: { s: string[]; d: Record<string, Record<string, Case>>; pm: Record<string, Record<string, Case | 0>> };
  REEL27: {
    days: Record<string, { p: number; r: [number, string, number, string][]; x?: Record<string, string[]> }>;
  };
}

export interface Bilan {
  onglets: number;
  jours: number;
  premier: string;
  dernier: string;
  demiJourneesPm: number;
  nonLues: number;
}

const estDate = (v: Valeur): v is Date => v instanceof Date;
const memeValeur = (a: Valeur, b: Valeur) =>
  estDate(a) && estDate(b) ? a.getTime() === b.getTime() : a === b;

export function convertirPlanning2027(wb: Classeur): { sortie: Reel2027; bilan: Bilan } {
  // Roulement de référence (horaire du jour pour « renfort (après-midi) » sans heure) : [nom|parité|jour] → minutes
  const wr = wb.feuille('Roulement Équipe 11');
  const roul = new Map<string, number>();
  for (let r = 5; r < 16; r++) {
    const n = wr.cell(r, 1);
    const nom = IADE[plain(n)];
    if (!truthy(n) || !nom) continue;
    for (let i = 0; i < 10; i++) {
      const mm = /^(\d{1,2})H$/.exec(plain(sp(wr.cell(r, 3 + i))));
      if (mm) roul.set(`${nom}|${Math.floor(i / 5)}|${i % 5}`, Number(mm[1]) * 60); // parité 0 = impaire, 1 = paire
    }
  }

  // Absences longues (onglet « Congés »)
  const wc = wb.feuille('Congés');
  const absl: [string, string, string, string][] = [];
  for (let r = 20; r < 35; r++) {
    const [n, ty, d0, d1brut] = [1, 2, 3, 4].map((c) => wc.cell(r, c)) as [Valeur, Valeur, Valeur, Valeur];
    if (!truthy(n) || !IADE[plain(n)] || !truthy(d0)) continue;
    const d1 = truthy(d1brut) ? d1brut : d0;
    const t = plain(ty);
    const cat = t.startsWith('ARRET')
      ? 'AM'
      : t.includes('FERIE')
        ? 'RF'
        : t === 'CP' || t === 'CA' || t.startsWith('C')
          ? 'CA'
          : null;
    if (!cat) continue;
    if (!estDate(d0) || !estDate(d1)) throw new Error(`Congés, ligne ${r} : date attendue`);
    // Nom normalisé par la table IADE, comme les autres colonnes : « Cyndie » → CINDY.
    // (Le script Python gardait le nom tel que saisi, CYNDIE : écart corrigé volontairement.)
    absl.push([plain(IADE[plain(n)] as string), cat, isoUtc(d0), isoUtc(d1)]);
  }

  const S: string[] = [''];
  const si = new Map<string, number>([['', 0]]);
  const sid = (s: string) => {
    let i = si.get(s);
    if (i === undefined) {
      i = S.length;
      si.set(s, i);
      S.push(s);
    }
    return i;
  };
  const enc = (lab: string, st: Personne[]): Case | null => {
    if (!lab && !st.length) return null;
    const p = st[0];
    const e: Case = [sid(lab), sid(p?.nom ?? ''), sid(p?.hor ?? ''), p?.type ?? 0];
    if (st.length > 1) return [...e, st.slice(1).map((a): [number, number] => [sid(a.nom), sid(a.hor)])];
    return e;
  };

  const D: Reel2027['R27']['d'] = {};
  const PM: Reel2027['R27']['pm'] = {};
  const DAYS: Reel2027['REEL27']['days'] = {};
  let onglets = 0;
  let nonLues = 0;
  MOIS.forEach((mn, mi) => {
    const ws = wb.feuille(`${mn} 2027`);
    onglets++;
    for (let r = 1; r <= ws.nbLignes; r++) {
      if (['PAIRE', 'IMPAIRE'].includes(sp(ws.cell(r, 2)))) {
        const hdr = HDR.map((_, i) => sp(ws.cell(r, 3 + i)).toUpperCase());
        if (hdr.join('|') !== HDR.join('|'))
          throw new Error(`En-têtes de salles inattendus : ${mn}, ligne ${r}`);
      }
      const day = ws.cell(r, 32);
      if (!estDate(day) || !/^\d/.test(sp(ws.cell(r, 2)))) continue;
      // depuis la v63 la date (AF) est répétée sur les 4 lignes du jour : seule la 1re ligne ouvre le jour
      if (r > 1 && memeValeur(ws.cell(r - 1, 32), day)) continue;
      if (sp(ws.cell(r + 1, 2)) !== 'Anesth.' || sp(ws.cell(r + 3, 2)) !== 'Anesth.') {
        throw new Error(`Jour mal formé : ${mn}, ligne ${r}`);
      }
      const iso = isoUtc(day);
      const local = new Date(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate());
      const par = isoWeekNumber(local) % 2 === 0 ? 1 : 0;
      const wd = (day.getUTCDay() + 6) % 7;
      const am: Record<string, Case | null> = {};
      const pm: Record<string, Case | null> = {};
      const who = new Map<string, [number | null, boolean]>();
      const seen = (lst: Personne[]) => {
        for (const { nom, hor, type, fin, debut1145 } of lst) {
          if (type !== 1 || nom === '—') continue;
          let end = fin;
          if (end === null && hor.includes('renfort')) end = roul.get(`${nom}|${par}|${wd}`) ?? null;
          let w = who.get(nom);
          if (!w) who.set(nom, (w = [null, false]));
          if (end !== null) w[0] = Math.max(w[0] ?? 0, end);
          w[1] = w[1] || debut1145;
        }
      };
      ROOMS.forEach(({ id }, i) => {
        for (const [base, tgt] of [
          [r, am],
          [r + 2, pm],
        ] as const) {
          const cellule = ws.cell(base + 1, 3 + i);
          const st = staff(cellule);
          seen(st);
          if (sp(cellule) && !st.length && !/^\(.*\)$/.test(sp(cellule))) nonLues++; // « (…) » seul = annotation
          tgt[id] = enc(label(ws.cell(base, 3 + i)), st);
        }
      });
      for (const rr of [r + 1, r + 3]) seen(staff(ws.cell(rr, 21)));

      D[iso] = Object.fromEntries(Object.entries(am).filter((e): e is [string, Case] => !!e[1]));
      const diff = Object.entries(pm).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(am[k] ?? null));
      if (diff.length) PM[iso] = Object.fromEntries(diff.map(([k, v]) => [k, v ?? 0]));

      const x: Record<string, string[]> = {};
      const addx = (cat: string, n: string) => {
        const lst = (x[cat] ??= []);
        if (!lst.includes(n)) lst.push(n);
      };
      for (const [col, cat] of [
        [23, 'OFF'],
        [24, 'RF'],
        [26, 'CA'],
      ] as const) {
        for (const n of plain(sp(ws.cell(r, col))).split(/\s*\/\s*/)) if (IADE[n]) addx(cat, plain(IADE[n]));
      }
      const n = plain(sp(ws.cell(r, 28)));
      const moins = ws.cell(r, 30);
      if (IADE[n] && typeof moins === 'number' && moins > 0) {
        addx('REC', `${plain(IADE[n])} ${pyG(moins).replace('.', 'H')}H`);
      }
      for (const [nom, cat, d0, d1] of absl) if (d0 <= iso && iso <= d1) addx(cat, nom);

      const rec: [number, string, number, string][] = [];
      [...who.entries()]
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .forEach(([nom, w], i) => {
          if (w[0] || w[1]) rec.push([i, '', 0, `${plain(nom)} ${w[1] ? '11H45' : hhmm(w[0] as number)}`]);
        });
      DAYS[iso] = { p: 12 + mi, r: rec };
      if (Object.keys(x).length) DAYS[iso].x = x;
    }
  });

  const jours = Object.keys(D).sort();
  return {
    sortie: { R27: { s: S, d: D, pm: PM }, REEL27: { days: DAYS } },
    bilan: {
      onglets,
      jours: jours.length,
      premier: jours[0] ?? '',
      dernier: jours[jours.length - 1] ?? '',
      demiJourneesPm: Object.values(PM).reduce((s, v) => s + Object.keys(v).length, 0),
      nonLues,
    },
  };
}
