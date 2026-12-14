/**
 * Planning du mois : une ligne par personne, une colonne par jour — horaire (IADE) ou vacation (MAR), absences,
 * fériés — et les totaux. Porté de js/10-planning-mois.js (`pmData` et ses cellules) ; l'affichage est dans
 * apps/web, les exports PDF / tableur viendront avec js/11 (étape 6).
 */
import { dayKeyFromDate, monthBounds, toIso, type IsoDate } from '../calendrier/dates.js';
import { ferieName } from '../calendrier/feries.js';
import { IADE_TEAM, MAR_TEAM, ROUL_ADJ_START, type Iade } from '../referentiels/equipes.js';
import type { Jour } from '../referentiels/gabarit.js';
import { HORAIRES, durToHours, fmtHours } from '../referentiels/horaires.js';
import { MAR_STATUT_LABEL, MAR_VACATIONS, marStatut } from '../referentiels/mar.js';
import { r2, AUTO_IADE_START } from '../planning/algorithmes.js';
import type { EntreeIndexJour, Planning } from '../planning/moteur.js';
import { FICHE_HORS, REEL_ABS, ficheContrat, reelCode, reelHm, reelOn } from '../planning/reel.js';
import type { CleVacationMar } from '../planning/types.js';

export type EquipePm = 'iade' | 'mar';

export interface GenrePm {
  readonly bg: string;
  readonly fg: string;
  /** Exemple affiché dans la légende. */
  readonly ex: string;
  readonly label: string;
}

export const PM_KINDS = {
  '20H': { bg: '#9CD3CB', fg: '#06403A', ex: '20H', label: '7h45 à 19h45' },
  '18H': { bg: '#CFE8E4', fg: '#0A4B45', ex: '18H', label: '7h45 à 18h00' },
  '16H': { bg: '#D6E4F7', fg: '#1F4E8C', ex: '16H', label: "7h45 à 16h00 ; « 16H+ » : tenu jusqu'à 18 h (2 h sup.)" },
  '14H': { bg: '#FBEDC8', fg: '#7A5200', ex: '14H', label: '7h45 à 14h00' },
  '11H45': { bg: '#EADCF3', fg: '#5E2F78', ex: '11H45', label: '11h45 à 18h00' },
  hs: { bg: '#FFD9A8', fg: '#8A4B00', ex: 'HS', label: 'en salle hors roulement (heures sup.)' },
  repos: { bg: '#F0F1EC', fg: '#7C8782', ex: 'R', label: 'repos du roulement' },
  abs: { bg: '#FAD9C8', fg: '#9A3B1E', ex: 'CA', label: "absence validée — CA congé annuel, RF récup. de férié, RH récup. d'heures, RM heures en moins, AM arrêt, EF événement familial, FO formation, SS sans solde" },
  ferie: { bg: '#F7D4D4', fg: '#B3202A', ex: 'F', label: 'jour férié' },
  ast: { bg: '#F7D4D4', fg: '#B3202A', ex: 'AO', label: 'astreinte op (AO), astreinte 2 (A2)' },
  cs: { bg: '#D5EEE8', fg: '#1F6A5E', ex: 'CS', label: 'consultation — CS journée, CSa après-midi, Co/CS, CS/Co' },
  bloc: { bg: '#EADCF3', fg: '#5E2F78', ex: 'B', label: 'en salle (affectation nominative)' },
  off: { bg: '#F0F1EC', fg: '#7C8782', ex: 'OFF', label: 'jour off' },
  we: { bg: '#E6E9E6', fg: '#7C8782', ex: '', label: '' },
  none: { bg: '', fg: '', ex: '', label: '' },
} as const satisfies Record<string, GenrePm>; // prettier-ignore

export type GenreCasePm = keyof typeof PM_KINDS;

export const PM_TEAM_KINDS: Readonly<Record<EquipePm, readonly GenreCasePm[]>> = {
  iade: ['20H', '18H', '16H', '14H', '11H45', 'hs', 'repos', 'abs', 'ferie'],
  mar: ['ast', 'cs', 'bloc', 'off', 'abs', 'ferie'],
};

export const PM_ABS: Readonly<Record<string, string>> = {
  'Congé annuel': 'CA',
  'Récupération heures supplémentaires': 'RH',
  Récupération: 'RH',
  'Récupération jour férié': 'RF',
  'Récupération heures en moins (journée)': 'RM',
  'Arrêt maladie': 'AM',
  'Congé événement familial': 'EF',
  Formation: 'FO',
};

export const PM_VAC: Readonly<Record<CleVacationMar, string>> = {
  astreinteOp: 'AO',
  astreinte2: 'A2',
  coroCs: 'Co/CS',
  csCoro: 'CS/Co',
  csApresMidi: 'CSa',
  csJournee: 'CS',
};

/** Case du planning du mois. `h` : heures comptées ; `w` : jour travaillé (MAR, volant). */
export interface CasePm {
  readonly k: GenreCasePm;
  readonly t: string;
  readonly h?: number;
  readonly w?: 1;
  readonly rooms?: string[];
  readonly tip?: string;
}

export interface JourPm {
  readonly iso: IsoDate;
  readonly n: number;
  readonly key: Jour | null;
  /** Initiale du jour (D, L, M, M, J, V, S). */
  readonly dow: string;
  readonly we: boolean;
  readonly ferie: string | null;
  readonly monday: boolean;
}

export interface LignePm {
  readonly name: string;
  readonly sub: string;
  readonly cells: CasePm[];
  readonly tot: number[];
}

export interface PiedPm {
  readonly label: string;
  readonly alert?: true;
  readonly vals: (number | '')[];
}

export interface DonneesPm {
  readonly team: EquipePm;
  readonly real: boolean;
  readonly teamLabel: string;
  readonly ym: string;
  readonly title: string;
  readonly days: JourPm[];
  readonly rows: LignePm[];
  readonly foot: PiedPm[];
  readonly totHead: string[];
  readonly kinds: readonly GenreCasePm[];
}

/** « Salle 3 » → « S3 », « Coro 2 (…) » → « Co2 », « Coro ETO » → « ETO », « Endos 1 » → « En1 ». */
export function pmRoomAbbr(label: string): string {
  return String(label)
    .replace(/^Salle\s*/, 'S')
    .replace(/^Coro ETO$/, 'ETO')
    .replace(/^Coro\s*(\d).*$/, 'Co$1')
    .replace(/^Endos\s*/, 'En');
}

/** « 2027-01 » (`paieYm`, js/06). */
export function paieYm(y: number, m: number): string {
  return y + '-' + String(m + 1).padStart(2, '0');
}

/** « janvier 2027 » (`moisLabel`, js/02). */
export function moisLabel(ym: string): string {
  const [y, m] = ym.split('-').map(Number) as [number, number];
  return new Date(y, m - 1, 1).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
}

/** Texte d'un total : les heures IADE en « 109h15 », les autres totaux en nombre, « — » pour zéro. */
export function pmTotText(data: Pick<DonneesPm, 'team'>, v: number, i: number): string {
  return data.team === 'iade' && i === 1 ? (v ? fmtHours(v) : '—') : v ? String(v) : '—';
}

function pmRoomsOf(idx: EntreeIndexJour | undefined): string[] {
  return idx ? [...new Set(idx.rm.matin.concat(idx.rm.apresmidi))].map(pmRoomAbbr) : [];
}

export interface PersonnePm {
  readonly name: string;
  readonly contrat?: number;
  readonly flexRepos?: true;
  readonly hors?: true;
}

export interface OptionsPm {
  /** Ajoute la ligne « Postes sans IADE » (réservée aux éditeurs). */
  readonly editeur?: boolean;
}

/**
 * Case IADE d'un jour hors planning réel (à partir du 3 janvier 2028) : horaire du roulement ou de la répartition
 * automatique, absence, formation, heures en salle hors roulement, repos. Sert aussi à la fiche horaire (`ficheApresReel`).
 */
export function pmIadeCellPlanifie(
  P: Pick<Planning, 'getOnLeaveAtDate' | 'issueDayIndex' | 'flexCode' | 'iadeCode'>,
  p: PersonnePm,
  d: Pick<JourPm, 'iso' | 'key' | 'we' | 'ferie'>,
): CasePm {
  if (d.we) return { k: 'we', t: '' };
  if (d.ferie) return { k: 'ferie', t: 'F', tip: d.ferie };
  const abs = P.getOnLeaveAtDate(p.name, d.iso);
  if (abs && abs !== 'Formation') return { k: 'abs', t: PM_ABS[abs] || 'ABS', tip: abs };
  const idx = P.issueDayIndex(d.iso)[p.name];
  const rooms = pmRoomsOf(idx);
  const code = p.flexRepos
    ? d.iso >= ROUL_ADJ_START && idx
      ? P.flexCode(d.iso)
      : null
    : P.iadeCode(p.name, d.iso, d.key);
  const info = code ? HORAIRES.find((h) => h.code === code) : null;
  if (abs) return { k: 'abs', t: 'FO', h: info ? durToHours(info.dur) : 0, tip: 'Formation' };
  if (info) {
    const sup = code === '16H' && idx && idx.a;
    return {
      k: code as GenreCasePm,
      t: code + (sup ? '+' : ''),
      h: durToHours(info.dur),
      rooms,
      tip: info.desc + (sup ? " — tenu jusqu'à 18 h (2 h sup.)" : ''),
    };
  }
  if (idx)
    return {
      k: 'hs',
      t: 'HS',
      h: idx.m && idx.a ? 10.25 : 6.25,
      rooms,
      tip: 'En salle hors roulement (heures sup.)',
    };
  return p.flexRepos ? { k: 'none', t: '' } : { k: 'repos', t: 'R' };
}

/** Données du planning du mois `m` (0 = janvier) de l'année `y`, pour l'équipe IADE ou MAR. */
export function pmData(
  P: Planning,
  y: number,
  m: number,
  team: EquipePm,
  options: OptionsPm = {},
): DonneesPm {
  const etat = P.etat;
  const IADES: readonly Iade[] = etat.iadeTeam ?? IADE_TEAM;
  const MARS = etat.marTeam ?? MAR_TEAM;

  function cellIadeReel(p: PersonnePm, d: JourPm): CasePm {
    if (d.we) return { k: 'we', t: '' };
    const c = P.ficheDay(p.name, d.iso);
    if (c.t === 'FERIE' || (d.ferie && c.t !== 'W')) return { k: 'ferie', t: 'F', tip: d.ferie || c.lab! };
    if (c.t === 'W') {
      const code = reelCode(c);
      const h = r2(c.h!);
      const rooms = [...new Set((P.reelRooms(d.iso)[p.name] || []).map(pmRoomAbbr))];
      const k = c.sup
        ? 'hs'
        : ((code ||
            (c.a! >= 700
              ? '11H45'
              : h >= 11.5
                ? '20H'
                : h >= 9.5
                  ? '18H'
                  : h >= 7.5
                    ? '16H'
                    : '14H')) as GenreCasePm);
      return {
        k,
        t: (c.sup ? 'HS' : code || fmtHours(h)) + (c.dbl ? '?' : ''),
        h,
        rooms,
        tip:
          reelHm(c.a!) +
          ' → ' +
          reelHm(c.d!) +
          (c.sup ? ' — heures supplémentaires' : '') +
          (c.dbl ? ' — aussi noté en repos ou absent au tableur' : '') +
          (c.edit ? ' — corrigé dans la fiche horaire' : ' — planning réel'),
      };
    }
    if (c.t === 'REPOS') return { k: 'repos', t: 'R' };
    const abs = REEL_ABS[c.t];
    if (abs)
      return {
        k: 'abs',
        t: abs[0],
        tip: abs[1] + (c.edit ? ' — corrigé dans la fiche horaire' : ' — planning réel'),
        h: c.t === 'FO' ? c.h || 0 : 0,
      };
    return { k: 'none', t: '' };
  }

  function cellIade(p: PersonnePm, d: JourPm): CasePm {
    return reelOn(d.iso) ? cellIadeReel(p, d) : pmIadeCellPlanifie(P, p, d);
  }

  function cellMar(name: string, d: JourPm): CasePm {
    const ex = etat.marExtra[d.iso];
    const v = ex ? MAR_VACATIONS.find((x) => ex[x.key] === name) : null;
    if (v) return { k: v.group === 'Astreintes' ? 'ast' : 'cs', t: PM_VAC[v.key], w: 1, tip: v.label };
    const abs = P.getOnLeaveAtDate(name, d.iso);
    if ((ex && (ex.off || []).includes(name)) || abs === 'Jour off') return { k: 'off', t: 'OFF' };
    if (abs) return { k: 'abs', t: PM_ABS[abs] || 'ABS', tip: abs };
    if (d.we) return { k: 'we', t: '' };
    if (d.ferie) return { k: 'ferie', t: 'F', tip: d.ferie };
    if (reelOn(d.iso)) {
      const rr = P.reelRooms(d.iso)[name];
      return rr
        ? {
            k: 'bloc',
            t: 'B',
            w: 1,
            rooms: [...new Set(rr.map(pmRoomAbbr))],
            tip: 'En salle — planning réel',
          }
        : { k: 'none', t: '' };
    }
    const idx = P.issueDayIndex(d.iso)[name];
    if (idx) return { k: 'bloc', t: 'B', w: 1, rooms: pmRoomsOf(idx), tip: 'En salle' };
    return { k: 'none', t: '' };
  }

  const { s, e } = monthBounds(y, m);
  const days: JourPm[] = [];
  for (const d = new Date(s); d <= e; d.setDate(d.getDate() + 1)) {
    const iso = toIso(d);
    const key = dayKeyFromDate(d);
    days.push({
      iso,
      n: d.getDate(),
      key,
      dow: 'DLMMJVS'[d.getDay()]!,
      we: !key,
      ferie: ferieName(iso),
      monday: d.getDay() === 1,
    });
  }
  const rows: LignePm[] = [];
  const foot: PiedPm[] = [];
  const open = (d: JourPm) => !d.we && !d.ferie;
  if (team === 'iade') {
    const present = days.map(() => 0);
    // Planning réel : les personnes du tableur absentes de l'équipe ont leur ligne ; une ligne sans aucune mention est masquée.
    const anyReal = days.some((d) => reelOn(d.iso) && !d.we && !d.ferie);
    const allReal = reelOn(days[days.length - 1]!.iso);
    const people: PersonnePm[] = (IADES as readonly PersonnePm[]).concat(
      anyReal
        ? Object.keys(FICHE_HORS)
            .filter((n) => !IADES.some((q) => q.name === n))
            .map((n) => ({ name: n, contrat: FICHE_HORS[n]!.contrat, hors: true as const }))
        : [],
    );
    people.forEach((p) => {
      if (!p.hors && !anyReal && P.iadeHorsMois(p.name, y, m)) return; // pas encore arrivé ou déjà parti
      let j = 0;
      let h = 0;
      let ab = 0;
      const cells = days.map((d) => cellIade(p, d));
      if ((p.hors || allReal) && !cells.some((c) => !['we', 'none', 'ferie'].includes(c.k))) return;
      cells.forEach((c, i) => {
        if (c.h) {
          j++;
          h += c.h;
          present[i]!++;
        }
        if (c.k === 'abs') ab++;
      });
      rows.push({
        name: p.name,
        sub: fmtHours(anyReal ? ficheContrat(p.name, days[0]!.iso, p.contrat || 35) : p.contrat || 35),
        cells,
        tot: [j, r2(h), ab],
      });
    });
    const rpl = days.map((d): CasePm => {
      const idx = !d.we && !d.ferie ? P.issueDayIndex(d.iso)['IADE Remplaçant'] : null;
      return idx
        ? { k: 'bloc', t: 'RPL', rooms: pmRoomsOf(idx), w: 1, tip: 'Volant de remplacement' }
        : { k: d.we ? 'we' : 'none', t: '' };
    });
    if (rpl.some((c) => c.w))
      rows.push({
        name: 'IADE Remplaçant',
        sub: 'volant',
        cells: rpl,
        tot: [rpl.filter((c) => c.w).length, 0, 0],
      });
    foot.push({ label: 'IADE présents', vals: days.map((d, i) => (open(d) ? present[i]! : '')) });
    if (options.editeur && days.some((d) => d.iso >= AUTO_IADE_START))
      foot.push({
        label: 'Postes sans IADE',
        alert: true,
        vals: days.map((d) =>
          open(d) && d.iso >= AUTO_IADE_START ? P.autoIadeDay(d.iso).unfilled.length : '',
        ),
      });
  } else {
    MARS.filter((mm) => mm.name !== 'MAR Remplaçant').forEach((mm) => {
      let j = 0;
      let as = 0;
      let off = 0;
      const cells = days.map((d) => {
        const c = cellMar(mm.name, d);
        if (c.w) j++;
        if (c.k === 'ast') as++;
        if (c.k === 'off') off++;
        return c;
      });
      rows.push({
        name: mm.name,
        sub: MAR_STATUT_LABEL[marStatut(mm.name)].replace('MAR ', ''),
        cells,
        tot: [j, as, off],
      });
    });
  }
  const ym = paieYm(y, m);
  return {
    team,
    real: days.some((d) => reelOn(d.iso) && !d.we && !d.ferie),
    teamLabel: team === 'iade' ? 'IADE' : 'MAR',
    ym,
    title: moisLabel(ym),
    days,
    rows,
    foot,
    totHead: team === 'iade' ? ['Jours', 'Heures', 'Abs.'] : ['Jours', 'Astr.', 'OFF'],
    kinds: PM_TEAM_KINDS[team],
  };
}

/** Phrase de résumé sous le titre (`renderPlanningMois`). */
export function pmResume(data: DonneesPm): string {
  const nOpen = data.days.filter((d) => !d.we && !d.ferie).length;
  const nFer = data.days.filter((d) => d.ferie && !d.we).length;
  const an = data.ym.slice(0, 4);
  const suite = data.real
    ? data.team === 'iade'
      ? ' · planning réel ' + an + ' (tableur et corrections de la fiche horaire)'
      : ' · planning réel ' +
        an +
        ' : présences en salle du tableur' +
        (data.ym >= '2027' ? ' (MAR encore notés « MAR n »)' : '') +
        " ; vacations et jours off saisis dans l'application"
    : data.team === 'mar'
      ? ' · sans roulement MAR : seules les vacations, jours off et affectations nominatives apparaissent'
      : '';
  return `${data.rows.length} ${data.teamLabel} · ${nOpen} jours ouvrés${nFer ? ` · ${nFer} férié(s)` : ''}${suite}`;
}
