/**
 * Compteurs personnels réunis : congés payés (deux soldes), heures supplémentaires (ou complémentaires) à
 * récupérer et contingent, jours fériés à récupérer. Bandeau « Mes compteurs » de « Mon planning » et carte
 * « Compteurs » de « Mon contrat ».
 */
import type { Paie, PersonnePaie } from '../paie/paie.js';
import { ferieRecupSolde } from '../paie/paie.js';
import type { Planning } from '../planning/moteur.js';
import { soldeCp, type PlanningCp, type SoldeCp } from './conges-payes.js';
import { contingentHeures, type ContingentHeures } from './contingent.js';
import { PARAMETRES_COMPTEURS, type ParametresCompteurs } from './parametres.js';

export interface CompteursPersonnels {
  readonly conges: SoldeCp;
  readonly heures: {
    readonly tempsPartiel: boolean;
    /** Solde en heures réelles. */
    readonly reelles: number;
    /** Solde majoré : ce qui se récupère en repos. */
    readonly aRecuperer: number;
    /** Contingent annuel (temps plein), null pour un temps partiel. */
    readonly contingent: ContingentHeures | null;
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
  P: PlanningCp & Pick<Planning, 'etat'>,
  paie: Pick<Paie, 'ot'>,
  personne: PersonnePaie,
  maintenant: Date,
  prm: ParametresCompteurs = PARAMETRES_COMPTEURS,
): CompteursPersonnels {
  const demandes = P.etat.leaveRequests;
  const ot = paie.ot(personne);
  const f = ferieRecupSolde(personne, demandes, maintenant);
  return {
    conges: soldeCp(P, demandes, personne, maintenant, prm),
    heures: {
      tempsPartiel: ot.partTime,
      reelles: ot.soldeReel,
      aRecuperer: ot.soldeValorise,
      contingent: contingentHeures(ot, maintenant.getFullYear(), prm),
    },
    feries: { solde: f.solde, report: f.report, anneeReport: maintenant.getFullYear() - 1, aVenir: f.avenir },
  };
}
