/**
 * Vacations et statuts des MAR. Repris de js/08-mar.js pour les écrans de l'étape 5 (planning du mois,
 * « Mon planning ») ; règles, compteurs et équité : packages/domain/src/mar (étape 6c).
 */
import type { CleVacationMar } from '../planning/types.js';

export interface VacationMar {
  readonly key: CleVacationMar;
  readonly label: string;
  /** Précision affichée sous le libellé (« Matin Coro · Après-midi CS »). */
  readonly detail: string;
  readonly group: 'Astreintes' | 'Consultations';
}

/** Couleur de chaque groupe de vacations. */
export const MAR_VAC_COLOR: Readonly<Record<VacationMar['group'], string>> = {
  Astreintes: '#B3202A',
  Consultations: '#2E7A6E',
};

export const MAR_VACATIONS: readonly VacationMar[] = [
  { key: 'astreinteOp', label: 'Astreinte op', detail: '', group: 'Astreintes' },
  { key: 'astreinte2', label: 'Astreinte 2', detail: '', group: 'Astreintes' },
  { key: 'coroCs', label: 'Coro / CS', detail: 'Matin Coro · Après-midi CS', group: 'Consultations' },
  { key: 'csCoro', label: 'CS / Coro', detail: 'Matin CS · Après-midi Coro', group: 'Consultations' },
  { key: 'csApresMidi', label: 'CS après-midi', detail: "Consultation l'après-midi", group: 'Consultations' },
  { key: 'csJournee', label: 'CS journée', detail: 'Consultation toute la journée', group: 'Consultations' },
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
