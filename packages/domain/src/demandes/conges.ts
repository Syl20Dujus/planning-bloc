/**
 * Congés payés (période de référence, droits acquis, jours posés), congé principal d'été et calendrier des absences.
 * Porté de js/07-conges.js (`extendToReturn`, `joursOuvrables`, `summerBlock`, `summerAlerts`, `cpReferencePeriod`,
 * `countJoursOuvres`, `cpAcquisPeriode`, `cpPrisPeriode`, `updateCpPreview`, `renderMonthCalendar`), sans l'affichage.
 * Les dates « du jour » sont passées en paramètre : aucune fonction ne lit l'horloge.
 */
import {
  dayKeyFromDate,
  formatDateFr,
  isoShift,
  parseIsoDate,
  toIso,
  type IsoDate,
} from '../calendrier/dates.js';
import { ferieName } from '../calendrier/feries.js';
import type { Iade } from '../referentiels/equipes.js';
import type { Planning } from '../planning/moteur.js';
import { FICHE_DEBUT, reelOn } from '../planning/reel.js';
import type { DemandeAbsence, StatutDemande } from '../planning/types.js';

/** Ce que les calculs de congés lisent d'une personne. */
export type PersonneConges = Pick<Iade, 'name' | 'repos'> & Partial<Pick<Iade, 'flexRepos' | 'dateEntree'>>;

const estRepos = (p: PersonneConges | undefined, d: Date) => {
  const k = dayKeyFromDate(d);
  return !!(p && k && p.repos.includes(k));
};

/**
 * Dernier jour d'absence décompté : la veille de la reprise. Le samedi, le dimanche, les fériés et les jours de repos
 * qui suivent le dernier jour posé sont inclus.
 */
export function extendToReturn(finIso: IsoDate, person?: PersonneConges): IsoDate {
  const d = parseIsoDate(finIso);
  for (;;) {
    const nx = new Date(d);
    nx.setDate(d.getDate() + 1);
    if (nx.getDay() === 6 || nx.getDay() === 0 || ferieName(toIso(nx)) || estRepos(person, nx)) {
      d.setDate(d.getDate() + 1);
      continue;
    }
    break;
  }
  return toIso(d);
}

/** Jours ouvrables (lundi au samedi) d'une absence continue, jusqu'à la veille de la reprise. */
export function joursOuvrables(debutIso: IsoDate, finIso: IsoDate, person?: PersonneConges): number {
  const d = parseIsoDate(debutIso);
  const end = parseIsoDate(extendToReturn(finIso, person));
  let n = 0;
  while (d <= end) {
    if (d.getDay() !== 0) n++;
    d.setDate(d.getDate() + 1);
  }
  return n;
}

export interface BlocEte {
  readonly debut: IsoDate;
  readonly fin: IsoDate;
  readonly status: StatutDemande;
  /** Jours ouvrables continus. */
  readonly n: number;
}

/**
 * Congé principal d'été : du 1er mai au 31 octobre, au moins 12 jours ouvrables continus. Les congés séparés
 * seulement par des jours non travaillés sont fusionnés ; en 2026, les congés pris au planning réel comptent.
 */
export function summerBlock(
  P: Pick<Planning, 'ficheDay'>,
  demandes: readonly DemandeAbsence[],
  person: PersonneConges,
  year: number,
): { ok: boolean; best: BlocEte | null } {
  const ps = year + '-05-01';
  const pe = year + '-10-31';
  const list: { debut: IsoDate; fin: IsoDate; status: StatutDemande }[] = demandes
    .filter(
      (r) =>
        r.role === 'iade' &&
        r.name === person.name &&
        r.type === 'Congé annuel' &&
        r.status !== 'refusé' &&
        r.fin >= ps &&
        r.debut <= pe,
    )
    .map((r) => ({
      debut: r.debut < ps ? ps : r.debut,
      fin: r.fin > pe ? pe : r.fin,
      status: r.status ?? 'en attente',
    }));
  if (reelOn(ps))
    for (let d = ps; d <= pe && reelOn(d); d = isoShift(d, 1))
      if (P.ficheDay(person.name, d).t === 'CA') list.push({ debut: d, fin: d, status: 'validé' });
  list.sort((a, b) => (a.debut < b.debut ? -1 : 1));
  const merged: { debut: IsoDate; fin: IsoDate; status: StatutDemande }[] = [];
  list.forEach((x) => {
    const last = merged[merged.length - 1];
    if (last) {
      const d = parseIsoDate(last.fin);
      d.setDate(d.getDate() + 1);
      let bridge = true;
      while (toIso(d) < x.debut) {
        if (d.getDay() !== 0 && d.getDay() !== 6 && !ferieName(toIso(d)) && !estRepos(person, d)) {
          bridge = false;
          break;
        }
        d.setDate(d.getDate() + 1);
      }
      if (bridge) {
        if (x.fin > last.fin) last.fin = x.fin;
        if (x.status === 'en attente') last.status = 'en attente';
        return;
      }
    }
    merged.push({ ...x });
  });
  let best: BlocEte | null = null;
  merged.forEach((m) => {
    const n = joursOuvrables(m.debut, m.fin, person);
    if (!best || n > best.n) best = { n, ...m };
  });
  return { ok: !!(best && (best as BlocEte).n >= 12), best };
}

/** Rappel du 1er mars au 31 octobre : IADE sans congé principal d'été (hors arrivées après la période). */
export function summerAlerts(
  P: Pick<Planning, 'ficheDay'>,
  demandes: readonly DemandeAbsence[],
  equipe: readonly PersonneConges[],
  maintenant: Date,
): { name: string; best: BlocEte | null }[] {
  const y = maintenant.getFullYear();
  if (maintenant < new Date(y, 2, 1) || maintenant > new Date(y, 9, 31)) return [];
  return equipe
    .filter((p) => !(FICHE_DEBUT[p.name] && FICHE_DEBUT[p.name]! > y + '-10-31'))
    .map((p) => ({ name: p.name, bloc: summerBlock(P, demandes, p, y) }))
    .filter((x) => !x.bloc.ok)
    .map((x) => ({ name: x.name, best: x.bloc.best }));
}

/** Période de référence des congés payés : du 1er juin au 31 mai. */
export function cpReferencePeriod(ref: Date): { start: Date; end: Date; label: string } {
  const startYear = ref.getMonth() >= 5 ? ref.getFullYear() : ref.getFullYear() - 1;
  return {
    start: new Date(startYear, 5, 1),
    end: new Date(startYear + 1, 4, 31),
    label: `01/06/${startYear} → 31/05/${startYear + 1}`,
  };
}

/**
 * Jours ouvrés décomptés entre deux dates incluses : seulement ceux où la personne aurait travaillé. Sans repos fixe
 * (3 jours travaillés par semaine), estimation aux 3/5.
 */
export function countJoursOuvres(
  person: PersonneConges | undefined,
  debutIso: IsoDate,
  finIso: IsoDate,
): number {
  const reposDays = person && !person.flexRepos ? person.repos : [];
  const d = parseIsoDate(debutIso);
  const end = parseIsoDate(finIso);
  let count = 0;
  while (d <= end) {
    const key = dayKeyFromDate(d);
    if (key && !reposDays.includes(key)) count++;
    d.setDate(d.getDate() + 1);
  }
  if (person && person.flexRepos) count = Math.round((count * 3) / 5);
  return count;
}

/** Droits acquis sur la période : 25 j par an (2,08 j par mois entier), depuis la date d'entrée si elle y tombe. */
export function cpAcquisPeriode(person: PersonneConges | undefined, ref: Date): number {
  const per = cpReferencePeriod(ref);
  let start = per.start;
  if (person && person.dateEntree) {
    const e = parseIsoDate(person.dateEntree);
    if (e > start) start = e;
  }
  const upTo = ref < per.end ? ref : per.end;
  if (upTo < start) return 0;
  let months = (upTo.getFullYear() - start.getFullYear()) * 12 + (upTo.getMonth() - start.getMonth());
  if (upTo.getDate() < start.getDate()) months--;
  months = Math.max(0, Math.min(12, months));
  return Math.round(Math.min(25, (months * 25) / 12) * 100) / 100;
}

/**
 * Jours de congé annuel validés (ou en attente) sur la période. En 2026, les jours déjà en congé au planning réel
 * sont comptés une seule fois, d'après le tableur.
 */
export function cpPrisPeriode(
  P: Pick<Planning, 'reelIsCa' | 'reelCaDays'>,
  demandes: readonly DemandeAbsence[],
  person: PersonneConges,
  status: StatutDemande,
  ref: Date,
): number {
  const per = cpReferencePeriod(ref);
  return cpPrisEntre(P, demandes, person, status, toIso(per.start), toIso(per.end));
}

/** Jours de congé annuel validés (ou en attente) entre deux dates incluses, comptés comme `cpPrisPeriode`. */
export function cpPrisEntre(
  P: Pick<Planning, 'reelIsCa' | 'reelCaDays'>,
  demandes: readonly DemandeAbsence[],
  person: PersonneConges,
  status: StatutDemande,
  ps: IsoDate,
  pe: IsoDate,
): number {
  let total = 0;
  const real = status === 'validé';
  demandes
    .filter(
      (r) => r.role === 'iade' && r.name === person.name && r.type === 'Congé annuel' && r.status === status,
    )
    .forEach((r) => {
      let d = r.debut > ps ? r.debut : ps;
      const f = r.fin < pe ? r.fin : pe;
      if (real)
        for (; d <= f && reelOn(d); d = isoShift(d, 1))
          if (!P.reelIsCa(person.name, d)) total += countJoursOuvres(person, d, d);
      if (d <= f) total += countJoursOuvres(person, d, f);
    });
  if (real && reelOn(ps)) total += P.reelCaDays(person, ps, pe);
  return total;
}

/**
 * Aperçu affiché sous le formulaire d'un congé annuel IADE : jours décomptés, solde après la demande et congé d'été.
 * `null` hors congé annuel IADE ou sans les deux dates. Avec `soldes` (deux soldes du module compteurs), le reste
 * à prendre remplace le solde de l'ancienne appli (acquis moins pris de la période en cours).
 */
export function apercuCongeAnnuel(
  P: Pick<Planning, 'reelIsCa' | 'reelCaDays'>,
  demandes: readonly DemandeAbsence[],
  d: { role: string; type: string; person: PersonneConges | undefined; debut: IsoDate; fin: IsoDate },
  ref: Date,
  soldes?: { readonly reste: number; readonly limite: IsoDate; readonly enCours: number },
): string | null {
  if (d.type !== 'Congé annuel' || !d.debut || !d.fin || d.role !== 'iade' || !d.person) return null;
  const count = countJoursOuvres(d.person, d.debut, d.fin);
  const acquis = cpAcquisPeriode(d.person, ref);
  const pris = cpPrisPeriode(P, demandes, d.person, 'validé', ref);
  const solde = Math.round((acquis - pris - count) * 100) / 100;
  let summerTxt = '';
  const y = d.debut.slice(0, 4);
  if (d.fin >= y + '-05-01' && d.debut <= y + '-10-31') {
    const n = joursOuvrables(
      d.debut < y + '-05-01' ? y + '-05-01' : d.debut,
      d.fin > y + '-10-31' ? y + '-10-31' : d.fin,
      d.person,
    );
    summerTxt =
      n >= 12
        ? " ✓ Couvre le congé principal d'été (12 j ouvrables continus)."
        : ` Congé d'été : ${n} j ouvrables continus, il en faut au moins 12 (2 semaines) entre le 1er mai et le 31 octobre.`;
  }
  let soldeTxt = `Solde acquis après cette demande : ${solde} j.`;
  if (soldes) {
    const apres = Math.round((soldes.reste - count) * 100) / 100;
    const lim = formatDateFr(soldes.limite);
    soldeTxt =
      d.debut > soldes.limite
        ? `Pris sur les jours en cours d'acquisition (${soldes.enCours} j acquis à ce jour).`
        : apres >= 0
          ? `Reste à prendre avant le ${lim} après cette demande : ${apres} j.`
          : `Dépasse de ${-apres} j le reste à prendre avant le ${lim} : pris par anticipation sur les jours en cours d'acquisition.`;
  }
  return (
    `${count} jour(s) ouvré(s) décompté(s) (repos fixe de ${d.person.name} exclus). ` + soldeTxt + summerTxt
  );
}

export interface JourCalendrierAbsences {
  readonly iso: IsoDate;
  readonly jour: number;
  /** Demandes validées couvrant la date (toutes, y compris celles qui ne sont pas des absences). */
  readonly absents: number;
  readonly ferie: string | null;
}

/** Calendrier du mois de l'onglet Demandes (`m` de 0 à 11) : décalage du 1er (lundi = 0) et jours. */
export function calendrierAbsences(
  demandes: readonly DemandeAbsence[],
  year: number,
  m: number,
): { decalage: number; jours: JourCalendrierAbsences[] } {
  const first = new Date(year, m, 1);
  const nb = new Date(year, m + 1, 0).getDate();
  const jours: JourCalendrierAbsences[] = [];
  for (let day = 1; day <= nb; day++) {
    const iso = `${year}-${String(m + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    jours.push({
      iso,
      jour: day,
      absents: demandes.filter((r) => r.status === 'validé' && iso >= r.debut && iso <= r.fin).length,
      ferie: ferieName(iso),
    });
  }
  return { decalage: (first.getDay() + 6) % 7, jours };
}
