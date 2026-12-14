/**
 * Paramètres des compteurs. Valeurs légales par défaut (Code du travail), cabinet de 20 salariés au plus ; ils
 * passeront dans la configuration datée de la convention collective quand elle sera intégrée.
 */
export interface ParametresCompteurs {
  /** Congés payés acquis sur une période complète, en jours ouvrés (30 ouvrables). */
  readonly cpJoursParAn: number;
  /** Acquisition pendant un arrêt maladie non professionnel (loi du 22/04/2024 : 24 ouvrables par an). */
  readonly cpJoursMaladieParAn: number;
  /** Congé principal, en jours ouvrés (4 semaines) : seul il ouvre droit aux jours de fractionnement. */
  readonly cpCongePrincipal: number;
  readonly fractionnement: boolean;
  /** Contingent annuel d'heures supplémentaires (temps plein). */
  readonly contingentHeures: number;
  /** Repos obligatoire dû par heure faite au-delà du contingent : 50 % jusqu'à 20 salariés, 100 % au-delà. */
  readonly tauxReposContingent: number;
  /** Part du contingent à partir de laquelle une alerte s'affiche. */
  readonly seuilAlerteContingent: number;
  /** Tableau d'équité : période glissante en mois et écart à la moyenne signalé (0,2 = 20 %). */
  readonly equiteMois: number;
  readonly seuilEquite: number;
}

export const PARAMETRES_COMPTEURS: ParametresCompteurs = {
  cpJoursParAn: 25,
  cpJoursMaladieParAn: 20,
  cpCongePrincipal: 20,
  fractionnement: true,
  contingentHeures: 220,
  tauxReposContingent: 0.5,
  seuilAlerteContingent: 0.8,
  equiteMois: 12,
  seuilEquite: 0.2,
};
