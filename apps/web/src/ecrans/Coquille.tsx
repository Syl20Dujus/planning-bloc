import { useState } from 'react';
import {
  GROUPES_ONGLETS,
  ONGLETS,
  estEditeur,
  ongletsVisibles,
  secteurDeOnglet,
  toIso,
  type GroupeOnglets,
  type IsoDate,
  type Onglet,
} from '@planning/domain';
import type { Moi } from '../api';
import { MonPlanning } from './MonPlanning';
import { PlanningMois } from './PlanningMois';
import { Salles } from './Salles';
import { VueGlobale } from './VueGlobale';

/** Onglets dont l'écran est porté dans cette version ; les autres annoncent leur étape. */
const PORTES: readonly Onglet[] = ['bloc', 'crori', 'endo', 'vueglobale', 'planningmois', 'monplanning'];

/** Application connectée : en-tête, onglets autorisés par le mode de la personne, écran courant. */
export function Coquille({
  moi,
  aujourdhui,
  onDeconnexion,
  onChangerMotDePasse,
}: {
  moi: Moi;
  aujourdhui: Date;
  onDeconnexion: () => void;
  onChangerMotDePasse: () => void;
}) {
  const visibles = ongletsVisibles(moi.mode);
  const [onglet, setOnglet] = useState<Onglet>('bloc');
  const [date, setDate] = useState<IsoDate>(toIso(aujourdhui));
  const editeur = estEditeur(moi.mode);
  const actif = visibles.includes(onglet) ? onglet : 'bloc';
  const libelle = ONGLETS.find((o) => o.id === actif)!.label;
  const groupes = Object.keys(GROUPES_ONGLETS) as GroupeOnglets[];
  const secteur = secteurDeOnglet(actif);

  return (
    <>
      <header className="entete">
        <div>
          <p className="titre-appli">Planning Bloc Opératoire</p>
          <p className="note">
            {moi.nom} · {moi.modeLibelle}
            {editeur ? '' : ' (lecture seule)'}
          </p>
        </div>
        <div className="actions">
          <button type="button" className="secondaire" onClick={onChangerMotDePasse}>
            Changer le mot de passe
          </button>
          <button type="button" className="secondaire" onClick={onDeconnexion}>
            Se déconnecter
          </button>
        </div>
      </header>
      <nav className="onglets" aria-label="Écrans">
        {groupes.map((g) => {
          const liste = ONGLETS.filter((o) => o.groupe === g && visibles.includes(o.id));
          if (!liste.length) return null;
          return (
            <div key={g} className="groupe-onglets" role="group" aria-label={GROUPES_ONGLETS[g]}>
              <span className="libelle-groupe" aria-hidden="true">
                {GROUPES_ONGLETS[g]}
              </span>
              {liste.map((o) => (
                <button
                  key={o.id}
                  type="button"
                  aria-current={o.id === actif ? 'page' : undefined}
                  className={o.id === actif ? 'onglet actif' : 'onglet'}
                  onClick={() => setOnglet(o.id)}
                >
                  {o.label}
                </button>
              ))}
            </div>
          );
        })}
      </nav>
      <main className="contenu">
        <h1 className="visuellement-cache">Planning Bloc Opératoire — {libelle}</h1>
        {secteur && <Salles key={secteur} secteur={secteur} date={date} onDate={setDate} />}
        {actif === 'vueglobale' && <VueGlobale date={date} onDate={setDate} />}
        {actif === 'planningmois' && (
          <PlanningMois
            date={date}
            equipeParDefaut={moi.categorie === 'mar' ? 'mar' : 'iade'}
            editeur={editeur}
            aujourdhui={toIso(aujourdhui)}
            onOuvrirJour={(iso) => {
              setDate(iso);
              setOnglet('bloc');
            }}
          />
        )}
        {actif === 'monplanning' && <MonPlanning moi={moi} date={date} />}
        {!PORTES.includes(actif) && (
          <section aria-labelledby="titre-a-venir">
            <h2 id="titre-a-venir">{libelle}</h2>
            <p className="note">Cet écran de l’ancienne application sera repris à une prochaine étape.</p>
          </section>
        )}
      </main>
    </>
  );
}
