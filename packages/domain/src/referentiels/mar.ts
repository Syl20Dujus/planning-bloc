/**
 * Vacations et statuts des MAR. Repris de js/08-mar.js pour les écrans de l'étape 5 (planning du mois,
 * « Mon planning ») ; le reste de js/08 (jours off, quotas, astreintes) sera porté à l'étape 6.
 */
import type { CleVacationMar } from '../planning/types.js';

export interface VacationMar {
  readonly key: CleVacationMar;
  readonly label: string;
  readonly group: 'Astreintes' | 'Consultations';
}

export const MAR_VACATIONS: readonly VacationMar[] = [
  { key: 'astreinteOp', label: 'Astreinte op', group: 'Astreintes' },
  { key: 'astreinte2', label: 'Astreinte 2', group: 'Astreintes' },
  { key: 'coroCs', label: 'Coro / CS', group: 'Consultations' },
  { key: 'csCoro', label: 'CS / Coro', group: 'Consultations' },
  { key: 'csApresMidi', label: 'CS après-midi', group: 'Consultations' },
  { key: 'csJournee', label: 'CS journée', group: 'Consultations' },
];

export type StatutMar = 'permanent' | 'assistant' | 'remplacant';

/** Statuts fournis par la structure ; les autres MAR sont remplaçants. */
export const MAR_STATUTS: Readonly<Record<string, StatutMar>> = {
  Radutoiu: 'permanent',
  Wolter: 'permanent',
  Cacheux: 'permanent',
  Tartaglia: 'permanent',
  Landi: 'permanent',
  Dobrowolska: 'permanent',
  Maghrebi: 'permanent',
  Bianca: 'assistant',
};

export const MAR_STATUT_LABEL: Readonly<Record<StatutMar, string>> = {
  permanent: 'MAR permanent',
  assistant: 'Assistant',
  remplacant: 'Remplaçant',
};

export function marStatut(name: string): StatutMar {
  return MAR_STATUTS[name] ?? 'remplacant';
}
