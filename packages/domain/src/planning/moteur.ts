/**
 * Moteur du planning daté : lecture d'une salle à une date, répartition automatique des IADE, repères éditeur,
 * remplaçants, volant, planning réel et fiche horaire. Porté de js/03-salles.js, js/04-repartition.js et
 * js/05-reel2026.js.
 *
 * Ces fonctions s'appellent mutuellement (la lecture d'une salle dépend de la répartition de la semaine, qui
 * relit les salles sans répartition). Elles sont regroupées dans `creerPlanning(etat)` : l'état n'est jamais
 * modifié, et les caches internes (répartition par semaine, index par jour, index de la fiche) ne dépendent
 * que de cet état. Un nouvel état = un nouveau planning.
 */
import {
  calDays,
  dayKeyFromDate,
  formatDateFr,
  mondayIsoOf,
  monthBounds,
  parityFromDate,
  parseIsoDate,
  toIso,
  type IsoDate,
  type JourOuvre,
} from '../calendrier/dates.js';
import { ferieName } from '../calendrier/feries.js';
import { MAR_SKILLS_MATRIX, SECTOR_SKILLS, SKILLS_MATRIX } from '../referentiels/competences.js';
import { NON_ABSENCE_TYPES } from '../referentiels/demandes.js';
import {
  IADE_SEMAINE_IMPAIRE,
  IADE_SEMAINE_PAIRE,
  IADE_TEAM,
  MAR_TEAM,
  ROUL_ADJ_START,
  type Iade,
} from '../referentiels/equipes.js';
import { JOURS, JOUR_LABELS, PLANNING, type Demi, type Jour, type Slot } from '../referentiels/gabarit.js';
import { HORAIRES } from '../referentiels/horaires.js';
import { ROOMS, type Secteur } from '../referentiels/salles.js';
import { CHIRURGIENS, specialtyOfCell, type SpecialiteId } from '../referentiels/specialites.js';
import {
  applyChirVacances,
  chirNamesInText,
  getOnLeaveAtDate,
  marNoWork,
  requestFlags,
  skillFor as skillForMatrices,
  skillIndexForCell,
} from './absences.js';
import {
  AUTO_FLEX_MAX_DAYS,
  AUTO_IADE_START,
  autoCodeCover,
  autoNoise,
  autoPerms,
  codeClass,
  codeTimes,
  hungarianAssign,
  r2,
} from './algorithmes.js';
import {
  autoLabelKey,
  cellHasStaff,
  isGenericStaff,
  isIadeGeneric,
  isOpenSlot,
  isStaffMissing,
  staffTypeOfCell,
} from './cellules.js';
import {
  exchangeOn as exchangeOnListe,
  exchangeStaffMap,
  slotLabel,
  type EchangeDuJour,
} from './echanges.js';
import {
  FICHE_ALIAS,
  FICHE_DEBUT,
  FICHE_FIN,
  FICHE_HORS,
  FICHE_ORDER,
  R26R_END,
  REEL_ASSIM,
  ficheContrat,
  ficheNorm,
  ficheTimes,
  ficheWeeks,
  reelCell,
  reelDay as reelDayDe,
  reelDemi,
  reelOn,
  type CaseFiche,
  type HeureTableur,
} from './reel.js';
import type {
  Cellule,
  CellulesSecteur,
  DemandeAbsence,
  EtatPlanning,
  Modification,
  TypePersonnel,
} from './types.js';

export const SECTEURS: readonly Secteur[] = ['bloc', 'crori', 'endo'];
export const DEMIS: readonly Demi[] = ['matin', 'apresmidi'];

export interface OptionsPlanning {
  /** Horaires souples : les 14H / 11H45 / 16H / 18H d'une personne s'échangent entre ses jours (vrai par défaut). */
  readonly optimiser?: boolean;
  /** Journées partagées : relève à 11 h 45 par un 6 h 15 (vrai par défaut). */
  readonly partager?: boolean;
  /**
   * Fiche horaire à partir du 3 janvier 2028 : elle se déduit du planning du mois (`ficheApresReel`, branché par
   * `creerPlanningComplet`). Sans cette option, ces cases sont vides.
   */
  readonly ficheApresReel?: (name: string, iso: IsoDate) => CaseFiche;
}

/** Poste « IADE n » à pourvoir un jour donné (une ou plusieurs salles, matin et / ou après-midi). */
export interface PosteAuto {
  readonly label: string;
  readonly cells: { roomId: string; room: string; demi: Demi; chir: string }[];
  m: boolean;
  a: boolean;
  specs: SpecialiteId[];
  skills: number[];
  chirs: string[];
}

/** Résultat de la répartition automatique pour un jour. */
export interface JourAuto {
  /** Repère « IADE n » → personne. */
  map: Record<string, string>;
  /** Journée partagée : repère → IADE qui prend la relève à 11 h 45. */
  rel: Record<string, string>;
  /** Horaire à adapter. */
  warn: Record<string, string>;
  /** 16H tenu jusqu'à 18 h. */
  sup: Record<string, string>;
  /** Horaire retenu pour chaque personne présente. */
  codes: Record<string, string>;
  unfilled: string[];
  /** Heures des postes restés vides. */
  unfH?: number;
  repeats: { name: string; chirs: string[] }[];
}

export type SemaineAuto = Record<IsoDate, JourAuto>;

export interface EntreeIndexJour {
  m: boolean;
  a: boolean;
  chirs: Set<string>;
  rm: Record<Demi, string[]>;
}

export interface Repere {
  readonly kind: 'vide' | 'horaire' | 'conf';
  readonly text: string;
}

export interface StatutIade {
  readonly group: 'absent' | 'salle' | 'sup' | 'dispo';
  readonly code: string;
  readonly text: string;
}

interface IndexFiche {
  d: Record<
    IsoDate,
    { w: Record<string, HeureTableur>; x: Record<string, { t: string; h?: number; lab?: string }> }
  >;
  first: Record<string, IsoDate>;
}

const jourVide = (): JourAuto => ({
  map: {},
  rel: {},
  warn: {},
  sup: {},
  codes: {},
  unfilled: [],
  repeats: [],
});

const plusJours = (iso: IsoDate, n: number): Date => {
  const d = parseIsoDate(iso);
  d.setDate(d.getDate() + n);
  return d;
};

const estHoraire = (code: string | null | undefined): code is string =>
  !!code && HORAIRES.some((h) => h.code === code);

const dureeHoraire = (code: string | null | undefined): number => {
  const info = HORAIRES.find((h) => h.code === code);
  if (!info) return 0;
  const mm = /(\d+)h(\d+)/.exec(info.dur)!;
  return Number(mm[1]) + Number(mm[2]) / 60;
};

export function creerPlanning(etat: EtatPlanning, options: OptionsPlanning = {}) {
  const IADES = etat.iadeTeam ?? IADE_TEAM;
  const MARS = etat.marTeam ?? MAR_TEAM;
  const CHIRS = etat.chirurgiens ?? CHIRURGIENS;
  const SKILLS = etat.skillsMatrix ?? SKILLS_MATRIX;
  const MAR_SKILLS = etat.marSkillsMatrix ?? MAR_SKILLS_MATRIX;
  const optimiser = options.optimiser ?? true;
  const partager = options.partager ?? true;

  // État interne : ne dépend que de `etat` (équivalent des caches de l'ancienne appli).
  let enCalcul = false; // calcul d'une semaine en cours : la répartition n'est pas relue
  const cacheSemaines = new Map<IsoDate, SemaineAuto>();
  const cacheIndex = new Map<IsoDate, Record<string, EntreeIndexJour>>();
  const cacheNonPlaces = new Map<
    string,
    { list: { iso: IsoDate; key: JourOuvre; code: string }[]; flexPlaced: number }
  >();
  const cacheSallesReel = new Map<IsoDate, Record<string, string[]>>();
  let ficheIdx: IndexFiche | null = null;

  const leaveAt = (name: string, iso: IsoDate) => getOnLeaveAtDate(etat.leaveRequests, name, iso);
  const exchangeOn = (name: string, iso: IsoDate, includePending = false): EchangeDuJour | null =>
    exchangeOnListe(etat.exchanges, name, iso, includePending);
  const dk = (iso: IsoDate) => dayKeyFromDate(parseIsoDate(iso));
  const skillFor = (
    name: string,
    isIade: boolean,
    room: { roomId: string; chir: string } | null | undefined,
  ) => skillForMatrices(name, isIade, room, { iade: SKILLS, mar: MAR_SKILLS, chirurgiens: CHIRS });
  const typeDe = (c: Partial<Cellule>) => staffTypeOfCell(c, IADES);
  const roomLabel = (rid: string) => (ROOMS.find((r) => r.id === rid) ?? { label: rid }).label;

  // ===================== HORAIRES DES IADE =====================

  function flexCode(iso: IsoDate | null | undefined): string {
    if (!iso || iso < ROUL_ADJ_START || enCalcul) return '14H';
    const fp = IADES.find((p) => p.flexRepos);
    const c = autoIadeDay(iso).codes;
    return (fp && c[fp.name]) || '14H';
  }

  /** Hors période d'activité (arrivée FICHE_DEBUT, départ FICHE_FIN) : aucun horaire de roulement. */
  function iadeHorsPeriode(name: string, iso: IsoDate | null | undefined): boolean {
    if (!iso) return false;
    const fin = FICHE_FIN[name];
    const debut = FICHE_DEBUT[name];
    return !!((fin && iso > fin) || (debut && iso < debut));
  }

  /** Pas encore arrivé ou parti avant le mois (`m` de 0 à 11). */
  function iadeHorsMois(name: string, y: number, m: number): boolean {
    const { si, ei } = monthBounds(y, m);
    return iadeHorsPeriode(name, si) && iadeHorsPeriode(name, ei);
  }

  /** Horaires du roulement de la semaine (selon la parité de la date). */
  function iadeCodes(
    name: string,
    iso: IsoDate | null | undefined,
  ): Readonly<Partial<Record<string, string>>> {
    if (iadeHorsPeriode(name, iso)) return {};
    const par = iso ? parityFromDate(parseIsoDate(iso)) : 'impaire';
    return (par === 'paire' ? IADE_SEMAINE_PAIRE : IADE_SEMAINE_IMPAIRE)[name] || {};
  }

  function baseIadeCode(name: string, iso: IsoDate, key?: Jour | null): string | undefined {
    const k = key || dk(iso);
    return k ? iadeCodes(name, iso)[k] : undefined;
  }

  /** Horaire retenu pour le jour : celui placé par la répartition automatique de la semaine, sinon celui du roulement. */
  function plannedIadeCode(name: string, iso: IsoDate, key?: Jour | null): string | undefined {
    const base = baseIadeCode(name, iso, key);
    if (!iso || iso < ROUL_ADJ_START || enCalcul) return base;
    const c = autoIadeDay(iso).codes;
    return c[name] || base;
  }

  /** Horaire du jour, échanges validés compris : jour cédé = pas d'horaire ; jour repris = horaire du collègue. */
  function iadeCode(name: string, iso: IsoDate, key?: Jour | null): string | undefined {
    const ex = iso ? exchangeOn(name, iso) : null;
    if (ex && ex.type === 'cede') return undefined;
    if (ex && (ex.type === 'repris' || ex.type === 'swap')) return ex.code;
    return plannedIadeCode(name, iso, key);
  }

  /** Heures prévues sur une semaine (lundi = mondayIso), sans pause repas. */
  function plannedWeekHours(person: Iade, mondayIso: IsoDate): { h: number; approx: boolean } {
    if (person.flexRepos) return { h: 3 * 6.25, approx: true };
    let h = 0;
    JOURS.forEach((j, i) => {
      const code = iadeCodes(person.name, toIso(plusJours(mondayIso, i)))[j];
      const info = HORAIRES.find((x) => x.code === code);
      if (info) {
        const mm = /(\d+)h(\d+)/.exec(info.dur)!;
        h += Number(mm[1]) + Number(mm[2]) / 60;
      }
    });
    return { h, approx: false };
  }

  /** Horaire prévu au roulement, hors échanges (null si la personne ne travaille pas ce jour-là). */
  function iadeScheduledCode(name: string, iso: IsoDate): string | null {
    const p = IADES.find((x) => x.name === name);
    const key = dk(iso);
    if (!p || !key || ferieName(iso) || (!p.flexRepos && p.repos.includes(key))) return null;
    return p.flexRepos ? flexCode(iso) : plannedIadeCode(name, iso, key) || null;
  }

  function codeHoursOn(person: Iade, iso: IsoDate, key: Jour | null): number {
    if (person.flexRepos) return 6.25;
    return dureeHoraire(iadeCode(person.name, iso, key));
  }

  // ===================== LECTURE D'UNE SALLE A UNE DATE =====================

  function getRoomDataForDate(
    iso: IsoDate,
    dayKey: Jour,
    demi: Demi,
    sector: Secteur,
    noAuto = false,
  ): CellulesSecteur {
    const parity = parityFromDate(parseIsoDate(iso));
    const rooms = ROOMS.filter((r) => r.sector === sector);
    const result: CellulesSecteur = {};
    const jourGabarit = (
      (etat.gabarit ?? PLANNING)[parity] as Partial<Record<Jour, Record<Demi, Record<string, Slot>>>>
    )[dayKey];
    if (!jourGabarit) {
      rooms.forEach((r) => (result[r.id] = { chir: '', staff: '' }));
      return result;
    }
    if (ferieName(iso)) {
      rooms.forEach((r) => (result[r.id] = { chir: 'Fermé — jour férié', staff: '', ferie: true }));
      return result;
    }
    const reel = reelDayDe(etat.reel, iso);
    if (reel) {
      rooms.forEach((r) => (result[r.id] = reelCell(etat.reel, reelDemi(etat.reel, iso, reel, r.id, demi))));
      return result;
    }
    const base = jourGabarit[demi];
    const autoOn = iso >= AUTO_IADE_START;
    const auto = autoOn && !noAuto ? autoIadeDay(iso) : null;
    const exMap = exchangeStaffMap(etat.exchanges, iso);
    rooms.forEach((r) => {
      let cell: Cellule = base[r.id] || { chir: '', staff: '' };
      // Modifications actives pour cette salle / jour / créneau : la plus récente ≤ iso l'emporte
      const matches = etat.overrides.filter(
        (o) =>
          !o.once &&
          o.roomId === r.id &&
          o.weekday === dayKey &&
          o.demi === demi &&
          o.parity === parity &&
          o.effectiveFrom <= iso,
      );
      let manualToday = false;
      const m0 = matches.sort((a, b) => (a.effectiveFrom < b.effectiveFrom ? 1 : -1))[0];
      if (m0) {
        let st = m0.staff;
        // Dès la répartition automatique, les affectations nominatives IADE récurrentes antérieures ne sont plus reconduites
        if (autoOn && m0.effectiveFrom < AUTO_IADE_START && IADES.some((p) => p.name === st)) {
          const b = base[r.id];
          st = b && isIadeGeneric(b.staff) ? b.staff : '—';
        }
        cell = {
          chir: m0.chir,
          staff: st,
          staffType: m0.staffType || (base[r.id] as Partial<Cellule> | undefined)?.staffType || null,
        };
        manualToday = m0.effectiveFrom === iso && !!m0.manual; // modifié à la main ce jour-là : pas de remplacement automatique
      }
      if (autoOn) {
        const under = cell.staff;
        // Correction manuelle d'un IADE pour ce jour uniquement
        const once = etat.overrides.find(
          (o) => o.once && o.roomId === r.id && o.demi === demi && o.effectiveFrom === iso,
        );
        if (once && isOpenSlot(cell)) {
          cell = { ...cell, staff: once.staff, staffType: 'iade', baseStaff: under, once: true };
          if (!isIadeGeneric(once.staff)) manualToday = true;
        }
        // Répartition automatique : le repère « IADE n » devient une personne
        if (auto && isIadeGeneric(cell.staff) && isOpenSlot(cell)) {
          const k = autoLabelKey(cell.staff);
          const rel = auto.rel[k];
          const nm = (demi === 'apresmidi' && rel) || auto.map[k];
          if (nm)
            cell = {
              ...cell,
              staff: nm,
              baseStaff: under,
              auto: true,
              autoLabel: k,
              autoWarn: auto.warn[k] || '',
              autoShare: rel ? { matin: auto.map[k], rel } : null,
            };
        }
      }
      // Échanges validés : la personne est remplacée automatiquement dans la salle ce jour-là
      const ex = cell.staff ? exMap[cell.staff] : undefined;
      if (!manualToday && ex) cell = { ...cell, staff: ex.to, exchangedFrom: cell.staff, exchangeId: ex.id };
      // Repère horaire de l'IADE (roulement, échanges compris ; « h. sup. » si hors roulement)
      const ip = cell.staff ? IADES.find((p) => p.name === cell.staff) : null;
      if (ip) {
        const hc = ip.flexRepos ? flexCode(iso) : iadeCode(cell.staff, iso, dayKey);
        cell = { ...cell, hor: estHoraire(hc) ? hc : 'h. sup.' };
      }
      result[r.id] = cell;
    });
    return applyChirVacances(result, rooms, iso, etat.chirVacances, CHIRS);
  }

  // ===================== REPARTITION AUTOMATIQUE DES IADE =====================
  // Chaque repère « IADE n » du gabarit est attribué à une personne, semaine par semaine : présence (roulement,
  // congés validés, souhaits de repos acceptés), habilitations, horaire prévu, pas deux jours de suite avec le même
  // chirurgien, spécialités réparties équitablement. Une semaine ne dépend que d'elle-même.

  /** Postes « IADE n » à pourvoir un jour donné (toutes salles et demi-journées) et personnes déjà nommées à la main. */
  function autoIadeDayInputs(iso: IsoDate, key: Jour): { posts: PosteAuto[]; named: Set<string> } {
    const posts: Record<string, PosteAuto> = {};
    const named = new Set<string>();
    if (iso < AUTO_IADE_START || ferieName(iso)) return { posts: [], named };
    SECTEURS.forEach((sec) =>
      DEMIS.forEach((dm) => {
        const data = getRoomDataForDate(iso, key, dm, sec, true);
        ROOMS.filter((r) => r.sector === sec).forEach((r) => {
          const c = data[r.id];
          if (!c || !isOpenSlot(c)) return;
          const st = c.exchangedFrom || c.staff;
          if (isIadeGeneric(st)) {
            const k = autoLabelKey(st);
            (posts[k] ??= {
              label: k,
              cells: [],
              m: false,
              a: false,
              specs: [],
              skills: [],
              chirs: [],
            }).cells.push({
              roomId: r.id,
              room: r.label,
              demi: dm,
              chir: c.chir,
            });
          } else if (IADES.some((p) => p.name === st)) named.add(st);
        });
      }),
    );
    const list = Object.values(posts).sort(
      (a, b) => Number(a.label.replace(/\D/g, '')) - Number(b.label.replace(/\D/g, '')),
    );
    list.forEach((p) => {
      p.m = p.cells.some((c) => c.demi === 'matin');
      p.a = p.cells.some((c) => c.demi === 'apresmidi');
      p.specs = [
        ...new Set(
          p.cells.map((c) => specialtyOfCell(c.roomId, c.chir, CHIRS)).filter((s): s is SpecialiteId => !!s),
        ),
      ];
      p.skills = [
        ...new Set(p.cells.map((c) => skillIndexForCell(c.roomId, c.chir, CHIRS)).filter((i) => i >= 0)),
      ];
      p.chirs = [...new Set(p.cells.flatMap((c) => chirNamesInText(c.chir, CHIRS)))];
    });
    return { posts: list, named };
  }

  /** Horaire prévu si la personne peut être affectée ce jour-là, sinon null. */
  function autoIadeAvailable(p: Iade, iso: IsoDate, key: Jour, named: ReadonlySet<string>): string | null {
    if (named.has(p.name) || leaveAt(p.name, iso)) return null;
    if (
      etat.souhaits.some(
        (x) => x.name === p.name && x.date === iso && x.status === 'accepté' && x.type === 'Repos souhaité',
      )
    )
      return null;
    if (p.flexRepos) return '14H';
    if ((p.repos || []).includes(key)) return null;
    const code = baseIadeCode(p.name, iso, key);
    return estHoraire(code) ? code : null;
  }

  function autoIadeWeek(mondayIso: IsoDate): SemaineAuto {
    const deja = cacheSemaines.get(mondayIso);
    if (deja) return deja;
    if (enCalcul) return {};
    enCalcul = true;
    try {
      const w = autoIadeWeekCompute(mondayIso);
      cacheSemaines.set(mondayIso, w);
      return w;
    } finally {
      enCalcul = false;
    }
  }

  function autoIadeWeekCompute(mondayIso: IsoDate): SemaineAuto {
    const days = JOURS.map((key, i) => {
      const iso = toIso(plusJours(mondayIso, i));
      return { key, iso, ...autoIadeDayInputs(iso, key) };
    });
    const spanTxt = (post: PosteAuto) =>
      post.m && post.a ? 'matin + après-midi' : post.a ? 'après-midi' : 'matin';
    const isJ = (post: PosteAuto) => post.m && post.a;
    // Horaire de chaque personne présente, jour par jour (null = absente, en repos ou déjà nommée à la main)
    const arr: Record<string, (string | null)[]> = {};
    IADES.forEach((p) => {
      if (!p.flexRepos)
        arr[p.name] = days.map((d) => (d.posts.length ? autoIadeAvailable(p, d.iso, d.key, d.named) : null));
    });
    if (optimiser) {
      // Les 14H / 11H45 / 16H / 18H d'une même personne s'échangent entre ses jours de présence : on retient la
      // répartition qui couvre le mieux les postes (journée par un 18H / 20H, sinon un 16H avec 2 h sup. ;
      // matin ou après-midi par un 6 h 15).
      const dem = days.map((d) => ({
        J: d.posts.filter(isJ).length,
        M: d.posts.filter((x) => x.m && !x.a).length,
        A: d.posts.filter((x) => x.a && !x.m).length,
      }));
      const names = Object.keys(arr);
      const score = (): number => {
        let tot = 0;
        let shortDays = 0;
        dem.forEach((q, di) => {
          let l = 0;
          let s16 = 0;
          let sh = 0;
          let x: number;
          names.forEach((n) => {
            const k = codeClass(arr[n]![di]);
            if (k === 'L') l++;
            else if (k === 'S16') s16++;
            else if (k === 'SH') sh++;
          });
          let j = q.J;
          let m = q.M;
          let a = q.A;
          x = Math.min(j, l);
          j -= x;
          l -= x;
          x = Math.min(a, sh);
          a -= x;
          sh -= x;
          x = Math.min(m, sh);
          m -= x;
          sh -= x;
          x = Math.min(m, s16);
          m -= x;
          s16 -= x;
          if (partager) {
            // journée partagée : un 16H ou un 14H le matin, relevé à 11 h 45 par un 6 h 15
            x = Math.min(j, s16, sh);
            j -= x;
            s16 -= x;
            sh -= x;
            tot += 60 * x;
            x = Math.min(j, sh >> 1);
            j -= x;
            sh -= 2 * x;
            tot += 60 * x;
          }
          x = Math.min(j, s16);
          j -= x;
          s16 -= x;
          tot += 300 * x;
          x = Math.min(j, sh);
          j -= x;
          sh -= x;
          tot += 1000 * x;
          x = Math.min(m, l);
          m -= x;
          l -= x;
          tot += 40 * x;
          x = Math.min(a, l);
          a -= x;
          l -= x;
          tot += 40 * x;
          tot += 3100 * j + 3000 * (m + a);
          if (m + a > 0) shortDays++;
        });
        // un 6 h 15 du mi-temps thérapeutique peut encore couvrir un poste par jour
        return tot - 2900 * Math.min(AUTO_FLEX_MAX_DAYS, shortDays);
      };
      const flexP = names.filter((n) =>
        arr[n]!.some((c) => {
          const k = codeClass(c);
          return k === 'SH' || k === 'S16';
        }),
      );
      let best = score();
      for (let pass = 0; pass < 4; pass++) {
        let improved = false;
        flexP.forEach((n) => {
          const idx: number[] = [];
          arr[n]!.forEach((c, di) => {
            if (c) idx.push(di);
          });
          if (idx.length < 2) return;
          const start = arr[n]!.slice();
          let keepArr = start;
          let b = best;
          autoPerms(idx.map((di) => start[di]!)).forEach((pm) => {
            const t = start.slice();
            idx.forEach((di, k) => {
              t[di] = pm[k]!;
            });
            arr[n] = t;
            const sc = score();
            if (sc < b - 1e-9) {
              b = sc;
              keepArr = t;
            }
          });
          arr[n] = keepArr;
          if (b < best - 1e-9) {
            best = b;
            improved = true;
          }
        });
        if (!improved) break;
      }
    }
    interface Candidat {
      p: Iade;
      pi: number;
      code: string;
      cls: ReturnType<typeof codeClass>;
    }
    const solve = (flexDays: Record<string, number[]>): JourAuto[] => {
      const specCount: Record<string, Record<string, number>> = {};
      let prev: Record<string, string[]> = {};
      return days.map((d, di) => {
        const res = jourVide();
        const cur: Record<string, string[]> = {};
        if (d.posts.length) {
          const pool: Candidat[] = [];
          IADES.forEach((p, pi) => {
            let code: string | null;
            if (p.flexRepos) {
              if (!(flexDays[p.name] || []).includes(di)) return;
              code = autoIadeAvailable(p, d.iso, d.key, d.named);
            } else {
              code = arr[p.name]![di]!;
              if (code) res.codes[p.name] = code;
            }
            if (code) pool.push({ p, pi, code, cls: codeClass(code) });
          });
          const misOf = (post: PosteAuto, c: Candidat) =>
            c.cls === 'SH' ? isJ(post) : c.cls === 'S16' ? !post.m : false;
          const cost = d.posts.map((post) => {
            const row = pool.map((c) => {
              const sk = SKILLS[c.p.name];
              if (sk && post.skills.some((i) => sk[i] === 0)) return 1e6; // non habilité
              const mis = misOf(post, c);
              // mi-temps thérapeutique : uniquement sur un poste sinon vide, orthopédie d'abord
              if (c.p.flexRepos) return mis ? 1e6 : 500 - (post.specs.includes('ortho') ? 150 : 0);
              let v = mis ? 1000 : c.cls === 'S16' && isJ(post) ? 300 : c.cls === 'L' && !isJ(post) ? 40 : 0;
              if (post.chirs.some((n) => (prev[c.p.name] || []).includes(n))) v += 200; // même chirurgien que la veille
              post.specs.forEach((sp) => {
                v +=
                  25 * ((specCount[c.p.name] || {})[sp] || 0) +
                  30 * autoNoise(c.p.name + '|' + sp + '|' + d.iso);
              });
              return v;
            });
            d.posts.forEach(() => row.push(3000 + 100 * post.cells.length)); // poste laissé vide
            return row;
          });
          const a = hungarianAssign(cost);
          const compte = (name: string, post: PosteAuto) => {
            specCount[name] = specCount[name] || {};
            post.specs.forEach((sp) => {
              specCount[name]![sp] = (specCount[name]![sp] || 0) + 1;
            });
          };
          d.posts.forEach((post, i) => {
            const j = a[i]!;
            if (j < 0 || j >= pool.length || cost[i]![j]! >= 1e6) {
              res.unfilled.push(post.label);
              res.unfH = (res.unfH || 0) + (isJ(post) ? 10.25 : 6.25);
              return;
            }
            const c = pool[j]!;
            const name = c.p.name;
            res.map[post.label] = name;
            // un 6 h 15 se fait le matin ou l'après-midi selon le poste
            const code = c.cls === 'SH' ? (post.a && !post.m ? '11H45' : '14H') : c.code;
            res.codes[name] = code;
            if (misOf(post, c))
              res.warn[post.label] = `Horaire prévu ${code} à adapter (poste ${spanTxt(post)})`;
            else if (c.cls === 'S16' && isJ(post))
              res.sup[post.label] = "16H : 2 h supplémentaires pour tenir jusqu'à 18 h";
            const rep = post.chirs.filter((n) => (prev[name] || []).includes(n));
            if (rep.length) res.repeats.push({ name, chirs: rep });
            cur[name] = post.chirs;
            compte(name, post);
          });
          // Journées partagées : un poste à la journée tenu par un 16H (2 h sup.), par un 6 h 15, ou resté vide,
          // est partagé entre un IADE du matin (16H ou 14H) et un 6 h 15 encore sans salle, relève en 11H45.
          if (partager) {
            const used = new Set<number>();
            d.posts.forEach((_post, i) => {
              const j = a[i]!;
              if (j >= 0 && j < pool.length && cost[i]![j]! < 1e6) used.add(j);
            });
            const pick = (post: PosteAuto, cls: string): number => {
              let bestJ = -1;
              let bestV = Infinity;
              pool.forEach((c, j) => {
                if (used.has(j) || c.p.flexRepos || c.cls !== cls) return;
                const sk = SKILLS[c.p.name];
                if (sk && post.skills.some((i) => sk[i] === 0)) return;
                const v =
                  (post.chirs.some((n) => (prev[c.p.name] || []).includes(n)) ? 10 : 0) +
                  autoNoise(c.p.name + '|rel|' + d.iso);
                if (v < bestV) {
                  bestV = v;
                  bestJ = j;
                }
              });
              return bestJ;
            };
            const note = (name: string, post: PosteAuto) => {
              const rp = post.chirs.filter((n) => (prev[name] || []).includes(n));
              if (rp.length) res.repeats.push({ name, chirs: rp });
              cur[name] = post.chirs;
              compte(name, post);
            };
            const jPosts = d.posts.filter(isJ);
            // 1) postes à la journée restés vides : deux IADE encore sans salle
            jPosts
              .filter((post) => res.unfilled.includes(post.label))
              .forEach((post) => {
                let jm = pick(post, 'S16');
                if (jm < 0) jm = pick(post, 'SH');
                if (jm < 0) return;
                used.add(jm);
                const jr = pick(post, 'SH');
                if (jr < 0) {
                  used.delete(jm);
                  return;
                }
                used.add(jr);
                const mn = pool[jm]!.p.name;
                const rn = pool[jr]!.p.name;
                res.unfilled.splice(res.unfilled.indexOf(post.label), 1);
                res.unfH = Math.max(0, (res.unfH || 0) - 10.25);
                res.map[post.label] = mn;
                res.rel[post.label] = rn;
                res.codes[mn] = pool[jm]!.cls === 'S16' ? '16H' : '14H';
                res.codes[rn] = '11H45';
                note(mn, post);
                note(rn, post);
              });
            // 2) postes tenus par un 6 h 15 (horaire à adapter), puis par un 16H (2 h sup.) : relève à 11 h 45
            jPosts
              .filter((post) => res.warn[post.label])
              .concat(jPosts.filter((post) => res.sup[post.label]))
              .forEach((post) => {
                if (res.rel[post.label]) return;
                const jr = pick(post, 'SH');
                if (jr < 0) return;
                used.add(jr);
                const rn = pool[jr]!.p.name;
                res.rel[post.label] = rn;
                res.codes[rn] = '11H45';
                delete res.warn[post.label];
                delete res.sup[post.label];
                note(rn, post);
              });
          }
        }
        prev = cur;
        return res;
      });
    };
    let res = solve({});
    // Mi-temps thérapeutique : trois 6 h 15 par semaine, là où un poste du matin ou de l'après-midi reste vide
    const flexDays: Record<string, number[]> = {};
    IADES.filter((p) => p.flexRepos).forEach((p) => {
      const sk = SKILLS[p.name] || [];
      const pinned = days.filter((d) => d.named.has(p.name)).length;
      const cands: { di: number; ortho: number; n: number }[] = [];
      days.forEach((d, di) => {
        if (!res[di]!.unfilled.length || !autoIadeAvailable(p, d.iso, d.key, d.named)) return;
        const ok = d.posts.filter((post) => !isJ(post) && !post.skills.some((i) => sk[i] === 0));
        if (ok.length)
          cands.push({
            di,
            ortho: ok.some((post) => post.specs.includes('ortho')) ? 1 : 0,
            n: res[di]!.unfilled.length,
          });
      });
      cands.sort((a, b) => b.ortho - a.ortho || b.n - a.n || a.di - b.di);
      flexDays[p.name] = cands.slice(0, Math.max(0, AUTO_FLEX_MAX_DAYS - pinned)).map((c) => c.di);
    });
    if (Object.keys(flexDays).some((k) => flexDays[k]!.length)) res = solve(flexDays);
    const out: SemaineAuto = {};
    days.forEach((d, i) => {
      out[d.iso] = res[i]!;
    });
    return out;
  }

  function autoIadeDay(iso: IsoDate): JourAuto {
    return autoIadeWeek(mondayIsoOf(iso))[iso] || jourVide();
  }

  /** Bilan de la semaine : postes vides, horaires à adapter, même chirurgien deux jours de suite. */
  function autoIadeWeekIssues(mondayIso: IsoDate): string[] {
    const out: string[] = [];
    const w = autoIadeWeek(mondayIso);
    Object.keys(w)
      .sort()
      .forEach((iso) => {
        const r = w[iso]!;
        const d = formatDateFr(iso).slice(0, 5);
        const jour = JOUR_LABELS[dk(iso)!];
        r.unfilled.forEach((l) => out.push(`${jour} ${d} — poste ${l} sans IADE disponible`));
        Object.keys(r.warn).forEach((l) => out.push(`${jour} ${d} — ${r.map[l]} : ${r.warn[l]}`));
        Object.keys(r.sup || {}).forEach((l) => out.push(`${jour} ${d} — ${r.map[l]} : ${r.sup[l]}`));
        r.repeats.forEach((x) =>
          out.push(`${jour} ${d} — ${x.name} : même chirurgien que la veille (${x.chirs.join(', ')})`),
        );
      });
    return out;
  }

  /** Nombre de jours par spécialité et par IADE sur une période (planning affiché, corrections comprises). */
  function autoIadeStats(fromIso: IsoDate, endIso: IsoDate): Record<string, Record<string, number>> {
    const out: Record<string, Record<string, number>> = {};
    IADES.forEach((p) => (out[p.name] = {}));
    const d = parseIsoDate(fromIso < AUTO_IADE_START ? AUTO_IADE_START : fromIso);
    for (; toIso(d) <= endIso; d.setDate(d.getDate() + 1)) {
      const iso = toIso(d);
      const key = dayKeyFromDate(d);
      if (!key || ferieName(iso)) continue;
      const seen: Record<string, Set<string>> = {};
      SECTEURS.forEach((sec) =>
        DEMIS.forEach((dm) => {
          const data = getRoomDataForDate(iso, key, dm, sec);
          Object.keys(data).forEach((rid) => {
            const c = data[rid];
            if (!c || !isOpenSlot(c) || !out[c.staff]) return;
            const sp = specialtyOfCell(rid, c.chir, CHIRS);
            if (sp) (seen[c.staff] ??= new Set()).add(sp);
          });
        }),
      );
      Object.keys(seen).forEach((n) =>
        seen[n]!.forEach((sp) => {
          out[n]![sp] = (out[n]![sp] || 0) + 1;
        }),
      );
    }
    return out;
  }

  // ===================== REPERES POUR LES EDITEURS =====================

  /** Par jour : pour chaque personne nommée, demi-journées occupées, chirurgiens et salles. */
  function issueDayIndex(iso: IsoDate): Record<string, EntreeIndexJour> {
    const deja = cacheIndex.get(iso);
    if (deja) return deja;
    const idx: Record<string, EntreeIndexJour> = {};
    const key = dk(iso);
    if (key && !ferieName(iso))
      SECTEURS.forEach((sec) =>
        DEMIS.forEach((dm) => {
          const data = getRoomDataForDate(iso, key, dm, sec);
          Object.keys(data).forEach((rid) => {
            const c = data[rid];
            if (!c || !isOpenSlot(c) || c.reel || !c.staff || c.staff === '—' || isGenericStaff(c.staff))
              return;
            const e = (idx[c.staff] ??= {
              m: false,
              a: false,
              chirs: new Set(),
              rm: { matin: [], apresmidi: [] },
            });
            e[dm === 'matin' ? 'm' : 'a'] = true;
            chirNamesInText(c.chir, CHIRS).forEach((n) => e.chirs.add(n));
            e.rm[dm].push(roomLabel(rid));
          });
        }),
      );
    cacheIndex.set(iso, idx);
    return idx;
  }

  /** Horaires du roulement non placés en salle sur la semaine (ou jours placés pour un mi-temps à jours variables). */
  function iadeWeekUnplaced(p: Iade, iso: IsoDate) {
    const mon = mondayIsoOf(iso);
    const ck = p.name + '|' + mon;
    const deja = cacheNonPlaces.get(ck);
    if (deja) return deja;
    const res = { list: [] as { iso: IsoDate; key: JourOuvre; code: string }[], flexPlaced: 0 };
    JOURS.forEach((key, i) => {
      const di = toIso(plusJours(mon, i));
      if (ferieName(di) || leaveAt(p.name, di)) return;
      const placed = !!issueDayIndex(di)[p.name];
      if (p.flexRepos) {
        if (placed) res.flexPlaced++;
        return;
      }
      const code = iadeCode(p.name, di, key);
      if (!placed && estHoraire(code)) res.list.push({ iso: di, key, code });
    });
    cacheNonPlaces.set(ck, res);
    return res;
  }

  /** Situation d'un IADE pour une case : disponible, déjà en salle, hors roulement (heures sup.) ou absent. */
  function iadeDayStatus(p: Iade, iso: IsoDate, key: Jour, demi?: Demi): StatutIade {
    const n = p.name;
    const leave = leaveAt(n, iso);
    const exd = exchangeOn(n, iso, true);
    if (leave) return { group: 'absent', code: '', text: `${n} — ${leave.toLowerCase()}` };
    if (exd && exd.type === 'cede' && exd.status === 'validé')
      return { group: 'absent', code: '', text: `${n} — créneau cédé à ${exd.with}` };
    const idx = issueDayIndex(iso)[n];
    const wk = iadeWeekUnplaced(p, iso);
    const raw = p.flexRepos
      ? idx || wk.flexPlaced < AUTO_FLEX_MAX_DAYS
        ? idx
          ? flexCode(iso)
          : '14H'
        : null
      : iadeCode(n, iso, key);
    const code = estHoraire(raw) ? raw : null;
    const others = wk.list.filter((x) => x.iso !== iso).map((x) => `${JOUR_LABELS[x.key]} ${x.code}`);
    const tail = p.flexRepos
      ? ` · ${wk.flexPlaced}/${AUTO_FLEX_MAX_DAYS} jours placés`
      : others.length
        ? ` · à placer : ${others.join(', ')}`
        : '';
    const here = idx ? [...new Set(demi ? idx.rm[demi] : idx.rm.matin.concat(idx.rm.apresmidi))] : [];
    if (here.length)
      return {
        group: 'salle',
        code: code || 'h. sup.',
        text: `${n} · ${code || 'h. sup.'} — ${here.join(', ')}`,
      };
    if (!code)
      return {
        group: 'sup',
        code: 'h. sup.',
        text: `${n} · ${p.flexRepos ? '3 jours déjà placés' : 'repos'}${tail}`,
      };
    // un 6 h 15 se place le matin (14H) ou l'après-midi (11H45)
    const cov = codeClass(code) === 'SH' ? { m: 1, a: 1 } : autoCodeCover(code);
    if ((demi === 'matin' && !cov.m) || (demi === 'apresmidi' && !cov.a))
      return { group: 'sup', code, text: `${n} · ${code} (hors horaire)${tail}` };
    return { group: 'dispo', code, text: `${n} · ${code}${tail}` };
  }

  /** Repos entre la fin de la veille et le début du jour, d'après le roulement (IADE uniquement). */
  function restGapHours(person: Iade, iso: IsoDate): number | null {
    const d = parseIsoDate(iso);
    const prev = new Date(d);
    prev.setDate(d.getDate() - 1);
    const pk = dayKeyFromDate(prev);
    const tk = dayKeyFromDate(d);
    if (!pk || !tk || person.repos.includes(pk)) return null;
    const pt = codeTimes(iadeCode(person.name, toIso(prev), pk));
    if (!pt) return null;
    const tt = codeTimes(iadeCode(person.name, iso, tk)) || { start: 7.75 };
    return 24 - pt.end! + tt.start!;
  }

  /** Anomalies d'une case (salle + demi-journée). */
  function cellIssues(
    iso: IsoDate,
    key: Jour | null,
    demi: Demi,
    roomId: string,
    cell: Cellule | null | undefined,
  ): Repere[] {
    const out: Repere[] = [];
    if (!cell || cell.ferie || !isOpenSlot(cell)) return out;
    if (cell.reel) {
      if (isStaffMissing(cell))
        out.push({
          kind: 'vide',
          text:
            (cell.staffType === 'mar' ? 'MAR' : 'IADE') +
            ' manquant' +
            (cell.hor ? ' (' + cell.hor + ')' : ''),
        });
      return out;
    }
    const st = cell.staff;
    if (!st || st === '—') {
      const t = typeDe(cell);
      out.push({
        kind: 'vide',
        text: (t === 'iade' ? 'IADE' : t === 'mar' ? 'MAR' : 'Personnel') + ' manquant',
      });
      return out;
    }
    if (isIadeGeneric(st)) {
      if (iso >= AUTO_IADE_START) out.push({ kind: 'vide', text: `Aucun IADE disponible (${st})` });
      return out;
    }
    const room = { roomId, chir: cell.chir };
    const p = IADES.find((x) => x.name === st);
    if (p) {
      if (skillFor(st, true, room) === 0)
        out.push({ kind: 'conf', text: 'Non habilité pour cette spécialité' });
      const leave = leaveAt(st, iso);
      if (leave) out.push({ kind: 'conf', text: `En congé validé (${leave})` });
      const ex = exchangeOn(st, iso);
      const taken = ex && (ex.type === 'repris' || ex.type === 'swap');
      if (!p.flexRepos && key && (p.repos || []).includes(key) && !taken)
        out.push({ kind: 'horaire', text: 'Heures supplémentaires : jour de repos au roulement' });
      else if (!leave) {
        const code = p.flexRepos ? flexCode(iso) : iadeCode(st, iso, key);
        if (estHoraire(code)) {
          const cov = autoCodeCover(code);
          if (code === '16H' && demi === 'apresmidi')
            out.push({ kind: 'horaire', text: "16H : 2 h supplémentaires pour tenir jusqu'à 18 h" });
          else if ((demi === 'matin' && !cov.m) || (demi === 'apresmidi' && !cov.a))
            out.push({
              kind: 'horaire',
              text: `Horaire prévu ${code} : ne couvre pas ${demi === 'matin' ? 'le matin' : "l'après-midi"}`,
            });
        }
      }
      const here = issueDayIndex(iso)[st];
      if (here) {
        const sectorOf = (l: string) => ROOMS.find((r) => r.label === l)?.sector;
        const mine = ROOMS.find((r) => r.id === roomId)?.sector;
        const other = here.rm[demi].filter((l) => sectorOf(l) !== mine);
        if (other.length)
          out.push({
            kind: 'conf',
            text: `Aussi en ${[...new Set(other)].join(', ')} au même moment (autre secteur)`,
          });
      }
      const gap = restGapHours(p, iso);
      if (gap !== null && gap < 11)
        out.push({ kind: 'conf', text: `Repos de 11 h non respecté (${Math.round(gap * 10) / 10} h)` });
      const pv = issueDayIndex(toIso(plusJours(iso, -1)))[st];
      if (pv) {
        const same = chirNamesInText(cell.chir, CHIRS).filter((n) => pv.chirs.has(n));
        if (same.length)
          out.push({ kind: 'conf', text: `Même chirurgien que la veille (${same.join(', ')})` });
      }
      return out;
    }
    if (st !== 'MAR Remplaçant' && MARS.some((x) => x.name === st)) {
      if (skillFor(st, false, room) === 0)
        out.push({ kind: 'conf', text: 'Non habilité pour cette spécialité' });
      const leave = leaveAt(st, iso);
      if (leave) out.push({ kind: 'conf', text: `En congé validé (${leave})` });
      if ((etat.marExtra[iso]?.off || []).includes(st)) out.push({ kind: 'conf', text: 'OFF ce jour' });
    }
    return out;
  }

  // ===================== REMPLACANTS COMPATIBLES =====================

  /** Nombre de demi-journées en salle sur la semaine de la date. */
  function weekLoad(name: string, iso: IsoDate): number {
    const monday = mondayIsoOf(iso);
    let n = 0;
    JOURS.forEach((j, i) => {
      const di = toIso(plusJours(monday, i));
      DEMIS.forEach((dm) =>
        SECTEURS.forEach((sec) => {
          Object.values(getRoomDataForDate(di, j, dm, sec)).forEach((c) => {
            if (cellHasStaff(c, name)) n++;
          });
        }),
      );
    });
    return n;
  }

  interface Suggestion {
    name: string;
    notes: string[];
    load: number;
    prio?: number;
    souhaitOff?: number;
  }

  /** Personnes compatibles (`ok`, triées) ou non (`ko`, avec les motifs) pour un poste IADE ou MAR. */
  function suggestReplacements(
    type: TypePersonnel,
    ctx: { roomId: string; dayKey: Jour; demi: Demi; iso: IsoDate; cell: Pick<Cellule, 'chir'> },
  ): { ok: Suggestion[]; ko: { name: string; blockers: string[] }[] } {
    const { roomId, dayKey, demi, iso, cell } = ctx;
    const pool: readonly { name: string }[] =
      type === 'iade' ? IADES : MARS.filter((m) => m.name !== 'MAR Remplaçant');
    const skillIdx = skillIndexForCell(roomId, cell.chir, CHIRS);
    const busy = new Set<string>();
    SECTEURS.forEach((sec) =>
      Object.entries(getRoomDataForDate(iso, dayKey, demi, sec)).forEach(([rid, c]) => {
        if (c && c.staff) busy.add(c.staff + '|' + rid);
      }),
    );
    const ok: Suggestion[] = [];
    const ko: { name: string; blockers: string[] }[] = [];
    pool.forEach((p) => {
      const blockers: string[] = [];
      const notes: string[] = [];
      const leave = leaveAt(p.name, iso);
      if (leave) blockers.push(`En congé (${leave})`);
      else notes.push('Pas en congé');
      if (type === 'iade') {
        const ip = p as Iade;
        const exs = exchangeOn(p.name, iso);
        if (exs && exs.type === 'cede') blockers.push(`Jour cédé à ${exs.with} (échange)`);
        else if (!ip.flexRepos && ip.repos.includes(dayKey) && !(exs && exs.type === 'repris'))
          blockers.push('Jour de repos fixe');
        const gap = restGapHours(ip, iso);
        if (gap !== null && gap < 11)
          blockers.push(`Repos de 11 h non respecté (${Math.round(gap * 10) / 10} h)`);
        else notes.push(gap !== null ? `Repos ${Math.round(gap)} h respecté` : 'Repos 11 h respecté');
      } else {
        const ex = etat.marExtra[iso];
        if (ex && (ex.off || []).includes(p.name)) blockers.push('OFF ce jour');
        const nw = marNoWork(etat.leaveRequests, p.name, iso);
        if (nw && nw.kind === 'demande') blockers.push('Demande de ne pas travailler');
        else if (nw) notes.unshift('☆ Souhaite ne pas travailler');
      }
      const other = [...busy].find((k) => k.startsWith(p.name + '|') && k !== p.name + '|' + roomId);
      if (other) blockers.push('Déjà affecté sur ce créneau');
      const row = (type === 'iade' ? SKILLS : MAR_SKILLS)[p.name];
      const sk = row && skillIdx >= 0 ? row[skillIdx] : null;
      const lib = SECTOR_SKILLS[skillIdx]?.label;
      if (sk === 1) notes.unshift('Habilité ' + lib);
      else if (sk === 0) blockers.push('Non habilité ' + lib);
      else notes.unshift('Habilitation ' + (skillIdx >= 0 ? lib + ' ' : '') + 'non renseignée');
      const sh = etat.souhaits.find(
        (x) => x.name === p.name && x.date === iso && x.status === 'accepté' && x.type === 'Repos souhaité',
      );
      if (sh) blockers.push('Souhait de repos accepté');
      if (blockers.length) ko.push({ name: p.name, blockers });
      else ok.push({ name: p.name, notes, load: weekLoad(p.name, iso) });
    });
    // Mi-temps thérapeutique en priorité sur les créneaux d'orthopédie non pourvus
    const isOrtho = specialtyOfCell(roomId, cell.chir, CHIRS) === 'ortho';
    ok.forEach((o) => {
      const p = IADES.find((x) => x.name === o.name);
      o.prio = type === 'iade' && isOrtho && p && p.flexRepos ? 0 : 1;
      if (o.prio === 0) o.notes.unshift('Priorité orthopédie');
    });
    ok.forEach((o) => {
      const pend = requestFlags(etat.leaveRequests, etat.souhaits, o.name, iso).filter(
        (f) => f.status === 'en attente' && f.absence,
      );
      pend.forEach((f) => o.notes.unshift(`${f.sign} ${f.type.toLowerCase()} en attente`));
      o.souhaitOff = o.notes.some((n) => n.startsWith('☆')) || pend.length ? 1 : 0;
    });
    ok.sort(
      (a, b) =>
        a.prio! - b.prio! ||
        a.souhaitOff! - b.souhaitOff! ||
        a.load - b.load ||
        a.name.localeCompare(b.name, 'fr'),
    );
    return { ok, ko };
  }

  // ===================== BESOINS DU JOUR, ECHANGES =====================

  /** Postes à pourvoir et personnes nommées (IADE, MAR) ; « IADE n » / « MAR n » sont listés à attribuer. */
  function dayNeeds(iso: IsoDate) {
    const key = dk(iso);
    const res = {
      iade: { besoin: 0, nommes: 0 },
      mar: { besoin: 0, nommes: 0 },
      aAttribuer: [] as { room: string; demi: Demi; label: string; type: TypePersonnel }[],
    };
    if (!key || ferieName(iso)) return res;
    const seen = { iade: new Set<string>(), mar: new Set<string>() };
    SECTEURS.forEach((sec) =>
      DEMIS.forEach((dm) => {
        const data = getRoomDataForDate(iso, key, dm, sec);
        ROOMS.filter((r) => r.sector === sec).forEach((r) => {
          const c = data[r.id];
          if (!c || !isOpenSlot(c)) return;
          const t = typeDe(c);
          if (!t) return;
          if (c.staff && c.staff !== '—') {
            if (isGenericStaff(c.staff)) {
              seen[t].add(c.staff.toUpperCase().replace(/\s+/g, ' '));
              res.aAttribuer.push({ room: r.label, demi: dm, label: c.staff, type: t });
            } else seen[t].add('#' + c.staff);
          } else seen[t].add('?' + r.id + dm);
        });
      }),
    );
    (['iade', 'mar'] as const).forEach((t) => {
      res[t].besoin = seen[t].size;
      res[t].nommes = [...seen[t]].filter((x) => x.startsWith('#')).length;
    });
    return res;
  }

  /** Message d'erreur d'un échange proposé, ou null s'il est possible. */
  function exchangeError(
    role: TypePersonnel,
    from: string,
    dFrom: IsoDate,
    cFrom: string,
    to: string,
    dTo: IsoDate,
    cTo: string,
  ): string | null {
    if (!from || !to || !dFrom || !dTo || !cFrom || !cTo)
      return 'Renseignez les deux personnes, les deux dates et les deux créneaux.';
    if (from === to) return 'Choisissez un collègue différent.';
    const same = dFrom === dTo;
    if (same && cFrom === cTo) return "Même jour et même créneau : il n'y a rien à échanger.";
    for (const [n, d] of [
      [from, dFrom],
      [from, dTo],
      [to, dFrom],
      [to, dTo],
    ] as const) {
      const abs = leaveAt(n, d);
      if (abs) return `${n} est absent(e) le ${formatDateFr(d)} (${abs}).`;
      if (exchangeOn(n, d, true)) return `${n} a déjà un échange le ${formatDateFr(d)}.`;
    }
    if (role === 'iade') {
      for (const d of [dFrom, dTo]) {
        if (!dk(d)) return `Le ${formatDateFr(d)} est un week-end : pas de planning IADE.`;
        if (ferieName(d)) return `Le ${formatDateFr(d)} est férié : pas de programme au bloc.`;
      }
      const a = iadeScheduledCode(from, dFrom);
      const b = iadeScheduledCode(to, dTo);
      if (!a) return `${from} ne travaille pas le ${formatDateFr(dFrom)}.`;
      if (a !== cFrom) return `Le ${formatDateFr(dFrom)}, ${from} est prévu(e) en ${a}, pas en ${cFrom}.`;
      if (!b) return `${to} ne travaille pas le ${formatDateFr(dTo)}.`;
      if (b !== cTo) return `Le ${formatDateFr(dTo)}, ${to} est prévu(e) en ${b}, pas en ${cTo}.`;
      if (!same) {
        if (iadeScheduledCode(from, dTo))
          return `${from} travaille déjà le ${formatDateFr(dTo)} : il ne peut pas prendre le créneau de ${to} ce jour-là.`;
        if (iadeScheduledCode(to, dFrom))
          return `${to} travaille déjà le ${formatDateFr(dFrom)} : il ne peut pas prendre le créneau de ${from} ce jour-là.`;
      }
    } else {
      const holds = (n: string, d: IsoDate, k: string) =>
        k === 'salle' || (etat.marExtra[d] as Record<string, unknown> | undefined)?.[k] === n;
      if (!holds(from, dFrom, cFrom))
        return `${from} n'est pas affecté(e) en ${slotLabel('mar', cFrom)} le ${formatDateFr(dFrom)}.`;
      if (!holds(to, dTo, cTo))
        return `${to} n'est pas affecté(e) en ${slotLabel('mar', cTo)} le ${formatDateFr(dTo)}.`;
    }
    return null;
  }

  // ===================== BILAN DE L'ANNEE ET VOLANT DE REMPLACEMENT =====================

  /** Bilan d'une année : postes sans IADE, horaires à adapter, 16H tenus jusqu'à 18 h, besoin par mois. */
  function roulYearStats(year: number) {
    const out = {
      vide: 0,
      adapt: 0,
      sup: 0,
      rel: 0,
      months: Array.from({ length: 12 }, () => ({ n: 0, h: 0 })),
    };
    const d = parseIsoDate(year + '-01-01');
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    for (; d.getFullYear() <= year; d.setDate(d.getDate() + 7)) {
      const w = autoIadeWeek(toIso(d));
      Object.keys(w).forEach((iso) => {
        if (Number(iso.slice(0, 4)) !== year) return;
        const r = w[iso]!;
        const mo = out.months[Number(iso.slice(5, 7)) - 1]!;
        out.vide += r.unfilled.length;
        out.adapt += Object.keys(r.warn).length;
        out.sup += Object.keys(r.sup || {}).length;
        out.rel += Object.keys(r.rel || {}).length;
        mo.n += r.unfilled.length;
        mo.h += r.unfH || 0;
      });
    }
    return out;
  }

  /**
   * Volant de remplacement, réservé aux lundis et mardis. Priorité 1 : poste sans IADE. Priorité 2 : aucune marge
   * (tous les IADE présents sont déjà en salle). Priorité 3 : seul un horaire court reste libre.
   */
  function volantDay(iso: IsoDate) {
    const key = dk(iso);
    if (!key || iso < AUTO_IADE_START) return null;
    const r = autoIadeDay(iso);
    if (!(Object.keys(r.map).length + r.unfilled.length)) return null;
    const inRoom = new Set(Object.values(r.map).concat(Object.values(r.rel || {})));
    const libres = Object.keys(r.codes).filter(
      (n) => !inRoom.has(n) && !IADES.find((p) => p.name === n)?.flexRepos,
    );
    const lm = key === 'lundi' || key === 'mardi';
    const longs = libres.filter((n) => codeClass(r.codes[n]) === 'L').length;
    const prio = !lm ? 0 : r.unfilled.length ? 1 : !libres.length ? 2 : longs ? 0 : 3;
    return { iso, key, lm, unf: r.unfilled.length, unfH: r.unfH || 0, libres: libres.length, prio };
  }

  function volantPlan(year: number) {
    const out = {
      p1: [] as IsoDate[],
      p2: [] as IsoDate[],
      p3: [] as IsoDate[],
      months: Array.from({ length: 12 }, () => ({ p1: 0, p2: 0, p3: 0, h1: 0, hors: 0 })),
    };
    for (const d = parseIsoDate(year + '-01-01'); d.getFullYear() === year; d.setDate(d.getDate() + 1)) {
      const v = volantDay(toIso(d));
      if (!v) continue;
      const mo = out.months[d.getMonth()]!;
      if (v.prio === 1) {
        mo.p1++;
        mo.h1 += v.unfH;
        out.p1.push(v.iso);
      } else if (v.prio === 2) {
        mo.p2++;
        out.p2.push(v.iso);
      } else if (v.prio === 3) {
        mo.p3++;
        out.p3.push(v.iso);
      } else if (!v.lm && v.unf) mo.hors += v.unf;
    }
    return out;
  }

  // ===================== PLANNING REEL ET FICHE HORAIRE =====================

  /** Salles tenues par chaque personne ce jour-là, d'après le planning réel. */
  function reelRooms(iso: IsoDate): Record<string, string[]> {
    const deja = cacheSallesReel.get(iso);
    if (deja) return deja;
    const out: Record<string, string[]> = {};
    const day = reelDayDe(etat.reel, iso);
    if (day)
      ROOMS.forEach((r) => {
        const add = (n: string | undefined) => {
          if (n && n !== '—' && !(out[n] || []).includes(r.label)) (out[n] ??= []).push(r.label);
        };
        DEMIS.forEach((dm) => {
          const c = reelCell(etat.reel, reelDemi(etat.reel, iso, day, r.id, dm));
          add(c.staff);
          (c.also || []).forEach((a) => {
            if (!a.abs) add(a.name);
          });
        });
      });
    cacheSallesReel.set(iso, out);
    return out;
  }

  function ficheNameKeys(): [string, string][] {
    const names = [...new Set(IADES.map((p) => p.name).concat(Object.keys(FICHE_HORS)))];
    return names
      .map((n): [string, string] => [ficheNorm(n), n])
      .concat(Object.entries(FICHE_ALIAS))
      .sort((a, b) => b[0].length - a[0].length);
  }

  /** Index de la fiche : heures de fin (`w`) et absences (`x`) lues au tableur, jour par jour. */
  function ficheBuildIdx(): IndexFiche {
    const keys = ficheNameKeys().map(
      ([k, n]) =>
        [
          k,
          n,
          new RegExp(
            '(?:^|[^A-Z])' + k.replace(/[ -]/g, '[ -]?') + '\\s*(\\d{1,2})\\s*H\\s*(\\d{2})?(\\s*SUP)?',
          ),
        ] as const,
    );
    const d: IndexFiche['d'] = {};
    const first: Record<string, IsoDate> = {};
    Object.entries(etat.reelJours).forEach(([iso, rec]) => {
      const w: Record<string, HeureTableur> = {};
      const x: IndexFiche['d'][string]['x'] = {};
      (rec.r || []).forEach((c) => {
        const t = ficheNorm(c[3]);
        if (!t) return;
        keys.forEach(([, n, re]) => {
          const m = re.exec(t);
          if (m && !w[n]) w[n] = { hh: Number(m[1]), mm: m[2] ? Number(m[2]) : null, sup: !!m[3] };
        });
      });
      Object.entries(rec.x || {}).forEach(([cat, arr]) =>
        (arr || []).forEach((txt) => {
          const t = ficheNorm(txt);
          const hit = keys.find(([k]) => t.indexOf(k) === 0);
          if (!hit) return;
          const n = hit[1];
          const rest = t.slice(hit[0].length).trim();
          const hm = /(\d{1,2})\s*H\s*(\d{2})?/.exec(rest);
          // une heure notée dans la colonne arrêt maladie reste un arrêt : la personne n'est pas présente
          let r: { t: string; h?: number; lab?: string } | null = null;
          if (cat === 'OFF') r = { t: 'REPOS' };
          else if (cat === 'REC') {
            const dm = /(\d{1,2}\/\d{1,2})/.exec(rest);
            r =
              hm && !dm
                ? { t: 'REC', h: Number(hm[1]) + (hm[2] ? Number(hm[2]) / 60 : 0) }
                : { t: dm ? 'RECF' : 'REC', lab: dm ? dm[1]! : '' };
          } else if (cat === 'CA') r = /^DC\b/.test(rest) ? { t: 'EF' } : { t: 'CA' };
          else if (cat === 'AM') r = { t: 'AM' };
          else if (cat === 'SS') r = { t: 'SS' };
          else if (cat === 'RF') r = { t: 'RECF', lab: '' }; // 2027 : « Férié posé » ou « Récup férié »
          if (r && (!x[n] || x[n].t === 'REPOS')) x[n] = r;
        }),
      );
      // Nom collé à un autre dans le tableur : repris du rangement par salle
      const day = reelDayDe(etat.reel, iso);
      const known = (n: string) => keys.some((k) => k[1] === n);
      if (day)
        Object.values(day).forEach((v) => {
          const c = reelCell(etat.reel, v);
          [{ name: c.staff, hor: c.hor }].concat((c.also || []).filter((a) => !a.abs)).forEach((a) => {
            if (!a.name || w[a.name] || !known(a.name)) return;
            const hm = /^(\d{1,2})\s*H\s*(\d{2})?$/i.exec(String(a.hor || '').trim());
            if (hm && Number(hm[1]) >= 11)
              w[a.name] = { hh: Number(hm[1]), mm: hm[2] ? Number(hm[2]) : null, sup: false };
            else if (/^MAT/i.test(a.hor || '')) w[a.name] = { hh: 14, mm: null, sup: false };
          });
        });
      d[iso] = { w, x };
      Object.keys(w)
        .concat(Object.keys(x))
        .forEach((n) => {
          if (!first[n] || iso < first[n]) first[n] = iso;
        });
    });
    return { d, first };
  }

  function index(): IndexFiche {
    return (ficheIdx ??= ficheBuildIdx());
  }

  /** Horaire habituel du même jour : semaine de même parité la plus proche, sinon semaine voisine. */
  function ficheHabit(name: string, iso: IsoDate): number {
    for (const off of [-14, 14, -28, 28, -42, 42, -7, 7, -21, 21, -35, 35]) {
      const r = index().d[toIso(plusJours(iso, off))];
      if (!r) continue;
      const wk = r.w[name];
      if (wk) {
        if (wk.sup) return 0;
        const tm = ficheTimes(wk);
        return (tm.d - tm.a) / 60;
      }
      if (r.x[name] && r.x[name].t === 'REPOS') return 0;
    }
    return 0;
  }

  /** Heures estimées d'un jour d'absence. */
  function ficheEst(name: string, iso: IsoDate): number {
    const p = IADES.find((q) => q.name === name);
    const key = dk(iso);
    if (!key) return 0;
    if (iso < R26R_END) return p && p.flexRepos ? 6.25 : ficheHabit(name, iso);
    return p ? codeHoursOn(p, iso, key) : 0;
  }

  /** Case de la fiche déduite du tableur (avant le 3 janvier 2028) ou du planning du mois (après). */
  function ficheAuto(name: string, iso: IsoDate): CaseFiche {
    const key = dk(iso);
    const fer = ferieName(iso);
    if (iso < R26R_END) {
      if (fer) return key ? { t: 'FERIE', h: ficheEst(name, iso), est: true, lab: fer } : { t: '' };
      const r = index().d[iso];
      if (!r) return { t: '' };
      const wk = r.w[name];
      if (wk) {
        const tm = ficheTimes(wk);
        // dbl : aussi noté en repos ou en absence au tableur
        return {
          t: 'W',
          a: tm.a,
          d: tm.d,
          h: (tm.d - tm.a) / 60,
          sup: wk.sup,
          mtt: wk.mtt,
          dbl: !wk.mtt && r.x[name] ? r.x[name].t : '',
        };
      }
      const x = r.x[name];
      if (!x) return { t: '' };
      if (x.t === 'REPOS' || x.t === 'SS') return { t: x.t, h: 0 };
      if (x.t === 'REC' && x.h) return { t: 'REC', h: x.h };
      return { t: x.t, lab: x.lab, h: ficheEst(name, iso), est: true };
    }
    return options.ficheApresReel ? options.ficheApresReel(name, iso) : { t: '' };
  }

  /** Case de la fiche horaire, corrections des cadres comprises. */
  function ficheDay(name: string, iso: IsoDate): CaseFiche {
    const fin = FICHE_FIN[name];
    const debut = FICHE_DEBUT[name];
    if (fin && iso > fin) return { t: '' };
    if (debut && iso < debut) return { t: '' };
    const e = etat.ficheCorrections[iso + '|' + name];
    if (!e) return ficheAuto(name, iso);
    if (e.t === 'W') return { t: 'W', a: e.a!, d: e.d!, h: (e.d! - e.a!) / 60, edit: true };
    if (e.t === 'X') return { t: '', edit: true };
    const none = e.t === 'REPOS' || e.t === 'SS';
    return {
      t: e.t,
      h: e.h != null ? e.h : none ? 0 : ficheEst(name, iso),
      est: e.h == null && !none,
      edit: true,
    };
  }

  /** Un congé annuel réel ne compte que les jours où la personne aurait travaillé. */
  function reelIsCa(name: string, iso: IsoDate): boolean {
    const c = ficheDay(name, iso);
    return c.t === 'CA' && (c.h || 0) > 0;
  }

  function reelCaDays(person: Pick<Iade, 'name' | 'flexRepos'>, d: IsoDate, f: IsoDate): number {
    let n = 0;
    for (const x = parseIsoDate(d); toIso(x) <= f && reelOn(toIso(x)); x.setDate(x.getDate() + 1))
      if (reelIsCa(person.name, toIso(x))) n++;
    return person.flexRepos ? Math.round((n * 3) / 5) : n;
  }

  /** Bilan réel d'un mois (`m` de 0 à 11) pour une personne, null après le planning réel. */
  function reelMonth(p: Iade, y: number, m: number) {
    const { s, e, si, ei } = monthBounds(y, m);
    if (!reelOn(ei)) return null;
    const first = index().first[p.name];
    const fin = FICHE_FIN[p.name];
    const f = p.flexRepos ? 0.6 : 1;
    const out = {
      worked: 0,
      assimil: 0,
      cp: 0,
      recupFerie: 0,
      recupHS: 0,
      famille: 0,
      formation: 0,
      arret: 0,
      abs: [] as { t: string; debut: IsoDate; fin: IsoDate; jours: number }[],
      due: 0,
    };
    const compteur: Record<string, 'cp' | 'recupFerie' | 'recupHS' | 'famille'> = {
      CA: 'cp',
      RECF: 'recupFerie',
      REC: 'recupHS',
      EF: 'famille',
    };
    let cur: (typeof out.abs)[number] | null = null;
    let wd = 0;
    let wdIn = 0;
    let seen = false;
    for (const d = new Date(s); d <= e; d.setDate(d.getDate() + 1)) {
      const iso = toIso(d);
      if (!dayKeyFromDate(d)) continue;
      if (!ferieName(iso)) {
        wd++;
        if (first && iso >= first && !(fin && iso > fin)) wdIn++;
      }
      const c = ficheDay(p.name, iso);
      let type: string | null = null;
      let n = 0;
      if (c.t && c.t !== 'FERIE') seen = true;
      if (c.t === 'W') {
        out.worked += c.h || 0;
        cur = null;
      } else if (c.t === 'FO') {
        out.worked += c.h || 0;
        out.formation++;
        type = 'FO';
        n = 1;
      } else if (c.t === 'FERIE') out.assimil += (c.h || 0) * f;
      else if (REEL_ASSIM.includes(c.t)) {
        type = c.t;
        if ((c.h || 0) > 0) {
          out.assimil += c.h! * f;
          n = 1;
          out[compteur[c.t]!]++;
        }
      } else if (c.t === 'AM' || c.t === 'SS') {
        type = c.t;
        n = 1;
      }
      if (type) {
        if (cur && cur.t === type) {
          cur.fin = iso;
          cur.jours += n;
        } else {
          cur = { t: type, debut: iso, fin: iso, jours: n };
          out.abs.push(cur);
        }
      }
    }
    if (p.flexRepos) out.cp = Math.round((out.cp * 3) / 5);
    out.abs.forEach((a) => {
      if (a.t === 'AM') {
        a.jours = calDays(a.debut, a.fin);
        out.arret += a.jours;
      } else if (p.flexRepos && a.t === 'CA') a.jours = Math.round((a.jours * 3) / 5);
    });
    out.abs = out.abs.filter((a) => a.jours > 0);
    const full = Math.round(((ficheContrat(p.name, si, p.contrat || 35) * 52) / 12) * 100) / 100;
    if (!seen || !first || first > ei || (fin && fin < si))
      out.due = 0; // aucune mention au planning du mois
    else if ((first > si && first > '2026-01-09') || (fin && fin < ei))
      out.due = wd ? r2((full * wdIn) / wd) : 0; // arrivée ou départ : prorata
    else out.due = full;
    out.worked = r2(out.worked);
    out.assimil = r2(out.assimil);
    return out;
  }

  /** Fiche horaire du mois (`m` de 0 à 11) : une colonne par IADE, semaines du lundi au dimanche. */
  function ficheData(y: number, m: number) {
    const weeks = ficheWeeks(y, m);
    const real = weeks[0]![0]! < R26R_END;
    const inTeam = (n: string) => IADES.some((p) => p.name === n);
    let people = FICHE_ORDER.filter((n) => inTeam(n) || FICHE_HORS[n]).concat(
      IADES.map((p) => p.name).filter((n) => !FICHE_ORDER.includes(n)),
    );
    if (real)
      people = people.filter((n) =>
        weeks.some((w) =>
          w.some((iso) => {
            const r = index().d[iso];
            return r && (r.w[n] || r.x[n]);
          }),
        ),
      );
    else people = people.filter((n) => inTeam(n) && !iadeHorsMois(n, y, m));
    const cols = people.map((n) => {
      const p = IADES.find((q) => q.name === n);
      const base = p ? p.contrat || 35 : FICHE_HORS[n]!.contrat;
      const wk = weeks.map((days) => {
        const contrat = ficheContrat(n, days[0]!, base);
        const cells = days.map((iso) => ficheDay(n, iso));
        const known = cells.some((c) => c.t);
        const worked = cells.some((c) => c.t === 'W');
        const premier = real ? index().first[n] : undefined;
        const started = !real || !premier || premier <= days[6]!;
        let tot = cells.reduce((s, c) => s + (c.h || 0), 0);
        let neutral = false;
        // semaine entièrement en absence (congé, arrêt, récupération, férié) : comptée au contrat
        if (
          known &&
          !worked &&
          cells.some((c) => c.est && ['CA', 'AM', 'EF', 'REC', 'RECF', 'FERIE', 'FO'].includes(c.t))
        ) {
          tot = contrat;
          neutral = true;
        }
        const fin = FICHE_FIN[n];
        // 2027 : horaires variables non placés, pas d'écart calculé
        const due =
          known && started && !(fin && days[4]! > fin) && (real || !(p && p.flexRepos)) ? contrat : 0;
        return { days, cells, tot: r2(tot), due, ecart: due ? r2(tot - due) : null, neutral };
      });
      return {
        name: n,
        contrat: ficheContrat(n, weeks[0]![0]!, base),
        wk,
        tot: r2(wk.reduce((s, w) => s + (w.due ? w.tot : 0), 0)),
        due: r2(wk.reduce((s, w) => s + w.due, 0)),
        ecart: r2(wk.reduce((s, w) => s + (w.ecart || 0), 0)),
      };
    });
    return { y, m, weeks, cols, real, first: weeks[0]![0]!, last: weeks[weeks.length - 1]![6]! };
  }

  return {
    etat,
    // horaires
    flexCode,
    iadeHorsPeriode,
    iadeHorsMois,
    iadeCodes,
    baseIadeCode,
    plannedIadeCode,
    iadeCode,
    plannedWeekHours,
    iadeScheduledCode,
    codeHoursOn,
    // salles
    getRoomDataForDate,
    getOnLeaveAtDate: leaveAt,
    exchangeOn,
    skillFor,
    staffTypeOfCell: typeDe,
    dayNeeds,
    exchangeError,
    // répartition automatique
    autoIadeDayInputs,
    autoIadeAvailable,
    autoIadeWeek,
    autoIadeDay,
    autoIadeWeekIssues,
    autoIadeStats,
    // repères et remplaçants
    issueDayIndex,
    iadeWeekUnplaced,
    iadeDayStatus,
    restGapHours,
    cellIssues,
    weekLoad,
    suggestReplacements,
    // bilan et volant
    roulYearStats,
    volantDay,
    volantPlan,
    // réel et fiche horaire
    reelDay: (iso: IsoDate | null | undefined) => reelDayDe(etat.reel, iso),
    reelRooms,
    ficheIndex: index,
    ficheHabit,
    ficheEst,
    ficheAuto,
    ficheDay,
    reelIsCa,
    reelCaDays,
    reelMonth,
    ficheData,
  };
}

export type Planning = ReturnType<typeof creerPlanning>;

/** Comparaison de l'année avec les horaires souples et journées partagées, et sans (jours fixes du tableau). */
export function roulSimulate(etat: EtatPlanning, year: number, options: OptionsPlanning = {}) {
  const avec = creerPlanning(etat, { ...options, optimiser: true, partager: true });
  const sans = creerPlanning(etat, { ...options, optimiser: false, partager: false });
  return { year, cur: avec.roulYearStats(year), base: sans.roulYearStats(year), vol: avec.volantPlan(year) };
}

const memeDemande = (r: DemandeAbsence, req: DemandeAbsence) =>
  r === req || (req.id !== undefined && r.id === req.id);

/**
 * Alerte avant validation d'un congé IADE : postes qui resteraient sans IADE (répartition des semaines concernées,
 * avec et sans le congé). La demande est reconnue dans l'état par identité ou par `id`.
 */
export function leaveImpact(etat: EtatPlanning, req: DemandeAbsence) {
  if (req.role !== 'iade' || NON_ABSENCE_TYPES.includes(req.type) || !req.debut || !req.fin) return null;
  if (req.fin < AUTO_IADE_START) return { before: true, list: [], sup: 0 };
  const mondays: IsoDate[] = [];
  const d = parseIsoDate(mondayIsoOf(req.debut < AUTO_IADE_START ? AUTO_IADE_START : req.debut));
  while (toIso(d) <= req.fin && mondays.length < 30) {
    mondays.push(toIso(d));
    d.setDate(d.getDate() + 7);
  }
  const avant = creerPlanning(etat);
  const apres = creerPlanning({
    ...etat,
    leaveRequests: etat.leaveRequests.map((r) =>
      memeDemande(r, req) ? { ...r, status: 'validé' as const } : r,
    ),
  });
  const snap = (P: Planning) => {
    const o: Record<IsoDate, string[]> = {};
    let sup = 0;
    mondays.forEach((mon) => {
      const w = P.autoIadeWeek(mon);
      Object.keys(w).forEach((iso) => {
        o[iso] = w[iso]!.unfilled.slice();
        sup += Object.keys(w[iso]!.sup || {}).length + Object.keys(w[iso]!.warn || {}).length;
      });
    });
    return { o, sup };
  };
  const a = snap(avant);
  const b = snap(apres);
  const list: { iso: IsoDate; label: string; text: string }[] = [];
  Object.keys(b.o)
    .sort()
    .forEach((iso) => {
      const bo = b.o[iso]!;
      const ao = a.o[iso] || [];
      const extra = bo.length - ao.length;
      if (extra <= 0) return;
      const key = dayKeyFromDate(parseIsoDate(iso))!;
      const posts = avant.autoIadeDayInputs(iso, key).posts;
      const fresh = bo.filter((l) => !ao.includes(l));
      fresh
        .concat(bo.filter((l) => !fresh.includes(l)))
        .slice(0, extra)
        .forEach((label) => {
          const post = posts.find((p) => p.label === label);
          const rooms = post ? [...new Set(post.cells.map((c) => c.room))].join(' + ') : label;
          const span = post ? (post.m && post.a ? 'journée' : post.a ? 'après-midi' : 'matin') : '';
          list.push({ iso, label, text: `${volantShort(iso)} — ${rooms}${span ? ' (' + span + ')' : ''}` });
        });
    });
  return { list, sup: b.sup - a.sup, truncated: toIso(d) <= req.fin };
}

/** « lun 04/01 ». */
export function volantShort(iso: IsoDate): string {
  return JOUR_LABELS[dayKeyFromDate(parseIsoDate(iso))!].toLowerCase() + ' ' + formatDateFr(iso).slice(0, 5);
}

export type { Modification };
