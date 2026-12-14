/**
 * Données du planning enregistrées côté serveur (étape 5b) : modifications des cases datées et cases modifiées du
 * gabarit. Les autres parties de l'état (demandes, échanges, réel…) arrivent à l'étape 6.
 */
import type { EtatPlanning, Modification } from '../planning/types.js';
import { ETAT_VIDE } from '../planning/types.js';
import { gabaritEffectif, type CasesGabarit } from './gabarit.js';

export interface DonneesPlanning {
  readonly overrides: readonly Modification[];
  readonly casesGabarit: CasesGabarit;
}

export const DONNEES_VIDES: DonneesPlanning = { overrides: [], casesGabarit: {} };

/** État du planning à partir des données enregistrées (le reste vient des référentiels). */
export function etatDepuisDonnees(d: DonneesPlanning, base: EtatPlanning = ETAT_VIDE): EtatPlanning {
  const n = Object.keys(d.casesGabarit).length;
  return { ...base, overrides: d.overrides, ...(n ? { gabarit: gabaritEffectif(d.casesGabarit) } : {}) };
}
