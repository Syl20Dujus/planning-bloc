import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  IADE_TEAM,
  PAIE_VIDE,
  creerPaie,
  type OptionsPaie,
  type Paie,
  type PersonnePaie,
} from '@planning/domain';
import { lirePaieApi, messageErreur, type ReponsePaie } from './api';
import { usePlanning } from './planning';

/**
 * Paie vue par le compte connecté (étape 6b) : données servies par l'API (tout pour un cadre IADE, ses propres
 * écritures pour un IADE lecteur), calculs du paquet métier sur le planning partagé.
 */
export interface EtatPaie {
  readonly reponse: ReponsePaie;
  readonly pret: boolean;
  readonly envoi: boolean;
  readonly erreur: string | null;
  readonly executer: (action: () => Promise<ReponsePaie>) => Promise<boolean>;
  /** Équipe IADE complétée des dates d'entrée visibles par le compte. */
  readonly equipe: readonly PersonnePaie[];
  readonly options: OptionsPaie;
  readonly calc: Paie;
}

const REPONSE_VIDE: ReponsePaie = { paie: PAIE_VIDE, entrees: {} };

const PaieContext = createContext<EtatPaie | null>(null);

export function usePaie(): EtatPaie {
  const v = useContext(PaieContext);
  if (!v) throw new Error('usePaie hors de FournisseurPaie');
  return v;
}

/** Charge la paie à l'ouverture d'un écran qui en a besoin. `maintenant` : horloge des compteurs et des visas. */
export function FournisseurPaie({ maintenant, children }: { maintenant: Date; children: ReactNode }) {
  const P = usePlanning();
  const [reponse, setReponse] = useState<ReponsePaie>(REPONSE_VIDE);
  const [pret, setPret] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  useEffect(() => {
    let actif = true;
    lirePaieApi().then(
      (r) => {
        if (!actif) return;
        setReponse(r);
        setPret(true);
      },
      (e: unknown) => actif && setErreur(`Données de paie indisponibles : ${messageErreur(e)}`),
    );
    return () => {
      actif = false;
    };
  }, []);

  const executer = useCallback(async (action: () => Promise<ReponsePaie>) => {
    setEnvoi(true);
    setErreur(null);
    try {
      setReponse(await action());
      return true;
    } catch (e) {
      setErreur(messageErreur(e));
      return false;
    } finally {
      setEnvoi(false);
    }
  }, []);

  const equipe = useMemo(
    () =>
      IADE_TEAM.map((p): PersonnePaie => {
        const e = reponse.entrees[p.name];
        return e
          ? { ...p, dateEntree: e.dateEntree || p.dateEntree, anciennetePrecedente: e.anciennetePrecedente }
          : p;
      }),
    [reponse.entrees],
  );
  const options = useMemo(() => ({ equipe, maintenant }), [equipe, maintenant]);
  const calc = useMemo(() => creerPaie(P, reponse.paie, options), [P, reponse.paie, options]);
  const valeur = useMemo(
    () => ({ reponse, pret, envoi, erreur, executer, equipe, options, calc }),
    [reponse, pret, envoi, erreur, executer, equipe, options, calc],
  );
  return <PaieContext.Provider value={valeur}>{children}</PaieContext.Provider>;
}
