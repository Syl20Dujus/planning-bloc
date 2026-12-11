/**
 * Compteur des heures supplémentaires (temps plein) ou complémentaires (temps partiel) : écritures saisies par les
 * cadres IADE, écritures tirées des demandes validées et du planning, solde de départ, majorations par tranche.
 * Porté de js/06-paie.js (`otDepartHeures`, `isPartTime`, `otPlanningEntries`, `otEntries`, `otCompute`).
 *
 * Majorations : temps plein +25 % pour les 8 premières heures de la semaine, +50 % au-delà ; temps partiel +10 %
 * dans la limite de 10 % de la durée contractuelle hebdomadaire, +25 % au-delà, dans la limite du tiers.
 *
 * Les soldes de départ (« Total restant » du tableau des heures au 30/09/2026) sont des données de paie nominatives :
 * ils sont saisis en base par les cadres, jamais écrits dans le dépôt.
 */
import {
  dayKeyFromDate,
  formatDateFr,
  isoWeekKey,
  mondayIsoOf,
  parseIsoDate,
  type IsoDate,
} from '../calendrier/dates.js';
import { ferieName } from '../calendrier/feries.js';
import { AUTO_FLEX_MAX_DAYS, r2 } from '../planning/algorithmes.js';
import type { Planning } from '../planning/moteur.js';
import type { DemandeAbsence } from '../planning/types.js';
import type { Iade } from '../referentiels/equipes.js';
import { HORAIRES, durToHours } from '../referentiels/horaires.js';

/** Date des soldes de départ : les écritures datées jusqu'à ce jour inclus ne sont plus comptées. */
export const OT_DEPART_DATE: IsoDate = '2026-09-30';

export type GenreEcriture = 'credit' | 'paiement' | 'recup';

/** Écriture saisie par un cadre IADE (`OT_LEDGER`). */
export interface EcritureHeures {
  readonly id: string | number;
  readonly name: string;
  readonly date: IsoDate;
  readonly kind: GenreEcriture;
  readonly heures: number;
  readonly note?: string | undefined;
}

/** Écriture comptée : saisie, tirée d'une demande ou du planning, ou solde de départ. */
export interface EcritureComptee {
  readonly id: string | number;
  readonly name: string;
  readonly date: IsoDate;
  readonly kind: GenreEcriture | 'depart';
  readonly heures: number;
  readonly note?: string | undefined;
  /** Écriture automatique : ne se supprime pas à la main. */
  readonly fromRequest?: true;
  readonly fromPlanning?: true;
}

export interface TrancheMajoration {
  readonly taux: number;
  readonly h: number;
  readonly dette?: true;
}

export interface LigneCompteur {
  readonly e: EcritureComptee;
  readonly detail: string;
  readonly split?: readonly TrancheMajoration[];
  /** Heures majorées gagnées (positif) ou consommées (négatif). */
  readonly valorise: number;
}

export interface CompteurHeures {
  readonly soldeReel: number;
  readonly soldeValorise: number;
  readonly payeesAnnee: number;
  readonly recupAnnee: number;
  readonly lines: readonly LigneCompteur[];
  readonly warnings: readonly string[];
  readonly partTime: boolean;
  /** Reste par majoration (« 25 », « 50 »…), solde de départ (« dep ») et heures dues (« du »). */
  readonly parTaux: Readonly<Record<string, number>>;
}

export const OT_KIND_LABEL: Readonly<Record<EcritureComptee['kind'], string>> = {
  credit: 'Heures en plus',
  paiement: 'Payées par la comptabilité',
  recup: 'Récupérées en repos',
  depart: 'Solde de départ',
};

export type PersonneHeures = Pick<Iade, 'name' | 'contrat'> & Partial<Pick<Iade, 'flexRepos'>>;

export function isPartTime(p: Pick<Iade, 'contrat'>): boolean {
  return (p.contrat || 35) < 35;
}

/** « +12:30 » → 12.5, « -0:45 » → -0.75 ; null si le solde est absent ou mal écrit. */
export function lireSoldeDepart(v: string | undefined): number | null {
  if (v === undefined) return null;
  const m = /^([+-])?(\d+):(\d{2})$/.exec(v);
  if (!m) return null;
  return r2((m[1] === '-' ? -1 : 1) * (Number(m[2]) + Number(m[3]) / 60));
}

/**
 * Écritures tirées du planning : IADE programmé à la main un jour de repos de son roulement (ou, sans repos fixe,
 * au-delà de ses jours hebdomadaires). Durée = horaire du poste tenu ; l'écriture suit le planning.
 */
export function otPlanningEntries(
  P: Pick<Planning, 'etat' | 'issueDayIndex' | 'getOnLeaveAtDate' | 'iadeCode' | 'iadeWeekUnplaced'>,
  p: Iade,
): EcritureComptee[] {
  const name = p.name;
  const dates = [
    ...new Set(P.etat.overrides.filter((o) => o.once && o.staff === name).map((o) => o.effectiveFrom)),
  ].sort();
  const out: EcritureComptee[] = [];
  const flexWeeks: Record<IsoDate, IsoDate[]> = {};
  const add = (iso: IsoDate) => {
    const idx = P.issueDayIndex(iso)[name];
    if (!idx) return;
    const code = idx.m && idx.a ? '18H' : idx.a ? '11H45' : '14H';
    const rooms = [...new Set(idx.rm.matin.concat(idx.rm.apresmidi))].join(', ');
    out.push({
      id: 'plan-' + iso,
      name,
      date: iso,
      kind: 'credit',
      heures: r2(durToHours(HORAIRES.find((h) => h.code === code)?.dur)),
      note: `Automatique — programmé hors roulement (${rooms}, horaire ${code})`,
      fromRequest: true,
      fromPlanning: true,
    });
  };
  for (const iso of dates) {
    const key = dayKeyFromDate(parseIsoDate(iso));
    if (!key || ferieName(iso) || P.getOnLeaveAtDate(name, iso) || !P.issueDayIndex(iso)[name]) continue;
    if (p.flexRepos) {
      (flexWeeks[mondayIsoOf(iso)] ??= []).push(iso);
      continue;
    }
    const code = P.iadeCode(name, iso, key);
    if (!(code && HORAIRES.some((h) => h.code === code))) add(iso);
  }
  for (const [mon, isos] of Object.entries(flexWeeks)) {
    const excess = P.iadeWeekUnplaced(p, mon).flexPlaced - AUTO_FLEX_MAX_DAYS;
    if (excess > 0) isos.slice(-excess).forEach(add);
  }
  return out;
}

/** Écritures d'une personne : saisies, tirées des demandes validées (capitalisation, récupération) et du planning. */
export function otEntries(
  ecritures: readonly EcritureHeures[],
  demandes: readonly DemandeAbsence[],
  planning: readonly EcritureComptee[],
  name: string,
): EcritureComptee[] {
  const fromReq: EcritureComptee[] = demandes
    .filter(
      (r) =>
        r.role === 'iade' &&
        r.name === name &&
        r.status === 'validé' &&
        (r.heures ?? 0) > 0 &&
        (r.type === 'Capitalisation heures en plus' || r.type === 'Récupération heures supplémentaires'),
    )
    .map((r) => ({
      id: 'req-' + r.id,
      name,
      date: r.debut,
      kind: r.type === 'Capitalisation heures en plus' ? 'credit' : 'recup',
      heures: Number(r.heures),
      note: 'Demande validée',
      fromRequest: true,
    }));
  return [...ecritures.filter((e) => e.name === name), ...fromReq, ...planning].sort((a, b) =>
    a.date < b.date ? -1 : a.date > b.date ? 1 : String(a.id) < String(b.id) ? -1 : 1,
  );
}

interface Tranche {
  taux: number;
  reel: number;
  date: IsoDate;
  depart?: true;
}

const pct = (t: number) => Math.round(t * 100);

/**
 * Solde du compteur jusqu'à `untilIso` (tout l'historique sinon). Le solde de départ remplace ce qui précède sa date ;
 * négatif, il est comblé en premier par les heures faites en plus. `annee` : année des totaux payés et récupérés.
 */
export function otCompute(
  person: PersonneHeures,
  entrees: readonly EcritureComptee[],
  soldeDepart: string | undefined,
  annee: number,
  untilIso?: IsoDate,
): CompteurHeures {
  const dep = !untilIso || untilIso >= OT_DEPART_DATE ? lireSoldeDepart(soldeDepart) : null;
  const entries = entrees.filter(
    (e) => (!untilIso || e.date <= untilIso) && (dep === null || e.date > OT_DEPART_DATE),
  );
  const pt = isPartTime(person);
  const c = person.contrat || 35;
  const bands = pt
    ? [
        { upto: c * 0.1, taux: 0.1 },
        { upto: Infinity, taux: 0.25 },
      ]
    : [
        { upto: 8, taux: 0.25 },
        { upto: Infinity, taux: 0.5 },
      ];
  const weekUsed: Record<string, number> = {};
  const tranches: Tranche[] = [];
  const lines: LigneCompteur[] = [];
  const warnings: string[] = [];
  let dette = 0;
  if (dep !== null) {
    if (dep > 0) tranches.push({ taux: 0, reel: dep, date: OT_DEPART_DATE, depart: true });
    else dette = -dep;
    lines.push({
      e: {
        id: 'depart',
        name: person.name,
        date: OT_DEPART_DATE,
        kind: 'depart',
        heures: dep,
        note: 'Total restant du tableau des heures (' + soldeDepart + ')',
        fromRequest: true,
      },
      detail: 'Solde de départ au ' + formatDateFr(OT_DEPART_DATE),
      valorise: dep,
    });
  }
  for (const e of entries) {
    if (e.kind === 'credit') {
      const wk = isoWeekKey(e.date);
      let used = weekUsed[wk] || 0;
      let rest = e.heures;
      const detail: string[] = [];
      const split: TrancheMajoration[] = [];
      if (dette > 1e-9) {
        const t = Math.min(dette, rest);
        dette -= t;
        rest -= t;
        detail.push(`${r2(t)} h comblent le solde négatif`);
        split.push({ taux: 0, h: t, dette: true });
      }
      for (const b of bands) {
        if (rest <= 0) continue;
        const take = Math.min(rest, Math.max(0, b.upto - used));
        if (take > 0) {
          tranches.push({ taux: b.taux, reel: take, date: e.date });
          split.push({ taux: b.taux, h: take });
          detail.push(`${r2(take)} h à +${pct(b.taux)}%`);
          used += take;
          rest -= take;
        }
      }
      weekUsed[wk] = used;
      if (pt && used > c / 3 + 1e-9)
        warnings.push(
          `Semaine du ${formatDateFr(e.date)} : ${r2(used)} h complémentaires, au-delà de la limite du tiers de la durée contractuelle (${r2(c / 3)} h).`,
        );
      lines.push({
        e,
        detail: detail.join(' + '),
        split,
        valorise: r2(split.reduce((s, t) => s + t.h * (1 + t.taux), 0)),
      });
    } else if (e.kind === 'paiement') {
      let rest = e.heures;
      let val = 0;
      const detail: string[] = [];
      for (const t of tranches) {
        if (rest <= 1e-9 || t.reel <= 1e-9) continue;
        const take = Math.min(rest, t.reel);
        t.reel -= take;
        rest -= take;
        val += take * (1 + t.taux);
        detail.push(`${r2(take)} h à +${pct(t.taux)}%`);
      }
      if (rest > 1e-9)
        warnings.push(
          `Paiement du ${formatDateFr(e.date)} : ${r2(rest)} h payées de plus que le solde disponible.`,
        );
      lines.push({ e, detail: detail.join(' + ') || '—', valorise: -r2(val) });
    } else {
      // récupération : heures majorées
      let rest = e.heures;
      const detail: string[] = [];
      for (const t of tranches) {
        if (rest <= 1e-9 || t.reel <= 1e-9) continue;
        const takeVal = Math.min(rest, t.reel * (1 + t.taux));
        t.reel -= takeVal / (1 + t.taux);
        rest -= takeVal;
        detail.push(`${r2(takeVal)} h sur tranche +${pct(t.taux)}%`);
      }
      if (rest > 1e-9)
        warnings.push(
          `Récupération du ${formatDateFr(e.date)} : ${r2(rest)} h récupérées de plus que le solde disponible.`,
        );
      lines.push({ e, detail: detail.join(' + ') || '—', valorise: -r2(e.heures - rest) });
    }
  }
  const year = String(annee);
  const parTaux: Record<string, number> = {};
  for (const t of tranches)
    if (t.reel > 1e-9) {
      const k = t.depart ? 'dep' : String(pct(t.taux));
      parTaux[k] = r2((parTaux[k] || 0) + t.reel);
    }
  if (dette > 1e-9) parTaux.du = r2(dette);
  const total = (kind: GenreEcriture) =>
    r2(entries.filter((e) => e.kind === kind && e.date.startsWith(year)).reduce((s, e) => s + e.heures, 0));
  return {
    soldeReel: r2(tranches.reduce((s, t) => s + t.reel, 0) - dette),
    soldeValorise: r2(tranches.reduce((s, t) => s + t.reel * (1 + t.taux), 0) - dette),
    payeesAnnee: total('paiement'),
    recupAnnee: total('recup'),
    lines,
    warnings,
    partTime: pt,
    parTaux,
  };
}
