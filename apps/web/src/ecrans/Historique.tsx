import { useEffect, useState } from 'react';
import {
  estEditeurIade,
  heureHistorique,
  regrouperParJour,
  toIso,
  type FiltreHistorique,
} from '@planning/domain';
import {
  lireHistoriqueApi,
  lireSauvegardeApi,
  messageErreur,
  type Moi,
  type ReponseHistorique,
} from '../api';
import { TYPES_FICHIER, telecharger } from '../telechargement';

const BORDS: Readonly<Record<string, string>> = {
  iade: 'bord-iade',
  mar: 'bord-mar',
  chir: 'bord-chir',
  general: 'bord-general',
};

/** Téléchargement de la sauvegarde JSON (cadres IADE). */
function Sauvegarde() {
  const [etat, setEtat] = useState<{ envoi: boolean; message: string }>({ envoi: false, message: '' });
  const enregistrer = () => {
    setEtat({ envoi: true, message: '' });
    lireSauvegardeApi().then(
      (texte) => {
        const nom = `sauvegarde-planning-${toIso(new Date())}.json`;
        telecharger(nom, texte, TYPES_FICHIER.json);
        setEtat({ envoi: false, message: `Fichier enregistré : ${nom}.` });
      },
      (e: unknown) => setEtat({ envoi: false, message: `Sauvegarde impossible : ${messageErreur(e)}` }),
    );
  };
  return (
    <div className="carte bord-primaire">
      <h3>Sauvegarde</h3>
      <p className="note">
        Les données sont enregistrées sur le serveur à chaque modification. Ce fichier en garde une copie
        datée : planning, demandes, paie, historique et équipes (sans coordonnées ni mots de passe).
      </p>
      <button type="button" className="secondaire" disabled={etat.envoi} onClick={enregistrer}>
        Télécharger une sauvegarde (.json)
      </button>
      {etat.message && (
        <p className="note" role="status">
          {etat.message}
        </p>
      )}
    </div>
  );
}

/** Onglet « Journal des modifications » (js/13) : qui a modifié quoi, et quand ; catégories selon le mode. */
export function Historique({ moi }: { moi: Moi }) {
  const [filtre, setFiltre] = useState<FiltreHistorique>('tout');
  const [reponse, setReponse] = useState<ReponseHistorique | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  useEffect(() => {
    let actif = true;
    lireHistoriqueApi(filtre).then(
      (r) => {
        if (!actif) return;
        setReponse(r);
        setErreur(null);
      },
      (e: unknown) => actif && setErreur(`Historique indisponible : ${messageErreur(e)}`),
    );
    return () => {
      actif = false;
    };
  }, [filtre]);

  const jours = regrouperParJour(reponse?.entrees ?? []);
  return (
    <section aria-labelledby="titre-historique">
      <h2 id="titre-historique">Journal des modifications</h2>
      {estEditeurIade(moi.mode) && <Sauvegarde />}
      {reponse && (
        <div className="choix" role="group" aria-label="Catégorie">
          {reponse.filtres.map(([k, l]) => (
            <button
              key={k}
              type="button"
              aria-pressed={reponse.filtre === k}
              className={reponse.filtre === k ? 'actif' : 'secondaire'}
              onClick={() => setFiltre(k)}
            >
              {l}
            </button>
          ))}
        </div>
      )}
      {erreur && (
        <p role="alert" className="erreur">
          {erreur}
        </p>
      )}
      {reponse && !jours.length && <p className="note">Aucune modification enregistrée pour le moment.</p>}
      {jours.map((j) => (
        <div key={j.jour}>
          <h3 className="historique-jour">{j.jour}</h3>
          <ul className="liste-historique">
            {j.entrees.map((h) => (
              <li key={h.id} className={`carte ${BORDS[h.cat] ?? 'bord-general'}`}>
                <div className="historique-tete">
                  <span>{h.role}</span>
                  <span>{heureHistorique(h.ts)}</span>
                </div>
                <div>{h.text}</div>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
