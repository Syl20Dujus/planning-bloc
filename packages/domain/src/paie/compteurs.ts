/**
 * Compteurs personnels résumés : congés payés de la période, heures supplémentaires (ou complémentaires) à
 * récupérer, jours fériés à récupérer. Bandeau « Mes compteurs » de « Mon planning » ; le détail reste dans
 * « Mon contrat ».
 */
import { cpAcquisPeriode, cpPrisPeriode, cpReferencePeriod } from '../demandes/conges.js';
import { r2 } from '../planning/algorithmes.js';
import type { Planning } from '../planning/moteur.js';
import { ferieRecupSolde, type Paie, type PersonnePaie } from './paie.js';

export interface CompteursPersonnels {
  readonly conges: {
    /** Période de référence, « 01/06/2026 → 31/05/2027 ». */
    readonly periode: string;
    readonly acquis: number;
    readonly pris: number;
    readonly enAttente: number;
    /** Acquis moins pris (validés), en jours ouvrés. */
    readonly disponible: number;
  };
  readonly heures: {
    readonly tempsPartiel: boolean;
    /** Solde en heures réelles. */
    readonly reelles: number;
    /** Solde majoré : ce qui se récupère en repos. */
    readonly aRecuperer: number;
  };
  readonly feries: {
    readonly solde: number;
    /** Fériés de l'année précédente encore dus. */
    readonly report: number;
    readonly anneeReport: number;
    /** Fériés de l'année tombant plus tard sur un repos. */
    readonly aVenir: number;
  };
}

export function compteursPersonnels(
  P: Pick<Planning, 'etat' | 'reelIsCa' | 'reelCaDays'>,
  paie: Pick<Paie, 'ot'>,
  personne: PersonnePaie,
  maintenant: Date,
): CompteursPersonnels {
  const demandes = P.etat.leaveRequests;
  const acquis = cpAcquisPeriode(personne, maintenant);
  const pris = cpPrisPeriode(P, demandes, personne, 'validé', maintenant);
  const ot = paie.ot(personne);
  const f = ferieRecupSolde(personne, demandes, maintenant);
  return {
    conges: {
      periode: cpReferencePeriod(maintenant).label,
      acquis,
      pris,
      enAttente: cpPrisPeriode(P, demandes, personne, 'en attente', maintenant),
      disponible: r2(acquis - pris),
    },
    heures: { tempsPartiel: ot.partTime, reelles: ot.soldeReel, aRecuperer: ot.soldeValorise },
    feries: { solde: f.solde, report: f.report, anneeReport: maintenant.getFullYear() - 1, aVenir: f.avenir },
  };
}
