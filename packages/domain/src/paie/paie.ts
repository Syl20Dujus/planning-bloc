/**
 * Paie des IADE : heures du mois (prévues, dues, assimilées), résumé mensuel, absences datées, relevé jour par jour,
 * clôture des mois, régularisations des mois clôturés, visas des relevés et export CSV. Porté de js/06-paie.js
 * (`plannedMonthHours`, `dueMonthHours`, `assimilatedMonthHours`, `iadeMonthSummary`, `paieAbsences`, `paieLive`,
 * `paieRow`, `paieReguls`, `paieClose`, `paieReopen`, `paieSetVisa`, `releveDays`, `buildComptaCsv`), sans l'affichage.
 *
 * `creerPaie(P, paie, options)` regroupe ces fonctions autour d'un planning daté et des données de paie, comme
 * `creerPlanning` : rien n'est modifié, les actions rendent de nouvelles données. L'horloge est passée en option.
 */
import {
  calDays,
  dayKeyFromDate,
  formatDateFr,
  monthBounds,
  parseIsoDate,
  toIso,
  type IsoDate,
} from '../calendrier/dates.js';
import { feriesOfYear, ferieName } from '../calendrier/feries.js';
import { countJoursOuvres } from '../demandes/conges.js';
import { ferieStatusIade } from '../ecrans/mon-planning.js';
import { moisLabel, paieYm } from '../ecrans/planning-mois.js';
import { r2 } from '../planning/algorithmes.js';
import type { Planning } from '../planning/moteur.js';
import type { LigneJournal } from '../planning/modifications.js';
import { REEL_ABS, REEL_ASSIM, reelCode, reelHm, reelOn } from '../planning/reel.js';
import type { DemandeAbsence } from '../planning/types.js';
import { IADE_TEAM, ROUL_ADJ_START, type Iade } from '../referentiels/equipes.js';
import { HORAIRES, durToHours, fmtHours } from '../referentiels/horaires.js';
import { ancienneteAnnees, effectiveEntree, primeAnciennete, type PersonneAnciennete } from './anciennete.js';
import {
  isPartTime,
  otCompute,
  otEntries,
  otPlanningEntries,
  type CompteurHeures,
  type EcritureHeures,
} from './heures.js';

export type PersonnePaie = Iade & Pick<PersonneAnciennete, 'anciennetePrecedente'>;

/** Rubriques transmises à la comptabilité, comparées pour les régularisations. */
export const PAIE_FIELDS = [
  { k: 'worked', label: 'Heures travaillées', u: 'h' },
  { k: 'assimil', label: 'Heures assimilées (congés, fériés)', u: 'h' },
  { k: 'hPlus', label: 'Heures en plus', u: 'h' },
  { k: 'aPayer', label: 'Heures sup./compl. à payer', u: 'h' },
  { k: 'cp', label: 'Congés payés', u: 'j' },
  { k: 'recupFerie', label: 'Récup. jour férié', u: 'j' },
  { k: 'recupHS', label: 'Récup. heures', u: 'j' },
  { k: 'famille', label: 'Événement familial', u: 'j' },
  { k: 'formation', label: 'Formation', u: 'j' },
  { k: 'arret', label: 'Arrêt de travail', u: 'j' },
] as const;
export type CleRubrique = (typeof PAIE_FIELDS)[number]['k'];

/** Heures payées sans être travaillées : congés payés, récupérations, événement familial. */
export const ASSIMILATED_TYPES: readonly string[] = [
  'Congé annuel',
  'Récupération jour férié',
  'Récupération heures supplémentaires',
  'Récupération heures en moins (journée)',
  'Congé événement familial',
];

export interface AbsencePaie {
  readonly type: string;
  readonly debut: IsoDate;
  readonly fin: IsoDate;
  readonly jours: number;
}

export interface JourReleve {
  readonly iso: IsoDate;
  readonly jour: string;
  readonly horaire: string;
  readonly h: number;
  readonly mention: string;
}

/** Chiffres d'un IADE pour un mois (calculés, ou figés à la clôture). */
export interface LignePaie {
  readonly name: string;
  readonly contrat: number;
  readonly due: number;
  readonly worked: number | null;
  readonly assimil: number;
  readonly ecart: number | null;
  readonly cumul: number | null;
  readonly hPlus: number;
  readonly aPayer: number;
  readonly aPayerMaj: number;
  readonly reste: string;
  readonly cp: number;
  readonly recupFerie: number;
  readonly recupHS: number;
  readonly famille: number;
  readonly formation: number;
  readonly arret: number;
  readonly absences: readonly AbsencePaie[];
  /** Relevé jour par jour, figé à la clôture. */
  readonly days?: readonly JourReleve[];
}

export type BasePaie = { readonly [K in CleRubrique]?: number | null };

export interface Regularisation {
  readonly ym: string;
  readonly name: string;
  readonly k: CleRubrique;
  readonly label: string;
  readonly u: 'h' | 'j';
  readonly from: number;
  readonly to: number;
  readonly delta: number;
}

export interface Cloture {
  /** Horodatage ISO de la clôture. */
  readonly at: string;
  readonly by: string;
  readonly snap: Readonly<Record<string, LignePaie>>;
  /** Valeurs transmises, mises à jour quand une clôture suivante reprend leurs régularisations. */
  readonly base: Readonly<Record<string, BasePaie>>;
  readonly reguls: readonly Regularisation[];
}

/** Données de paie enregistrées (hors corrections de fiche, gardées avec le planning). */
export interface DonneesPaie {
  readonly ecritures: readonly EcritureHeures[];
  /** Solde de départ au 30/09/2026 par personne, « +12:30 » / « -0:45 ». */
  readonly soldesDepart: Readonly<Record<string, string>>;
  readonly clotures: Readonly<Record<string, Cloture>>;
  readonly visas: Readonly<Record<string, Readonly<Record<string, IsoDate>>>>;
}

export const PAIE_VIDE: DonneesPaie = { ecritures: [], soldesDepart: {}, clotures: {}, visas: {} };

export class PaieImpossible extends Error {}

export interface OptionsPaie {
  /** IADE avec date d'entrée et reprise d'ancienneté ; par défaut l'équipe du planning. */
  readonly equipe?: readonly PersonnePaie[];
  readonly maintenant: Date;
}

/** Heures à faire : contrat hebdomadaire × 52 / 12, identique chaque mois (35 h → 151,67 h). */
export function dueMonthHours(person: Pick<Iade, 'contrat'>): number {
  return Math.round((((person.contrat || 35) * 52) / 12) * 100) / 100;
}

/** Jours fériés à récupérer sur l'année (week-end ou repos habituel) : acquis à la date, à venir, pris, solde. */
export function ferieRecupYear(
  person: Pick<Iade, 'name' | 'repos'> & Partial<Pick<Iade, 'flexRepos'>>,
  demandes: readonly DemandeAbsence[],
  year: number,
  ref: Date,
): { acquis: number; avenir: number; pris: number; solde: number } {
  let acquis = 0;
  let avenir = 0;
  for (const iso of Object.keys(feriesOfYear(year)))
    if (ferieStatusIade(person, iso).type === 'recup') {
      if (parseIsoDate(iso) <= ref) acquis++;
      else avenir++;
    }
  let pris = 0;
  for (const r of demandes)
    if (
      r.role === 'iade' &&
      r.name === person.name &&
      r.type === 'Récupération jour férié' &&
      r.status === 'validé'
    ) {
      const d = r.debut > year + '-01-01' ? r.debut : year + '-01-01';
      const f = r.fin < year + '-12-31' ? r.fin : year + '-12-31';
      if (d <= f) pris += countJoursOuvres(person, d, f);
    }
  return { acquis, avenir, pris, solde: acquis - pris };
}

/** Première année suivie par l'application : aucun férié n'est reporté depuis une année antérieure. */
export const FERIE_SUIVI_DEPUIS = 2026;

/**
 * Récupérations de jours fériés à la date `ref`, report compris. `ferieRecupYear` (ancienne appli) repart de zéro
 * chaque 1er janvier : un férié de décembre récupéré en janvier restait dû en décembre et creusait l'année suivante.
 * Ici le solde positif de l'année précédente est reporté (un an au plus) et les récupérations le soldent d'abord.
 */
export function ferieRecupSolde(
  person: Pick<Iade, 'name' | 'repos'> & Partial<Pick<Iade, 'flexRepos'>>,
  demandes: readonly DemandeAbsence[],
  ref: Date,
): { acquis: number; avenir: number; pris: number; report: number; solde: number } {
  const y = ref.getFullYear();
  const annee = ferieRecupYear(person, demandes, y, ref);
  const report =
    y - 1 >= FERIE_SUIVI_DEPUIS
      ? Math.max(0, ferieRecupYear(person, demandes, y - 1, new Date(y - 1, 11, 31)).solde)
      : 0;
  return { ...annee, report, solde: report + annee.solde };
}

export function paieFmtVal(v: number, u: string): string {
  return u === 'h'
    ? v
      ? fmtHours(Math.abs(v))
      : '0h'
    : String(Math.abs(v)).replace('.', ',') + (u ? ' ' + u : '');
}

export function paieRegulText(r: Regularisation): string {
  return `${moisLabel(r.ym)} — ${r.name} — ${r.label} : ${paieFmtVal(r.from, r.u)} → ${paieFmtVal(r.to, r.u)} (${r.delta > 0 ? '+' : '−'}${paieFmtVal(r.delta, r.u)})`;
}

const heuresCode = (code: string | null | undefined) =>
  durToHours(HORAIRES.find((x) => x.code === code)?.dur);

export const ENTETE_CSV_PAIE: readonly string[] = [
  'IADE',
  'Heures à faire (mensualisées)',
  'Heures travaillées',
  'Heures assimilées (congés, fériés)',
  'Écart du mois',
  'Écart cumulé depuis janvier',
  'dont heures en plus',
  'Heures sup./compl. à payer (réelles)',
  'Équivalent majoré',
  'Détail par majoration',
  'Congés payés (j ouvrés)',
  'Récup. jour férié (j)',
  'Récup. heures (j)',
  'Événement familial (j)',
  'Formation (j)',
  'Total absences et congés (j)',
  'Arrêt de travail (j calendaires)',
  'Relevé visé par le salarié',
];

export function creerPaie(P: Planning, paie: DonneesPaie, options: OptionsPaie) {
  const equipe: readonly PersonnePaie[] = options.equipe ?? P.etat.iadeTeam ?? IADE_TEAM;
  const maintenant = options.maintenant;
  const demandes = (): readonly DemandeAbsence[] => P.etat.leaveRequests;
  const cacheOt = new Map<string, CompteurHeures>();

  function ot(p: PersonnePaie, untilIso?: IsoDate): CompteurHeures {
    const k = p.name + '|' + (untilIso ?? '');
    let r = cacheOt.get(k);
    if (!r) {
      const entrees = otEntries(paie.ecritures, demandes(), otPlanningEntries(P, p), p.name);
      r = otCompute(p, entrees, paie.soldesDepart[p.name], maintenant.getFullYear(), untilIso);
      cacheOt.set(k, r);
    }
    return r;
  }

  /** Heures prévues au roulement sur le mois (hors fériés et absences validées, formation comprise). */
  function plannedMonthHours(person: Iade, y: number, m: number): number | null {
    if (person.flexRepos) return null;
    const { s, e } = monthBounds(y, m);
    let h = 0;
    for (const d = new Date(s); d <= e; d.setDate(d.getDate() + 1)) {
      const iso = toIso(d);
      const key = dayKeyFromDate(d);
      const abs = P.getOnLeaveAtDate(person.name, iso);
      if (key && !ferieName(iso) && (!abs || abs === 'Formation'))
        h += heuresCode(P.iadeCode(person.name, iso, key));
    }
    return r2(h);
  }

  /** Heures assimilées : absences payées et fériés chômés tombant un jour normalement travaillé. */
  function assimilatedMonthHours(person: Iade, y: number, m: number): number {
    const { s, e } = monthBounds(y, m);
    let h = 0;
    for (const d = new Date(s); d <= e; d.setDate(d.getDate() + 1)) {
      const iso = toIso(d);
      const key = dayKeyFromDate(d);
      if (!key) continue;
      if (ferieName(iso)) {
        if (ferieStatusIade(person, iso).type === 'repos_ferie') h += P.codeHoursOn(person, iso, key);
      } else {
        const abs = P.getOnLeaveAtDate(person.name, iso);
        if (abs && ASSIMILATED_TYPES.includes(abs) && (person.flexRepos || !person.repos.includes(key)))
          h += P.codeHoursOn(person, iso, key);
      }
    }
    return r2(h);
  }

  function iadeMonthSummary(p: PersonnePaie, y: number, m: number) {
    const { si, ei, e } = monthBounds(y, m);
    const all = ot(p);
    const inMonth = (d: IsoDate) => d >= si && d <= ei;
    const sumBy = (kind: string, fn: (l: (typeof all.lines)[number]) => number) =>
      r2(all.lines.filter((l) => l.e.kind === kind && inMonth(l.e.date)).reduce((s, l) => s + fn(l), 0));
    const taux: Record<string, number> = {};
    for (const l of all.lines)
      if (l.e.kind === 'credit' && inMonth(l.e.date))
        for (const t of l.split ?? [])
          if (!t.dette) {
            const k = String(Math.round(t.taux * 100));
            taux[k] = r2((taux[k] || 0) + t.h);
          }
    const reqs = demandes().filter((r) => r.role === 'iade' && r.name === p.name && r.status === 'validé');
    const jo = (d: IsoDate, f: IsoDate) => countJoursOuvres(p, d, f);
    const days = (type: string, counter: (d: IsoDate, f: IsoDate) => number) =>
      reqs
        .filter((r) => r.type === type)
        .reduce((s, r) => {
          const d = r.debut > si ? r.debut : si;
          const f = r.fin < ei ? r.fin : ei;
          return s + (d <= f ? counter(d, f) : 0);
        }, 0);
    const fin = ot(p, ei);
    const rfAcq = Object.keys(feriesOfYear(y)).filter(
      (iso) => iso >= si && iso <= ei && ferieStatusIade(p, iso).type === 'recup',
    ).length;
    const entree = effectiveEntree(p);
    const anc = entree ? ancienneteAnnees(entree, e) : 0;
    const rm = P.reelMonth(p, y, m);
    const base = {
      contrat: p.contrat,
      planned: plannedMonthHours(p, y, m),
      due: dueMonthHours(p),
      assimil: assimilatedMonthHours(p, y, m),
      hPlus: sumBy('credit', (l) => l.e.heures),
      hPlusMaj: sumBy('credit', (l) => l.valorise),
      taux,
      hPayees: sumBy('paiement', (l) => l.e.heures),
      hPayeesMaj: -sumBy('paiement', (l) => l.valorise),
      hRecup: sumBy('recup', (l) => l.e.heures),
      soldeFin: fin.soldeReel,
      soldeFinMaj: fin.soldeValorise,
      resteParTaux: fin.parTaux,
      partTime: isPartTime(p),
      cp: days('Congé annuel', jo),
      recupFerie: days('Récupération jour férié', jo),
      rfAcq,
      recupHS:
        days('Récupération heures supplémentaires', jo) + days('Récupération heures en moins (journée)', jo),
      arret: days('Arrêt maladie', calDays),
      famille: days('Congé événement familial', jo),
      formation: days('Formation', jo),
      prime: primeAnciennete(anc),
      anc,
      reel: false,
    };
    return rm
      ? {
          ...base,
          reel: true,
          planned: rm.worked as number | null,
          due: rm.due,
          assimil: rm.assimil,
          cp: rm.cp,
          recupFerie: rm.recupFerie,
          recupHS: rm.recupHS,
          arret: rm.arret,
          famille: rm.famille,
          formation: rm.formation,
        }
      : base;
  }

  /** Absences validées du mois, bornées au mois (planning réel : absences relevées au tableur). */
  function paieAbsences(p: PersonnePaie, y: number, m: number): AbsencePaie[] {
    const { si, ei } = monthBounds(y, m);
    const rm = P.reelMonth(p, y, m);
    if (rm)
      return rm.abs.map((a) => ({ type: REEL_ABS[a.t]![1], debut: a.debut, fin: a.fin, jours: a.jours }));
    return demandes()
      .filter(
        (r) =>
          r.role === 'iade' &&
          r.name === p.name &&
          r.status === 'validé' &&
          r.type !== 'Capitalisation heures en plus' &&
          r.debut <= ei &&
          (r.fin || r.debut) >= si,
      )
      .map((r) => {
        const d = r.debut > si ? r.debut : si;
        const fin = r.fin || r.debut;
        const f = fin < ei ? fin : ei;
        return {
          type: r.type,
          debut: d,
          fin: f,
          jours: r.type === 'Arrêt maladie' ? calDays(d, f) : countJoursOuvres(p, d, f),
        };
      })
      .sort((a, b) => (a.debut < b.debut ? -1 : 1));
  }

  function resteTexte(parTaux: Readonly<Record<string, number>>): string {
    return Object.entries(parTaux)
      .map(([k, v]) =>
        k === 'du'
          ? `${fmtHours(v)} dues (solde négatif)`
          : k === 'dep'
            ? `${fmtHours(v)} du solde au 30/09/2026`
            : `${fmtHours(v)} à +${k} %`,
      )
      .join(' · ');
  }

  /** Chiffres calculés du mois ; `withCumul` : écart cumulé depuis janvier (lissage de la mensualisation). */
  function paieLive(p: PersonnePaie, y: number, m: number, withCumul: boolean): LignePaie {
    const x = iadeMonthSummary(p, y, m);
    const worked = x.reel ? x.planned : x.planned === null ? null : r2(x.planned + x.hPlus);
    const ecart = worked === null ? null : r2(worked + x.assimil - x.due);
    let cumul: number | null = null;
    if (withCumul && worked !== null) {
      let c = 0;
      for (let mm = 0; mm <= m; mm++) {
        const xx = mm === m ? x : iadeMonthSummary(p, y, mm);
        c += (xx.planned ?? 0) + (xx.reel ? 0 : xx.hPlus) + xx.assimil - xx.due;
      }
      cumul = r2(c);
    }
    return {
      name: p.name,
      contrat: p.contrat,
      due: x.due,
      worked,
      assimil: x.assimil,
      ecart,
      cumul,
      hPlus: x.hPlus,
      aPayer: x.soldeFin,
      aPayerMaj: x.soldeFinMaj,
      reste: resteTexte(x.resteParTaux),
      cp: x.cp,
      recupFerie: x.recupFerie,
      recupHS: x.recupHS,
      famille: x.famille,
      formation: x.formation,
      arret: x.arret,
      absences: paieAbsences(p, y, m),
    };
  }

  const paieClosed = (y: number, m: number): Cloture | null => paie.clotures[paieYm(y, m)] ?? null;

  /** Chiffres du mois : figés à la clôture, sinon calculés. */
  function paieRow(p: PersonnePaie, y: number, m: number): LignePaie {
    const c = paieClosed(y, m);
    return c?.snap[p.name] ?? paieLive(p, y, m, true);
  }

  /** IADE présents dans le mois, par ordre alphabétique. */
  function paieSorted(y: number, m: number): PersonnePaie[] {
    return equipe
      .filter((p) => !P.iadeHorsMois(p.name, y, m))
      .sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  }

  /** Écarts entre la situation actuelle et les chiffres transmis d'un mois clôturé. */
  function paieReguls(ym: string): Regularisation[] {
    const c = paie.clotures[ym];
    if (!c) return [];
    const y = Number(ym.slice(0, 4));
    const m = Number(ym.slice(5, 7)) - 1;
    const out: Regularisation[] = [];
    for (const p of equipe) {
      const b = c.base[p.name];
      if (!b) continue;
      const l = paieLive(p, y, m, false);
      for (const f of PAIE_FIELDS) {
        const from = b[f.k] || 0;
        const to = l[f.k] || 0;
        const delta = r2(to - from);
        if (Math.abs(delta) > 0.005)
          out.push({ ym, name: p.name, k: f.k, label: f.label, u: f.u, from, to, delta });
      }
    }
    return out;
  }

  function paiePendingReguls(): Regularisation[] {
    return Object.keys(paie.clotures)
      .sort()
      .flatMap((ym) => paieReguls(ym));
  }

  /** Dernier mois clôturé (la clôture la plus récente). */
  function paieLastClosed(): string | null {
    const e = Object.entries(paie.clotures).sort(([ya, a], [yb, b]) =>
      a.at !== b.at ? (a.at < b.at ? 1 : -1) : ya < yb ? 1 : -1,
    );
    return e[0]?.[0] ?? null;
  }

  /** Détail jour par jour pour le relevé. */
  function releveDays(p: PersonnePaie, y: number, m: number): JourReleve[] {
    const { s, e, si, ei } = monthBounds(y, m);
    const out: JourReleve[] = [];
    const credits = ot(p).lines.filter((l) => l.e.kind === 'credit' && l.e.date >= si && l.e.date <= ei);
    const f = p.flexRepos ? 0.6 : 1;
    for (const d = new Date(s); d <= e; d.setDate(d.getDate() + 1)) {
      const iso = toIso(d);
      const key = dayKeyFromDate(d);
      const sup = credits.filter((l) => l.e.date === iso).reduce((n, l) => n + l.e.heures, 0);
      if (!key && !sup) continue;
      const row = {
        iso,
        jour: d.toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', ''),
        horaire: '',
        h: 0,
        mention: '',
      };
      const fer = ferieName(iso);
      const abs = key ? P.getOnLeaveAtDate(p.name, iso) : null;
      if (reelOn(iso)) {
        const c = P.ficheDay(p.name, iso);
        if (c.t === 'W') {
          row.horaire = reelCode(c) || fmtHours(c.h!);
          row.h = r2(c.h!);
          row.mention = reelHm(c.a!) + ' - ' + reelHm(c.d!) + (c.sup ? ' — heures supplémentaires' : '');
        } else if (c.t === 'FERIE') {
          row.mention = 'Férié — ' + fer;
          if (c.h) {
            row.h = r2(c.h * f);
            row.mention += ' — heures assimilées';
          }
        } else if (c.t === 'REPOS') row.mention = 'Repos';
        else if (REEL_ABS[c.t]) {
          row.mention = REEL_ABS[c.t]![1];
          if (c.t === 'FO') row.h = r2(c.h || 0);
          else if (REEL_ASSIM.includes(c.t)) {
            if (c.h) {
              row.h = r2(c.h * f);
              row.mention += ' — heures assimilées';
            } else row.mention += ' (jour de repos, non décompté)';
          }
        }
        if (row.horaire || row.h || row.mention) out.push(row);
        continue;
      }
      if (fer) {
        const st = ferieStatusIade(p, iso).type;
        row.mention = 'Férié — ' + fer + (st === 'recup' ? ' (récupération acquise)' : '');
        if (st === 'repos_ferie') {
          row.h = P.codeHoursOn(p, iso, key);
          row.mention += ' — heures assimilées';
        }
      } else if (abs && abs !== 'Formation') {
        row.mention = abs;
        if (ASSIMILATED_TYPES.includes(abs) && key && (p.flexRepos || !p.repos.includes(key))) {
          row.h = P.codeHoursOn(p, iso, key);
          row.mention += ' — heures assimilées';
        }
      } else if (key) {
        const code = p.flexRepos
          ? iso >= ROUL_ADJ_START && P.issueDayIndex(iso)[p.name]
            ? P.flexCode(iso)
            : null
          : P.iadeCode(p.name, iso, key);
        const info = code ? HORAIRES.find((h) => h.code === code) : undefined;
        if (info) {
          row.horaire = code!;
          row.h = durToHours(info.dur);
          row.mention = info.desc.replace(' → ', ' - ') + (abs ? ' — formation' : '');
        } else row.mention = p.flexRepos ? '' : 'Repos';
      }
      if (sup) row.mention += (row.mention ? ' ; ' : '') + `+ ${fmtHours(sup)} en plus`;
      if (!key || row.horaire || row.h || sup || row.mention) out.push(row);
    }
    return out;
  }

  /** Clôture d'un mois : chiffres figés et régularisations en attente reprises. */
  function cloturer(y: number, m: number, par: string): { paie: DonneesPaie; journal: LigneJournal[] } {
    const ym = paieYm(y, m);
    if (paie.clotures[ym]) throw new PaieImpossible(`${moisLabel(ym)} est déjà clôturé.`);
    const reguls = paiePendingReguls();
    const snap: Record<string, LignePaie> = {};
    const base: Record<string, BasePaie> = {};
    for (const p of equipe) {
      const v = paieLive(p, y, m, true);
      base[p.name] = Object.fromEntries(PAIE_FIELDS.map((f) => [f.k, v[f.k]]));
      snap[p.name] = { ...v, days: releveDays(p, y, m) };
    }
    const clot: Record<string, Cloture> = { ...paie.clotures };
    for (const r of reguls) {
      const c = clot[r.ym]!;
      clot[r.ym] = { ...c, base: { ...c.base, [r.name]: { ...c.base[r.name], [r.k]: r.to } } };
    }
    clot[ym] = { at: maintenant.toISOString(), by: par, snap, base, reguls };
    return {
      paie: { ...paie, clotures: clot },
      journal: [
        {
          cat: 'iade',
          text: `Paie — ${moisLabel(ym)} clôturé${reguls.length ? ` (${reguls.length} régularisation(s) reprise(s))` : ''}`,
        },
      ],
    };
  }

  /** Annule la dernière clôture : les régularisations qu'elle reprenait redeviennent en attente. */
  function rouvrir(y: number, m: number): { paie: DonneesPaie; journal: LigneJournal[] } {
    const ym = paieYm(y, m);
    if (!paie.clotures[ym]) throw new PaieImpossible(`${moisLabel(ym)} n’est pas clôturé.`);
    if (paieLastClosed() !== ym) throw new PaieImpossible('Seule la dernière clôture peut être annulée.');
    const clot: Record<string, Cloture> = { ...paie.clotures };
    for (const r of clot[ym]!.reguls) {
      const c = clot[r.ym];
      if (c?.base[r.name])
        clot[r.ym] = { ...c, base: { ...c.base, [r.name]: { ...c.base[r.name], [r.k]: r.from } } };
    }
    delete clot[ym];
    return {
      paie: { ...paie, clotures: clot },
      journal: [{ cat: 'iade', text: `Paie — clôture de ${moisLabel(ym)} annulée` }],
    };
  }

  function visa(ym: string, name: string): IsoDate | '' {
    return paie.visas[ym]?.[name] ?? '';
  }

  /** Coche ou décoche le visa du relevé par le salarié. */
  function viser(ym: string, name: string, vise: boolean): { paie: DonneesPaie; journal: LigneJournal[] } {
    const mm: Record<string, IsoDate> = { ...paie.visas[ym] };
    if (vise) mm[name] = toIso(maintenant);
    else delete mm[name];
    return {
      paie: { ...paie, visas: { ...paie.visas, [ym]: mm } },
      journal: [
        { cat: 'iade', text: `Paie — relevé de ${moisLabel(ym)} ${vise ? 'visé' : 'non visé'} : ${name}` },
      ],
    };
  }

  /** Ligne du tableau de paie (et de l'export) pour un IADE. */
  function ligneCompta(p: PersonnePaie, y: number, m: number) {
    const v = paieRow(p, y, m);
    const abs = (
      [
        ['Congé annuel', v.cp],
        ['Récupération jour férié', v.recupFerie],
        ['Récupération heures supplémentaires', v.recupHS],
        ['Congé événement familial', v.famille],
        ['Formation', v.formation],
      ] as const
    ).filter((a) => a[1] > 0);
    const absTot = abs.reduce((n, a) => n + a[1], 0);
    const vu = visa(paieYm(y, m), p.name);
    const csv: (string | number)[] = [
      p.name,
      v.due,
      v.worked === null ? 'variable' : v.worked,
      v.assimil,
      v.ecart === null ? '' : v.ecart,
      v.cumul === null ? '' : v.cumul,
      v.hPlus,
      v.aPayer,
      v.aPayerMaj,
      v.reste || '',
      v.cp,
      v.recupFerie,
      v.recupHS,
      v.famille,
      v.formation,
      absTot,
      v.arret,
      vu ? formatDateFr(vu) : 'non',
    ];
    return { v, abs, absTot, visa: vu, csv };
  }

  /** Export du mois pour la comptabilité (séparateur « ; », virgule décimale, lignes CRLF, sans BOM). */
  function comptaCsv(y: number, m: number): string {
    const esc = (v: unknown) => '"' + String(v).replace(/"/g, '""') + '"';
    const num = (v: unknown) => (typeof v === 'number' ? String(v).replace('.', ',') : v);
    const row = (arr: readonly unknown[]) => arr.map((v) => esc(num(v))).join(';');
    const ym = paieYm(y, m);
    const c = paieClosed(y, m);
    const rows = paieSorted(y, m).map((p) => ligneCompta(p, y, m));
    const lines: string[] = [];
    lines.push(esc('Suivi des IADE — ' + moisLabel(ym)));
    lines.push(
      esc(
        c
          ? `Mois clôturé le ${formatDateFr(c.at.slice(0, 10))} par ${c.by}`
          : 'Mois provisoire (non clôturé)',
      ),
    );
    lines.push(row(ENTETE_CSV_PAIE));
    for (const r of rows) lines.push(row(r.csv));
    lines.push('');
    lines.push(esc('Absences datées'));
    lines.push(row(['IADE', 'Type', 'Du', 'Au', 'Jours']));
    for (const r of rows)
      for (const a of r.v.absences)
        lines.push(row([r.v.name, a.type, formatDateFr(a.debut), formatDateFr(a.fin), a.jours]));
    const reg = c ? c.reguls : paiePendingReguls();
    lines.push('');
    lines.push(esc('Régularisations sur mois clôturés'));
    lines.push(row(['Mois', 'IADE', 'Rubrique', 'Valeur transmise', 'Valeur corrigée', 'Écart', 'Unité']));
    for (const r of reg)
      lines.push(
        row([moisLabel(r.ym), r.name, r.label, r.from, r.to, r.delta, r.u === 'h' ? 'heures' : 'jours']),
      );
    return lines.join('\r\n');
  }

  return {
    equipe,
    ot,
    plannedMonthHours,
    assimilatedMonthHours,
    iadeMonthSummary,
    paieAbsences,
    paieLive,
    paieClosed,
    paieRow,
    paieSorted,
    paieReguls,
    paiePendingReguls,
    paieLastClosed,
    releveDays,
    cloturer,
    rouvrir,
    visa,
    viser,
    ligneCompta,
    comptaCsv,
  };
}

export type Paie = ReturnType<typeof creerPaie>;
