import { createContext, useContext } from 'react';
import { ETAT_VIDE, creerPlanning, type Planning } from '@planning/domain';

/**
 * Planning daté partagé par les écrans. L'état (modifications, échanges, congés, planning réel) n'est pas encore
 * servi par l'API : en attendant (étape 5b / 6), les écrans partent de l'état vide, c'est-à-dire du gabarit
 * et du roulement.
 */
export const planningParDefaut: Planning = creerPlanning(ETAT_VIDE);

export const PlanningContext = createContext<Planning>(planningParDefaut);

export function usePlanning(): Planning {
  return useContext(PlanningContext);
}
