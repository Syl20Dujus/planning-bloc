import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  DONNEES_VIDES,
  ETAT_VIDE,
  creerPlanning,
  etatDepuisDonnees,
  type DonneesPlanning,
  type Planning,
} from '@planning/domain';
import { lirePlanning, messageErreur } from './api';

/**
 * Planning daté partagé par les écrans. Les données modifiées par les éditeurs (modifications des cases, gabarit)
 * sont servies par l'API ; le reste de l'état (demandes, échanges, réel) arrive à l'étape 6.
 */
export const planningParDefaut: Planning = creerPlanning(ETAT_VIDE);

export const PlanningContext = createContext<Planning>(planningParDefaut);

export function usePlanning(): Planning {
  return useContext(PlanningContext);
}

/** Édition : données enregistrées et envoi d'une modification au serveur (qui renvoie les données à jour). */
export interface Edition {
  readonly donnees: DonneesPlanning;
  /** Données chargées depuis le serveur : l'édition est possible. */
  readonly pret: boolean;
  /** Modification en cours d'envoi. */
  readonly envoi: boolean;
  readonly erreur: string | null;
  readonly executer: (action: () => Promise<DonneesPlanning>) => Promise<boolean>;
}

const EditionContext = createContext<Edition>({
  donnees: DONNEES_VIDES,
  pret: false,
  envoi: false,
  erreur: null,
  executer: async () => false,
});

export function useEdition(): Edition {
  return useContext(EditionContext);
}

/** Charge les données du planning auprès de l'API et fournit le planning et l'édition aux écrans. */
export function FournisseurPlanning({ children }: { children: ReactNode }) {
  const [donnees, setDonnees] = useState<DonneesPlanning>(DONNEES_VIDES);
  const [pret, setPret] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  useEffect(() => {
    let actif = true;
    lirePlanning().then(
      (d) => {
        if (!actif) return;
        setDonnees(d);
        setPret(true);
      },
      (e: unknown) => actif && setErreur(`Planning enregistré indisponible : ${messageErreur(e)}`),
    );
    return () => {
      actif = false;
    };
  }, []);

  const executer = useCallback(async (action: () => Promise<DonneesPlanning>) => {
    setEnvoi(true);
    setErreur(null);
    try {
      setDonnees(await action());
      return true;
    } catch (e) {
      setErreur(messageErreur(e));
      return false;
    } finally {
      setEnvoi(false);
    }
  }, []);

  const planning = useMemo(() => creerPlanning(etatDepuisDonnees(donnees)), [donnees]);
  const edition = useMemo(
    () => ({ donnees, pret, envoi, erreur, executer }),
    [donnees, pret, envoi, erreur, executer],
  );
  return (
    <PlanningContext.Provider value={planning}>
      <EditionContext.Provider value={edition}>{children}</EditionContext.Provider>
    </PlanningContext.Provider>
  );
}
