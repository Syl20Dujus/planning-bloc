import { useState, type FormEvent } from 'react';
import { LONGUEUR_MIN_MOT_DE_PASSE } from '@planning/domain';
import { changerMotDePasse, messageErreur, type Moi } from '../api';

/**
 * Changement du mot de passe : obligatoire tant que le mot de passe temporaire n'a pas été remplacé
 * (l'API refuse alors toute autre route), ou à la demande.
 */
export function ChangementMotDePasse({
  moi,
  onChange,
  onAnnuler,
}: {
  moi: Moi;
  onChange: () => void;
  onAnnuler?: (() => void) | undefined;
}) {
  const [actuel, setActuel] = useState('');
  const [nouveau, setNouveau] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);

  async function soumettre(e: FormEvent) {
    e.preventDefault();
    if (nouveau.length < LONGUEUR_MIN_MOT_DE_PASSE) {
      setErreur(`Le nouveau mot de passe doit contenir au moins ${LONGUEUR_MIN_MOT_DE_PASSE} caractères.`);
      return;
    }
    if (nouveau !== confirmation) {
      setErreur('Les deux saisies du nouveau mot de passe diffèrent.');
      return;
    }
    if (nouveau === actuel) {
      setErreur('Choisissez un mot de passe différent de l’actuel.');
      return;
    }
    setEnvoi(true);
    setErreur(null);
    try {
      await changerMotDePasse(actuel, nouveau);
      onChange();
    } catch (err) {
      setErreur(messageErreur(err));
      setEnvoi(false);
    }
  }

  return (
    <main className="page-auth">
      <form className="carte formulaire" onSubmit={soumettre} aria-labelledby="titre-mdp">
        <h1 id="titre-mdp">Nouveau mot de passe</h1>
        <p className="note">
          {moi.doitChangerMotDePasse
            ? `Bonjour ${moi.nom}, votre mot de passe est temporaire : choisissez-en un personnel pour continuer.`
            : `${moi.nom}, choisissez un nouveau mot de passe.`}
        </p>
        <label>
          {moi.doitChangerMotDePasse ? 'Mot de passe temporaire' : 'Mot de passe actuel'}
          <input
            type="password"
            autoComplete="current-password"
            required
            value={actuel}
            onChange={(e) => setActuel(e.target.value)}
          />
        </label>
        <label>
          Nouveau mot de passe
          <input
            type="password"
            autoComplete="new-password"
            required
            aria-describedby="aide-mdp"
            value={nouveau}
            onChange={(e) => setNouveau(e.target.value)}
          />
        </label>
        <p id="aide-mdp" className="note">
          Au moins {LONGUEUR_MIN_MOT_DE_PASSE} caractères.
        </p>
        <label>
          Confirmation du nouveau mot de passe
          <input
            type="password"
            autoComplete="new-password"
            required
            value={confirmation}
            onChange={(e) => setConfirmation(e.target.value)}
          />
        </label>
        {erreur && (
          <p role="alert" className="erreur">
            {erreur}
          </p>
        )}
        <div className="actions">
          <button type="submit" disabled={envoi}>
            Enregistrer
          </button>
          {onAnnuler && (
            <button type="button" className="secondaire" onClick={onAnnuler}>
              Annuler
            </button>
          )}
        </div>
      </form>
    </main>
  );
}
