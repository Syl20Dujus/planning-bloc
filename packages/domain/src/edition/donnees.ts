/**
 * Données du planning enregistrées côté serveur : modifications des cases datées et cases modifiées du gabarit
 * (étape 5b), demandes, échanges, souhaits et vacations MAR (étape 6a). Le planning réel et les corrections de fiche
 * arrivent avec la paie (étape 6b).
 */
import type { ConfigSouhaits } from '../demandes/souhaits.js';
import { CONFIG_SOUHAITS_DEFAUT } from '../demandes/souhaits.js';
import type { IsoDate } from '../calendrier/dates.js';
import type {
  DemandeAbsence,
  Echange,
  EtatPlanning,
  Modification,
  Souhait,
  VacationsMar,
} from '../planning/types.js';
import { ETAT_VIDE } from '../planning/types.js';
import { gabaritEffectif, type CasesGabarit } from './gabarit.js';

export interface DonneesPlanning {
  readonly overrides: readonly Modification[];
  readonly casesGabarit: CasesGabarit;
  readonly leaveRequests: readonly DemandeAbsence[];
  readonly exchanges: readonly Echange[];
  readonly souhaits: readonly Souhait[];
  readonly souhaitsCfg: ConfigSouhaits;
  readonly marExtra: Readonly<Record<IsoDate, VacationsMar>>;
}

export const DONNEES_VIDES: DonneesPlanning = {
  overrides: [],
  casesGabarit: {},
  leaveRequests: [],
  exchanges: [],
  souhaits: [],
  souhaitsCfg: CONFIG_SOUHAITS_DEFAUT,
  marExtra: {},
};

/** État du planning à partir des données enregistrées (le reste vient des référentiels). */
export function etatDepuisDonnees(d: DonneesPlanning, base: EtatPlanning = ETAT_VIDE): EtatPlanning {
  const n = Object.keys(d.casesGabarit).length;
  return {
    ...base,
    overrides: d.overrides,
    leaveRequests: d.leaveRequests,
    exchanges: d.exchanges,
    souhaits: d.souhaits,
    marExtra: d.marExtra,
    ...(n ? { gabarit: gabaritEffectif(d.casesGabarit) } : {}),
  };
}
