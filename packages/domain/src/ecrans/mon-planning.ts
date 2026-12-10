/**
 * « Mon planning » : la semaine de la personne connectée (horaire, absences, fériés, salles et chirurgiens ;
 * vacations pour un MAR). Porté de la fin de js/12-comptes.js (`mpWeekDates`, `mpAssignmentsHtml`,
 * `renderMonPlanningLogin`) et de `ferieStatusIade` (js/02) / `souhaitFor` (js/07), sans le HTML.
 */
import { dayKeyFromDate, parseIsoDate, toIso, type IsoDate } from '../calendrier/dates.js';
import { ferieName } from '../calendrier/feries.js';
import { IADE_TEAM, MAR_TEAM, type Iade } from '../referentiels/equipes.js';
import { JOURS, JOURS_7, type Demi, type Jour } from '../referentiels/gabarit.js';
import { durToHours, horaireInfo, type Horaire } from '../referentiels/horaires.js';
import { MAR_VACATIONS } from '../referentiels/mar.js';
import { ROOMS, type Salle } from '../referentiels/salles.js';
import {
  CHIRURGIENS,
  findChirBySubstring,
  isClosedLabel,
  specialtyById,
  specialtyOfCell,
  type Specialite,
} from '../referentiels/specialites.js';
import { cellHasStaff } from '../planning/cellules.js';
import { DEMIS, SECTEURS, type Planning } from '../planning/moteur.js';
import { REEL_ABS, reelCode, reelOn } from '../planning/reel.js';
import type { Souhait } from '../planning/types.js';

export interface JourSemaine {
  readonly key: Jour;
  readonly iso: IsoDate;
}

/** Les 7 jours (lundi → dimanche) de la semaine de `ref`, décalée de `offset` semaines. */
export function mpWeekDates(ref: IsoDate, offset = 0): JourSemaine[] {
  const r = parseIsoDate(ref);
  const monday = new Date(r);
  monday.setDate(r.getDate() - ((r.getDay() + 6) % 7) + 7 * offset);
  return JOURS_7.map((key, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return { key, iso: toIso(d) };
  });
}

export interface AffectationMp {
  readonly room: Salle;
  readonly chir: string;
  /** « Dr Berges » si le chirurgien est connu, sinon le texte de la case. */
  readonly chirTxt: string;
  readonly demis: Demi[];
  /** « Matin », « Après-midi » ou « Matin + après-midi ». */
  readonly creneau: string;
  readonly specialite: Specialite | null;
  /** Personne remplacée par un échange validé. */
  readonly exFrom: string | undefined;
}

/** Salles tenues par la personne ce jour-là (regroupées par salle et chirurgien), hors week-end, férié et salle fermée. */
export function mpAssignments(P: Planning, name: string, w: JourSemaine): AffectationMp[] {
  if (!(JOURS as readonly Jour[]).includes(w.key) || ferieName(w.iso)) return [];
  const chirurgiens = P.etat.chirurgiens ?? CHIRURGIENS;
  const groups = new Map<string, { room: Salle; chir: string; demis: Demi[]; exFrom: string | undefined }>();
  for (const sec of SECTEURS)
    for (const dm of DEMIS) {
      const data = P.getRoomDataForDate(w.iso, w.key, dm, sec);
      for (const r of ROOMS.filter((x) => x.sector === sec)) {
        const c = data[r.id];
        if (c && cellHasStaff(c, name) && c.chir && !isClosedLabel(c.chir)) {
          const k = r.id + '|' + c.chir;
          if (!groups.has(k)) groups.set(k, { room: r, chir: c.chir, demis: [], exFrom: c.exchangedFrom });
          groups.get(k)!.demis.push(dm);
        }
      }
    }
  return [...groups.values()].map((g) => {
    const specId = specialtyOfCell(g.room.id, g.chir, chirurgiens);
    return {
      ...g,
      chirTxt: findChirBySubstring(g.chir, chirurgiens) ? 'Dr ' + g.chir : g.chir,
      creneau: g.demis.length === 2 ? 'Matin + après-midi' : g.demis[0] === 'matin' ? 'Matin' : 'Après-midi',
      specialite: specId ? (specialtyById(specId) ?? null) : null,
    };
  });
}

export type StatutFerieIade =
  | { readonly type: 'recup'; readonly weekend?: true }
  | { readonly type: 'variable' }
  | { readonly type: 'repos_ferie' };

/** Férié d'un IADE : à récupérer (week-end ou jour de repos habituel), repos variable à confirmer, ou simple repos férié. */
export function ferieStatusIade(person: Pick<Iade, 'repos' | 'flexRepos'>, iso: IsoDate): StatutFerieIade {
  const key = dayKeyFromDate(parseIsoDate(iso));
  if (!key) return { type: 'recup', weekend: true };
  if (person.flexRepos) return { type: 'variable' };
  return person.repos.includes(key) ? { type: 'recup' } : { type: 'repos_ferie' };
}

/** Souhait accepté de la personne ce jour-là. */
export function souhaitFor(souhaits: readonly Souhait[], name: string, iso: IsoDate): Souhait | null {
  return souhaits.find((x) => x.name === name && x.date === iso && x.status === 'accepté') ?? null;
}

/** Contenu d'une journée de « Mon planning » d'un IADE. */
export type ContenuJourIade =
  | { readonly kind: 'ferie'; readonly ferie: string; readonly statut: StatutFerieIade }
  | { readonly kind: 'weekend' }
  /** Planning réel : horaire tenu (arrivée et départ en minutes). */
  | {
      readonly kind: 'reel';
      readonly code: string | null;
      readonly a: number;
      readonly d: number;
      readonly h: number;
      readonly sup: boolean;
      readonly affectations: AffectationMp[];
    }
  | { readonly kind: 'absence'; readonly label: string }
  | { readonly kind: 'repos' }
  | { readonly kind: 'non-renseigne' }
  | { readonly kind: 'cede'; readonly code: string | undefined; readonly with: string }
  | { readonly kind: 'variable'; readonly affectations: AffectationMp[] }
  | {
      readonly kind: 'horaire';
      readonly code: string | undefined;
      readonly info: Horaire | null;
      readonly echange: { readonly type: 'swap' | 'repris'; readonly with: string } | null;
      readonly affectations: AffectationMp[];
    };

export interface JourMp<C> {
  readonly w: JourSemaine;
  readonly contenu: C;
  readonly souhait: Souhait | null;
}

export interface SemaineIade {
  readonly categorie: 'iade';
  readonly jours: JourMp<ContenuJourIade>[];
  /** Heures de la semaine, hors congés. */
  readonly total: number;
  readonly contrat: number;
}

/** Contenu d'une journée de « Mon planning » d'un MAR (plusieurs mentions possibles). */
export interface ContenuJourMar {
  readonly ferie: string | null;
  readonly absence: string | null;
  readonly off: boolean;
  readonly vacations: { readonly label: string; readonly echange: boolean }[];
  readonly affectations: AffectationMp[];
  /** Aucune mention : « Aucune vacation attribuée » (ou « Week-end »). */
  readonly vide: boolean;
}

export interface SemaineMar {
  readonly categorie: 'mar';
  readonly jours: JourMp<ContenuJourMar>[];
}

function jourIade(P: Planning, person: Iade, w: JourSemaine): { c: ContenuJourIade; h: number } {
  const fN = ferieName(w.iso);
  if (fN) return { c: { kind: 'ferie', ferie: fN, statut: ferieStatusIade(person, w.iso) }, h: 0 };
  if (!(JOURS as readonly Jour[]).includes(w.key)) return { c: { kind: 'weekend' }, h: 0 };
  if (reelOn(w.iso)) {
    const c = P.ficheDay(person.name, w.iso);
    if (c.t === 'W')
      return {
        c: {
          kind: 'reel',
          code: reelCode(c),
          a: c.a!,
          d: c.d!,
          h: c.h!,
          sup: !!c.sup,
          affectations: mpAssignments(P, person.name, w),
        },
        h: c.h!,
      };
    const abs = REEL_ABS[c.t];
    if (abs) return { c: { kind: 'absence', label: abs[1] }, h: 0 };
    return { c: c.t === 'REPOS' ? { kind: 'repos' } : { kind: 'non-renseigne' }, h: 0 };
  }
  const leave = P.getOnLeaveAtDate(person.name, w.iso);
  const exw = P.exchangeOn(person.name, w.iso);
  if (exw && exw.type === 'cede') return { c: { kind: 'cede', code: exw.code, with: exw.with }, h: 0 };
  if (leave) return { c: { kind: 'absence', label: leave }, h: 0 };
  if (person.repos.includes(w.key) && !(exw && exw.type === 'repris')) return { c: { kind: 'repos' }, h: 0 };
  if (person.flexRepos)
    return { c: { kind: 'variable', affectations: mpAssignments(P, person.name, w) }, h: 0 };
  const code = P.iadeCode(person.name, w.iso, w.key);
  const info = code ? horaireInfo(code) : null;
  const h = info ? durToHours(info.dur) : 0;
  return {
    c: {
      kind: 'horaire',
      code,
      info,
      echange:
        exw && (exw.type === 'repris' || exw.type === 'swap') ? { type: exw.type, with: exw.with } : null,
      affectations: mpAssignments(P, person.name, w),
    },
    h,
  };
}

/** Semaine d'un IADE de l'équipe, ou null si le nom n'y figure pas. */
export function semaineIade(P: Planning, name: string, jours: readonly JourSemaine[]): SemaineIade | null {
  const person = (P.etat.iadeTeam ?? IADE_TEAM).find((p) => p.name === name);
  if (!person) return null;
  let total = 0;
  const out = jours.map((w) => {
    const { c, h } = jourIade(P, person, w);
    total += h;
    return { w, contenu: c, souhait: souhaitFor(P.etat.souhaits, name, w.iso) };
  });
  return { categorie: 'iade', jours: out, total, contrat: person.contrat };
}

/** Semaine d'un MAR de l'équipe, ou null si le nom n'y figure pas. */
export function semaineMar(P: Planning, name: string, jours: readonly JourSemaine[]): SemaineMar | null {
  if (!(P.etat.marTeam ?? MAR_TEAM).some((m) => m.name === name)) return null;
  return {
    categorie: 'mar',
    jours: jours.map((w) => {
      const extra = P.etat.marExtra[w.iso];
      const ferie = ferieName(w.iso);
      const absence = P.getOnLeaveAtDate(name, w.iso);
      const off = !!extra?.off?.includes(name);
      const vacations = extra
        ? MAR_VACATIONS.filter((v) => extra[v.key] === name).map((v) => ({
            label: v.label,
            echange: !!extra._ex?.[v.key],
          }))
        : [];
      const affectations = mpAssignments(P, name, w);
      const vide = !ferie && !absence && !off && !vacations.length && !affectations.length;
      return {
        w,
        contenu: { ferie, absence, off, vacations, affectations, vide },
        souhait: souhaitFor(P.etat.souhaits, name, w.iso),
      };
    }),
  };
}
