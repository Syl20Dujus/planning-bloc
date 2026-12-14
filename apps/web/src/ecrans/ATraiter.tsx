import { useMemo } from 'react';
import {
  TITRES_A_TRAITER,
  aTraiter,
  libelleOnglet,
  type ElementATraiter,
  type GenreATraiter,
  type IsoDate,
  type Onglet,
} from '@planning/domain';
import type { Moi } from '../api';
import { usePlanning } from '../planning';
import { Alertes } from './Alertes';

/** Ce qui attend la personne connectée (calculé à partir du planning chargé). */
export function useATraiter(moi: Moi, aujourdhui: IsoDate): ElementATraiter[] {
  const P = usePlanning();
  return useMemo(() => aTraiter(P, moi, aujourdhui), [P, moi, aujourdhui]);
}

/** Pastille du nombre d'éléments à traiter, dans le bouton de l'onglet. */
export function PastilleATraiter({ moi, aujourdhui }: { moi: Moi; aujourdhui: IsoDate }) {
  const n = useATraiter(moi, aujourdhui).length;
  if (!n) return null;
  return (
    <span className="pastille">
      <span aria-hidden="true">{n}</span>
      <span className="visuellement-cache"> ({n} en attente)</span>
    </span>
  );
}

/**
 * Onglet « À traiter » (étape 7c, remplace « Alertes ») : demandes et échanges à décider, échanges proposés par un
 * collègue, postes sans IADE des 7 prochains jours, puis les alertes de l'équipe IADE. Chaque élément ouvre l'écran
 * où il se traite.
 */
export function ATraiter({
  moi,
  aujourdhui,
  onOuvrir,
}: {
  moi: Moi;
  aujourdhui: IsoDate;
  onOuvrir: (o: Onglet) => void;
}) {
  const items = useATraiter(moi, aujourdhui);
  const groupes = (Object.keys(TITRES_A_TRAITER) as GenreATraiter[])
    .map((g) => ({ g, liste: items.filter((x) => x.genre === g) }))
    .filter((x) => x.liste.length);
  return (
    <section aria-labelledby="titre-a-traiter">
      <h2 id="titre-a-traiter">À traiter</h2>
      {groupes.length === 0 && <p className="note">Rien à traiter pour le moment.</p>}
      {groupes.map(({ g, liste }) => (
        <section key={g} aria-labelledby={`a-traiter-${g}`} className="a-traiter">
          <h3 id={`a-traiter-${g}`}>
            {TITRES_A_TRAITER[g]} ({liste.length})
          </h3>
          <ul className="cartes">
            {liste.map((x) => (
              <li key={x.cle} className="carte">
                <div className="carte-tete">
                  <h4>{x.titre}</h4>
                  <button type="button" className="secondaire" onClick={() => onOuvrir(x.onglet)}>
                    Ouvrir {libelleOnglet(x.onglet, moi.mode)}
                  </button>
                </div>
                <p className="note">{x.detail}</p>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <Alertes moi={moi} />
    </section>
  );
}
