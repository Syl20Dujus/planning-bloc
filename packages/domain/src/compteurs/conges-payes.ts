/**
 * Congés payés en deux soldes (règle légale, retenue par le cabinet le 14/12/2026) :
 * - les jours acquis sur la période close (1er juin N-1 → 31 mai N) se prennent jusqu'au 31 mai N+1 ;
 * - la période en cours s'accumule à côté et ne sert qu'en anticipation.
 * Les jours posés pendant la période en cours s'imputent d'abord sur le solde de la période close.
 *
 * Acquisition par mois de travail : 25/12 j ouvrés, 20/12 j pendant un arrêt maladie (loi du 22/04/2024), rien
 * pendant un congé sans solde ; la part absente d'un mois se compte en jours ouvrés. Les absences viennent du
 * planning réel (fiche horaire) tant qu'il existe, puis des demandes validées. Avant le planning réel (2025),
 * aucune absence n'est connue : le mois est compté travaillé.
 *
 * Fractionnement : jours du congé principal (20 j ouvrés) pris du 1er novembre au 30 avril ; 3 à 5 jours
 * ouvrables → +1 jour, 6 et plus → +2 (Code du travail). Les jours ouvrés sont convertis en ouvrables (× 6/5).
 */
import { dayKeyFromDate, monthBounds, parseIsoDate, toIso, type IsoDate } from '../calendrier/dates.js';
import { cpPrisEntre, cpReferencePeriod, type PersonneConges } from '../demandes/conges.js';
import { moisLabel } from '../ecrans/planning-mois.js';
import { r2 } from '../planning/algorithmes.js';
import type { Planning } from '../planning/moteur.js';
import { reelOn } from '../planning/reel.js';
import type { DemandeAbsence } from '../planning/types.js';
import { PARAMETRES_COMPTEURS, type ParametresCompteurs } from './parametres.js';

export type PlanningCp = Pick<Planning, 'reelIsCa' | 'reelCaDays' | 'ficheDay'>;

export interface AcquisitionCp {
  /** Jours acquis, plafonnés à la période complète, arrondis au centième. */
  readonly acquis: number;
  /** Mois de travail complets comptés. */
  readonly mois: number;
  /** Jours perdus pendant les arrêts maladie et les congés sans solde. */
  readonly retenueMaladie: number;
  readonly retenueSansSolde: number;
}

export interface MouvementCp {
  readonly date: IsoDate;
  readonly libelle: string;
  /** Positif : acquis ; négatif : pris. */
  readonly jours: number;
}

export interface SoldeCp {
  readonly precedente: {
    readonly label: string;
    readonly acquisition: AcquisitionCp;
    readonly fractionnement: number;
    /** Jours posés (validés) pendant la période en cours, passés et à venir. */
    readonly pris: number;
    readonly enAttente: number;
    /** Reste à prendre ; 0 si les jours posés dépassent (le surplus est anticipé sur la période en cours). */
    readonly reste: number;
    /** Dernier jour pour les prendre. */
    readonly limite: IsoDate;
  };
  readonly enCours: {
    readonly label: string;
    readonly acquisition: AcquisitionCp;
    /** Jours déjà pris par anticipation sur cette période. */
    readonly anticipe: number;
    /** Premier jour où ces jours deviennent le solde à prendre. */
    readonly utilisablesDes: IsoDate;
  };
  readonly mouvements: readonly MouvementCp[];
}

/** Même jour, `n` mois plus tard, ramené au dernier jour du mois si besoin (31 janvier + 1 mois → 28 février). */
function ajouterMois(d: Date, n: number): Date {
  const x = new Date(d.getFullYear(), d.getMonth() + n, 1);
  const dernier = new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate();
  x.setDate(Math.min(d.getDate(), dernier));
  return x;
}

/** Absence du jour qui réduit l'acquisition : arrêt maladie (AM) ou sans solde (SS). */
export function absenceAcquisition(
  P: Pick<Planning, 'ficheDay'>,
  demandes: readonly DemandeAbsence[],
  name: string,
  iso: IsoDate,
): 'AM' | 'SS' | null {
  if (reelOn(iso)) {
    const t = P.ficheDay(name, iso).t;
    return t === 'AM' || t === 'SS' ? t : null;
  }
  const r = demandes.find(
    (x) =>
      x.role === 'iade' &&
      x.name === name &&
      x.status === 'validé' &&
      x.debut <= iso &&
      iso <= x.fin &&
      (x.type === 'Arrêt maladie' || x.type === 'Sans solde'),
  );
  return r ? (r.type === 'Arrêt maladie' ? 'AM' : 'SS') : null;
}

/**
 * Congés acquis par mois de travail complets, de `debut` (ou de la date d'entrée si elle est postérieure) jusqu'à
 * `jusqua` exclu. Sans absence, même résultat que `cpAcquisPeriode` de l'ancienne appli.
 */
export function acquisitionCp(
  P: Pick<Planning, 'ficheDay'>,
  demandes: readonly DemandeAbsence[],
  person: PersonneConges,
  debut: Date,
  jusqua: Date,
  prm: ParametresCompteurs = PARAMETRES_COMPTEURS,
): AcquisitionCp {
  let start = debut;
  if (person.dateEntree) {
    const e = parseIsoDate(person.dateEntree);
    if (e > start) start = e;
  }
  const mensuel = prm.cpJoursParAn / 12;
  const mensuelMaladie = prm.cpJoursMaladieParAn / 12;
  let total = 0;
  let mois = 0;
  let retenueMaladie = 0;
  let retenueSansSolde = 0;
  for (let k = 0; k < 12; k++) {
    const a = ajouterMois(start, k);
    const b = ajouterMois(start, k + 1);
    if (b > jusqua) break;
    let ouvres = 0;
    let am = 0;
    let ss = 0;
    for (const d = new Date(a); d < b; d.setDate(d.getDate() + 1)) {
      if (!dayKeyFromDate(d)) continue;
      ouvres++;
      const abs = absenceAcquisition(P, demandes, person.name, toIso(d));
      if (abs === 'AM') am++;
      else if (abs === 'SS') ss++;
    }
    const fAm = ouvres ? am / ouvres : 0;
    const fSs = ouvres ? ss / ouvres : 0;
    total += mensuel * (1 - fAm - fSs) + mensuelMaladie * fAm;
    retenueMaladie += (mensuel - mensuelMaladie) * fAm;
    retenueSansSolde += mensuel * fSs;
    mois++;
  }
  return {
    acquis: r2(Math.min(prm.cpJoursParAn, total)),
    mois,
    retenueMaladie: r2(retenueMaladie),
    retenueSansSolde: r2(retenueSansSolde),
  };
}

/** Jours de fractionnement d'après les jours posés sur la période et ceux posés du 1er novembre au 30 avril. */
export function fractionnementCp(
  pris: number,
  prisHorsSaison: number,
  prm: ParametresCompteurs = PARAMETRES_COMPTEURS,
): number {
  if (!prm.fractionnement) return 0;
  const principal = Math.min(prm.cpCongePrincipal, pris);
  const ouvrables = (Math.max(0, principal - (pris - prisHorsSaison)) * 6) / 5;
  return ouvrables >= 6 ? 2 : ouvrables >= 3 ? 1 : 0;
}

/** Les deux soldes de congés payés à la date `ref`, avec les mouvements qui les expliquent. */
export function soldeCp(
  P: PlanningCp,
  demandes: readonly DemandeAbsence[],
  person: PersonneConges,
  ref: Date,
  prm: ParametresCompteurs = PARAMETRES_COMPTEURS,
): SoldeCp {
  const per = cpReferencePeriod(ref);
  const y0 = per.start.getFullYear();
  const debutPrec = new Date(y0 - 1, 5, 1);
  const prec = cpReferencePeriod(debutPrec);
  const acqPrec = acquisitionCp(P, demandes, person, debutPrec, per.start, prm);
  const acqCours = acquisitionCp(P, demandes, person, per.start, ref, prm);

  // jours posés mois par mois sur la période en cours (juin → mai)
  const prises: MouvementCp[] = [];
  let pris = 0;
  let horsSaison = 0;
  for (let i = 0; i < 12; i++) {
    const { si, ei } = monthBounds(y0 + Math.floor((5 + i) / 12), (5 + i) % 12);
    const n = cpPrisEntre(P, demandes, person, 'validé', si, ei);
    if (!n) continue;
    pris += n;
    const m = (5 + i) % 12;
    if (m >= 10 || m <= 3) horsSaison += n;
    prises.push({ date: si, libelle: `Congés posés — ${moisLabel(si.slice(0, 7))}`, jours: -n });
  }
  pris = r2(pris);
  const fractionnement = fractionnementCp(pris, horsSaison, prm);
  const brut = r2(acqPrec.acquis + fractionnement - pris);

  const mouvements: MouvementCp[] = [
    {
      date: toIso(debutPrec),
      libelle: `Acquis du ${prec.label.replace(' → ', ' au ')}`,
      jours: acqPrec.acquis,
    },
  ];
  if (fractionnement)
    mouvements.push({ date: toIso(per.start), libelle: 'Jours de fractionnement', jours: fractionnement });
  mouvements.push(...prises);
  mouvements.push({
    date: toIso(per.start),
    libelle: `En cours d'acquisition depuis le ${per.label.slice(0, 10)}`,
    jours: acqCours.acquis,
  });

  return {
    precedente: {
      label: prec.label,
      acquisition: acqPrec,
      fractionnement,
      pris,
      enAttente: cpPrisEntre(P, demandes, person, 'en attente', toIso(per.start), toIso(per.end)),
      reste: Math.max(0, brut),
      limite: toIso(per.end),
    },
    enCours: {
      label: per.label,
      acquisition: acqCours,
      anticipe: Math.max(0, -brut),
      utilisablesDes: toIso(new Date(per.end.getFullYear(), per.end.getMonth(), per.end.getDate() + 1)),
    },
    mouvements,
  };
}
