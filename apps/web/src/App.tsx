import { useEffect, useState } from 'react';
import { lireMoi, messageErreur, seDeconnecter, type Moi } from './api';
import { ChangementMotDePasse } from './ecrans/ChangementMotDePasse';
import { Connexion } from './ecrans/Connexion';
import { Coquille } from './ecrans/Coquille';

type Session =
  | { etat: 'chargement' }
  | { etat: 'erreur'; message: string }
  | { etat: 'anonyme' }
  | { etat: 'connecte'; moi: Moi };

/**
 * Racine : lit la session (cookie httpOnly) auprès de l'API, puis affiche la connexion, le changement obligatoire
 * du mot de passe temporaire, ou l'application.
 */
export function App({ aujourdhui = new Date() }: { aujourdhui?: Date }) {
  const [session, setSession] = useState<Session>({ etat: 'chargement' });
  const [changerMdp, setChangerMdp] = useState(false);

  const recharger = () =>
    lireMoi().then(
      (moi) => setSession(moi ? { etat: 'connecte', moi } : { etat: 'anonyme' }),
      (e: unknown) => setSession({ etat: 'erreur', message: messageErreur(e) }),
    );

  useEffect(() => {
    void recharger();
  }, []);

  if (session.etat === 'chargement')
    return (
      <main className="page-auth">
        <p role="status">Chargement…</p>
      </main>
    );
  if (session.etat === 'erreur')
    return (
      <main className="page-auth">
        <h1>Planning Bloc Opératoire</h1>
        <p role="alert" className="erreur">
          {session.message}
        </p>
        <button type="button" onClick={() => void recharger()}>
          Réessayer
        </button>
      </main>
    );
  if (session.etat === 'anonyme')
    return <Connexion onConnecte={(moi) => setSession({ etat: 'connecte', moi })} />;

  const { moi } = session;
  if (moi.doitChangerMotDePasse || changerMdp)
    return (
      <ChangementMotDePasse
        moi={moi}
        onChange={() => {
          setChangerMdp(false);
          void recharger();
        }}
        onAnnuler={moi.doitChangerMotDePasse ? undefined : () => setChangerMdp(false)}
      />
    );
  return (
    <Coquille
      moi={moi}
      aujourdhui={aujourdhui}
      onChangerMotDePasse={() => setChangerMdp(true)}
      onDeconnexion={() => {
        void seDeconnecter().finally(() => setSession({ etat: 'anonyme' }));
      }}
    />
  );
}
