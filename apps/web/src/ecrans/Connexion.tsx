import { useState, type FormEvent } from 'react';
import { messageErreur, seConnecter, type Moi } from '../api';

/** Écran de connexion (identifiant + mot de passe). */
export function Connexion({ onConnecte }: { onConnecte: (moi: Moi) => void }) {
  const [identifiant, setIdentifiant] = useState('');
  const [motDePasse, setMotDePasse] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);

  async function soumettre(e: FormEvent) {
    e.preventDefault();
    setEnvoi(true);
    setErreur(null);
    try {
      onConnecte(await seConnecter(identifiant, motDePasse));
    } catch (err) {
      setErreur(messageErreur(err));
      setEnvoi(false);
    }
  }

  return (
    <main className="page-auth">
      <form className="carte formulaire" onSubmit={soumettre} aria-labelledby="titre-connexion">
        <h1 id="titre-connexion">Planning Bloc Opératoire</h1>
        <p className="note">Connectez-vous avec l’identifiant fourni par votre cadre.</p>
        <label>
          Identifiant
          <input
            name="identifiant"
            autoComplete="username"
            required
            value={identifiant}
            onChange={(e) => setIdentifiant(e.target.value)}
          />
        </label>
        <label>
          Mot de passe
          <input
            name="motDePasse"
            type="password"
            autoComplete="current-password"
            required
            value={motDePasse}
            onChange={(e) => setMotDePasse(e.target.value)}
          />
        </label>
        {erreur && (
          <p role="alert" className="erreur">
            {erreur}
          </p>
        )}
        <button type="submit" disabled={envoi}>
          Se connecter
        </button>
      </form>
    </main>
  );
}
