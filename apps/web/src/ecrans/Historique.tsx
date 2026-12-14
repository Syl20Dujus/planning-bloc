import { useEffect, useState, type ChangeEvent } from 'react';
import {
  SauvegardeInvalide,
  estEditeurIade,
  heureHistorique,
  jourSauvegarde,
  lignesResume,
  lireSauvegarde,
  regrouperParJour,
  toIso,
  type FiltreHistorique,
  type InfoRestauration,
  type SauvegardeLue,
} from '@planning/domain';
import {
  annulerRestaurationApi,
  lireHistoriqueApi,
  lireRestaurationApi,
  lireSauvegardeApi,
  restaurerSauvegardeApi,
  messageErreur,
  type Moi,
  type ReponseHistorique,
} from '../api';
import { useEdition } from '../planning';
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
      <Restauration />
    </div>
  );
}

/** Texte d’un fichier choisi (FileReader : pris en charge partout). */
const lireTexte = (f: Blob) =>
  new Promise<string>((ok, ko) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = () => ko(r.error);
    r.readAsText(f);
  });

const moment = (iso: string) =>
  new Date(iso).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });

/**
 * Restauration d'une sauvegarde (étape 7g) : aperçu du fichier, puis remplacement du planning et de la paie.
 * Le serveur garde l'état d'avant ; « Annuler la dernière restauration » le remet en place.
 */
function Restauration() {
  const { executer } = useEdition();
  const [lue, setLue] = useState<{ nom: string; fichier: unknown; s: SauvegardeLue } | null>(null);
  const [copie, setCopie] = useState<InfoRestauration | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [message, setMessage] = useState<{ texte: string; erreur: boolean } | null>(null);

  useEffect(() => {
    let actif = true;
    lireRestaurationApi().then(
      (r) => actif && setCopie(r.copie),
      () => undefined,
    );
    return () => {
      actif = false;
    };
  }, []);

  const choisir = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    setLue(null);
    setMessage(null);
    if (!f) return;
    try {
      const fichier: unknown = JSON.parse(await lireTexte(f));
      setLue({ nom: f.name, fichier, s: lireSauvegarde(fichier) });
    } catch (err) {
      const texte =
        err instanceof SauvegardeInvalide ? err.message : 'Fichier illisible : ce n’est pas du JSON.';
      setMessage({ texte, erreur: true });
    }
  };

  const envoyer = async (action: () => ReturnType<typeof annulerRestaurationApi>, reussite: string) => {
    setEnvoi(true);
    setMessage(null);
    try {
      const r = await action();
      setCopie(r.copie);
      setLue(null);
      await executer(() => Promise.resolve(r.donnees));
      setMessage({ texte: reussite, erreur: false });
    } catch (err) {
      setMessage({ texte: `Restauration impossible : ${messageErreur(err)}`, erreur: true });
    } finally {
      setEnvoi(false);
    }
  };

  const resume = lue && lignesResume(lue.s.resume);
  return (
    <div className="restauration">
      <h4>Restaurer une sauvegarde</h4>
      <p className="note">
        Remplace le planning (modifications, demandes, échanges, souhaits, vacations MAR, corrections de
        fiche, congés et spécialités des chirurgiens) et la paie par ceux du fichier. Comptes, droits, journal
        et planning réel ne changent pas. L’état actuel est conservé : il peut être remis en place.
      </p>
      <label>
        Fichier de sauvegarde (.json){' '}
        <input
          type="file"
          accept=".json,application/json"
          disabled={envoi}
          onChange={(e) => void choisir(e)}
        />
      </label>
      {lue && resume && (
        <div className="apercu" aria-label="Aperçu de la sauvegarde">
          <p>
            <strong>
              Sauvegarde du {jourSauvegarde(lue.s.exporteLe)}
              {lue.s.exportePar ? `, faite par ${lue.s.exportePar}` : ''}
            </strong>{' '}
            ({lue.nom})
          </p>
          <p>Sera remplacé :</p>
          <ul>
            <li>Planning : {resume.planning}</li>
            <li>Paie : {resume.paie}</li>
          </ul>
          <button
            type="button"
            disabled={envoi}
            onClick={() =>
              void envoyer(
                () => restaurerSauvegardeApi(lue.fichier),
                `Sauvegarde du ${jourSauvegarde(lue.s.exporteLe)} restaurée (planning et paie).`,
              )
            }
          >
            Restaurer
          </button>{' '}
          <button type="button" className="secondaire" disabled={envoi} onClick={() => setLue(null)}>
            Annuler
          </button>
        </div>
      )}
      {copie && (
        <p className="note">
          Dernière restauration le {moment(copie.le)} par {copie.par} (sauvegarde du{' '}
          {jourSauvegarde(copie.exporteLe)}). L’état d’avant est conservé.{' '}
          <button
            type="button"
            className="secondaire"
            disabled={envoi}
            onClick={() =>
              void envoyer(
                annulerRestaurationApi,
                'Restauration annulée : planning et paie remis comme avant.',
              )
            }
          >
            Annuler la dernière restauration
          </button>
        </p>
      )}
      {message && (
        <p className={message.erreur ? 'erreur' : 'note'} role={message.erreur ? 'alert' : 'status'}>
          {message.texte}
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
