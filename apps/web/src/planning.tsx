import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  DONNEES_VIDES,
  ETAT_VIDE,
  REEL_VIDE,
  creerPlanningComplet,
  etatComplet,
  type DonneesPlanning,
  type DonneesReel,
  type Planning,
} from '@planning/domain';
import { lirePlanning, lireReel, messageErreur } from './api';

/**
 * Planning daté partagé par les écrans : données enregistrées (modifications, gabarit, demandes, échanges, souhaits,
 * corrections de fiche) et planning réel importé, servis par l'API.
 */
export const planningParDefaut: Planning = creerPlanningComplet(ETAT_VIDE);

export const PlanningContext = createContext<Planning>(planningParDefaut);

export function usePlanning(): Planning {
  return useContext(PlanningContext);
}

/** Édition : données enregistrées et envoi d'une modification au serveur (qui renvoie les données à jour). */
export interface Edition {
  readonly donnees: DonneesPlanning;
  /** Planning réel importé (vide tant qu'il n'est pas chargé en base). */
  readonly reel: DonneesReel;
  /** Données chargées depuis le serveur : l'édition est possible. */
  readonly pret: boolean;
  /** Modification en cours d'envoi. */
  readonly envoi: boolean;
  readonly erreur: string | null;
  readonly executer: (action: () => Promise<DonneesPlanning>) => Promise<boolean>;
}

const EditionContext = createContext<Edition>({
  donnees: DONNEES_VIDES,
  reel: REEL_VIDE,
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
  const [reel, setReel] = useState<DonneesReel>(REEL_VIDE);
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
    // Le réel est facultatif : sans lui, le planning suit le roulement.
    lireReel().then(
      (r) => actif && setReel(r),
      () => undefined,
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

  const planning = useMemo(() => creerPlanningComplet(etatComplet(donnees, reel)), [donnees, reel]);
  const edition = useMemo(
    () => ({ donnees, reel, pret, envoi, erreur, executer }),
    [donnees, reel, pret, envoi, erreur, executer],
  );
  return (
    <PlanningContext.Provider value={planning}>
      <EditionContext.Provider value={edition}>{children}</EditionContext.Provider>
    </PlanningContext.Provider>
  );
}
