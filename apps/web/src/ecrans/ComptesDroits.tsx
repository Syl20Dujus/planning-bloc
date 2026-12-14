import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  LIBELLES_ETAT_COMPTE,
  LONGUEUR_MIN_MOT_DE_PASSE,
  MODE_LABELS,
  MODE_PAR_DEFAUT,
  groupesComptes,
  identifiantPropose,
  peutRetirer,
  type Categorie,
  type Mode,
} from '@planning/domain';
import {
  creerPersonneApi,
  definirMotDePasseApi,
  lirePersonnesApi,
  messageErreur,
  modifierPersonneApi,
  reinitialiserMotDePasseApi,
  retirerPersonneApi,
  type ChampsCompte,
  type Compte,
  type Moi,
} from '../api';

type Message = { texte: string; erreur: boolean } | null;
type Agir = (action: () => Promise<unknown>, reussite: string) => Promise<boolean>;

/**
 * Onglet « Comptes et droits » (cadres IADE) : comptes de connexion des trois équipes, droits, coordonnées,
 * mots de passe provisoires. Porté de `renderDroitsTab` (js/12) ; l'ancienne appli n'éditait ici que le bloc.
 */
export function ComptesDroits({ moi }: { moi: Moi }) {
  const [comptes, setComptes] = useState<Compte[] | null>(null);
  const [message, setMessage] = useState<Message>(null);
  const [provisoire, setProvisoire] = useState<{ nom: string; motDePasse: string } | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [ouvert, setOuvert] = useState<number | null>(null);
  const [ajout, setAjout] = useState<Categorie | null>(null);

  const charger = useCallback(
    () =>
      lirePersonnesApi().then(setComptes, (e: unknown) =>
        setMessage({ texte: `Comptes indisponibles : ${messageErreur(e)}`, erreur: true }),
      ),
    [],
  );
  useEffect(() => {
    void charger();
  }, [charger]);

  const agir: Agir = async (action, reussite) => {
    setEnvoi(true);
    setMessage(null);
    setProvisoire(null);
    try {
      await action();
      setMessage({ texte: reussite, erreur: false });
      await charger();
      return true;
    } catch (e) {
      setMessage({ texte: messageErreur(e), erreur: true });
      return false;
    } finally {
      setEnvoi(false);
    }
  };

  const reinitialiser = async (c: Compte) => {
    let motDePasse = '';
    const ok = await agir(async () => {
      motDePasse = await reinitialiserMotDePasseApi(c.id);
    }, `Nouveau mot de passe provisoire pour ${c.nom}.`);
    if (ok) setProvisoire({ nom: c.nom, motDePasse });
  };

  return (
    <section aria-labelledby="titre-comptes" className="comptes">
      <h2 id="titre-comptes">Comptes et droits</h2>
      <p className="note">
        Chaque personne se connecte avec son identifiant. Les droits décident de ce qu’elle peut modifier ;
        les coordonnées ne sont visibles que des éditeurs et de la personne elle-même.
      </p>
      {message && (
        <p className={message.erreur ? 'erreur' : 'note'} role={message.erreur ? 'alert' : 'status'}>
          {message.texte}
        </p>
      )}
      {provisoire && (
        <p className="carte bord-primaire provisoire" role="status">
          Mot de passe provisoire de {provisoire.nom} : <strong>{provisoire.motDePasse}</strong>.
          Transmettez-le par un moyen sûr : il ne sera plus affiché, et devra être changé à la première
          connexion.
        </p>
      )}
      {comptes &&
        groupesComptes(comptes).map((g) => (
          <div key={g.categorie} className="carte">
            <table className="tableau">
              <caption>
                {g.titre} ({g.lignes.length})
              </caption>
              <thead>
                <tr>
                  <th scope="col">Nom</th>
                  <th scope="col">Identifiant</th>
                  <th scope="col">Droits</th>
                  <th scope="col">Compte</th>
                  <th scope="col">
                    <span className="visuellement-cache">Fiche</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {g.lignes.map(({ compte: c, etat, horsPlanning }) => [
                  <tr key={c.id}>
                    <th scope="row">
                      {c.nom}
                      {c.id === moi.id && ' (vous)'}
                      {horsPlanning && (
                        <span
                          className="note"
                          title="Aucun planning à ce nom : la personne se connecte sans planning à elle."
                        >
                          {' '}
                          — hors planning
                        </span>
                      )}
                    </th>
                    <td>{c.identifiant}</td>
                    <td>
                      <select
                        aria-label={`Droits de ${c.nom}`}
                        value={c.mode}
                        disabled={envoi}
                        onChange={(e) => {
                          const mode = e.target.value as Mode;
                          void agir(
                            () => modifierPersonneApi(c.id, { mode }),
                            `${c.nom} : ${MODE_LABELS[mode]}.`,
                          );
                        }}
                      >
                        {g.modes.map((m) => (
                          <option key={m} value={m}>
                            {MODE_LABELS[m]}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className={etat === 'actif' ? undefined : 'attention'}>
                      {LIBELLES_ETAT_COMPTE[etat]}
                    </td>
                    <td>
                      <button
                        type="button"
                        className="secondaire"
                        aria-expanded={ouvert === c.id}
                        aria-controls={`fiche-${c.id}`}
                        onClick={() => setOuvert(ouvert === c.id ? null : c.id)}
                      >
                        Fiche<span className="visuellement-cache"> de {c.nom}</span>
                      </button>
                    </td>
                  </tr>,
                  ouvert === c.id && (
                    <tr key={`${c.id}-fiche`} id={`fiche-${c.id}`}>
                      <td colSpan={5}>
                        <FicheCompte
                          compte={c}
                          moi={moi}
                          envoi={envoi}
                          agir={agir}
                          onReinitialiser={() => void reinitialiser(c)}
                          onRetire={() => setOuvert(null)}
                        />
                      </td>
                    </tr>
                  ),
                ])}
              </tbody>
            </table>
            {ajout === g.categorie ? (
              <NouveauCompte
                categorie={g.categorie}
                modes={g.modes}
                envoi={envoi}
                agir={agir}
                onFermer={() => setAjout(null)}
              />
            ) : (
              <button type="button" className="secondaire" onClick={() => setAjout(g.categorie)}>
                Ajouter une personne — {g.titre}
              </button>
            )}
          </div>
        ))}
    </section>
  );
}

/** Champs texte de la fiche, dans l'ordre d'affichage. */
const CHAMPS: readonly {
  cle: 'nom' | 'identifiant' | 'telephone' | 'courriel' | 'adresse';
  libelle: string;
  type?: string;
}[] = [
  // prettier-ignore
  { cle: 'nom', libelle: 'Nom' },
  { cle: 'identifiant', libelle: 'Identifiant' },
  { cle: 'telephone', libelle: 'Téléphone', type: 'tel' },
  { cle: 'courriel', libelle: 'E-mail', type: 'email' },
  { cle: 'adresse', libelle: 'Adresse postale' },
];

function FicheCompte({
  compte: c,
  moi,
  envoi,
  agir,
  onReinitialiser,
  onRetire,
}: {
  compte: Compte;
  moi: Moi;
  envoi: boolean;
  agir: Agir;
  onReinitialiser: () => void;
  onRetire: () => void;
}) {
  const [champs, setChamps] = useState<Record<string, string>>({
    nom: c.nom,
    identifiant: c.identifiant,
    telephone: c.telephone ?? '',
    courriel: c.courriel ?? '',
    adresse: c.adresse ?? '',
    dateEntree: c.dateEntree,
    anciennetePrecedente: String(c.anciennetePrecedente),
  });
  const [motDePasse, setMotDePasse] = useState('');
  const [retrait, setRetrait] = useState(false);
  const iade = c.categorie === 'iade';

  const enregistrer = (e: FormEvent) => {
    e.preventDefault();
    const modif: Record<string, string | number> = {};
    for (const { cle } of CHAMPS)
      if (champs[cle]!.trim() !== (c[cle] ?? '')) modif[cle] = champs[cle]!.trim();
    if (iade && champs.dateEntree !== c.dateEntree) modif.dateEntree = champs.dateEntree!;
    const anciennete = Number(champs.anciennetePrecedente);
    if (iade && anciennete !== c.anciennetePrecedente) modif.anciennetePrecedente = anciennete;
    void agir(() => modifierPersonneApi(c.id, modif as ChampsCompte), `Fiche de ${champs.nom} enregistrée.`);
  };
  const id = (cle: string) => `${cle}-${c.id}`;

  return (
    <div className="fiche-compte">
      <form className="champs-compte" onSubmit={enregistrer}>
        {CHAMPS.map(({ cle, libelle, type }) => (
          <label key={cle} htmlFor={id(cle)}>
            {libelle}
            <input
              id={id(cle)}
              type={type ?? 'text'}
              value={champs[cle]}
              required={cle === 'nom' || cle === 'identifiant'}
              onChange={(e) => setChamps({ ...champs, [cle]: e.target.value })}
            />
          </label>
        ))}
        {iade && (
          <>
            <label htmlFor={id('dateEntree')}>
              Date d’entrée
              <input
                id={id('dateEntree')}
                type="date"
                value={champs.dateEntree}
                onChange={(e) => setChamps({ ...champs, dateEntree: e.target.value })}
              />
            </label>
            <label htmlFor={id('anciennete')}>
              Ancienneté reprise (années)
              <input
                id={id('anciennete')}
                type="number"
                min={0}
                max={60}
                step={0.5}
                value={champs.anciennetePrecedente}
                onChange={(e) => setChamps({ ...champs, anciennetePrecedente: e.target.value })}
              />
            </label>
          </>
        )}
        <div className="actions">
          <button type="submit" disabled={envoi}>
            Enregistrer la fiche
          </button>
        </div>
      </form>

      <form
        className="champs-compte"
        onSubmit={(e) => {
          e.preventDefault();
          void agir(
            () => definirMotDePasseApi(c.id, motDePasse),
            c.id === moi.id
              ? 'Votre mot de passe est changé.'
              : `Mot de passe provisoire de ${c.nom} enregistré : à changer à sa prochaine connexion.`,
          ).then((ok) => ok && setMotDePasse(''));
        }}
      >
        <label htmlFor={id('mdp')}>
          Nouveau mot de passe ({LONGUEUR_MIN_MOT_DE_PASSE} caractères au moins)
          <input
            id={id('mdp')}
            type="password"
            autoComplete="new-password"
            minLength={LONGUEUR_MIN_MOT_DE_PASSE}
            required
            value={motDePasse}
            onChange={(e) => setMotDePasse(e.target.value)}
          />
        </label>
        <div className="actions">
          <button type="submit" className="secondaire" disabled={envoi}>
            Définir ce mot de passe
          </button>
          <button
            type="button"
            className="secondaire"
            disabled={envoi || !c.courriel}
            title={c.courriel ? undefined : 'Renseignez d’abord une adresse e-mail.'}
            onClick={onReinitialiser}
          >
            Générer un mot de passe provisoire
          </button>
        </div>
      </form>

      {peutRetirer(c.nom) && c.id !== moi.id && (
        <div className="actions">
          {retrait ? (
            <>
              <button
                type="button"
                className="danger"
                disabled={envoi}
                onClick={() =>
                  void agir(() => retirerPersonneApi(c.id), `Compte de ${c.nom} retiré.`).then(
                    (ok) => ok && onRetire(),
                  )
                }
              >
                Confirmer le retrait de {c.nom}
              </button>
              <button type="button" className="secondaire" onClick={() => setRetrait(false)}>
                Garder le compte
              </button>
            </>
          ) : (
            <button type="button" className="secondaire" onClick={() => setRetrait(true)}>
              Retirer le compte
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function NouveauCompte({
  categorie,
  modes,
  envoi,
  agir,
  onFermer,
}: {
  categorie: Categorie;
  modes: readonly Mode[];
  envoi: boolean;
  agir: Agir;
  onFermer: () => void;
}) {
  const [nom, setNom] = useState('');
  const [identifiant, setIdentifiant] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>(MODE_PAR_DEFAUT[categorie]);
  const [courriel, setCourriel] = useState('');
  const [motDePasse, setMotDePasse] = useState('');
  const ident = identifiant ?? identifiantPropose(nom);
  const id = (cle: string) => `nouveau-${categorie}-${cle}`;

  const creer = (e: FormEvent) => {
    e.preventDefault();
    void agir(
      async () => {
        const p = await creerPersonneApi({ nom: nom.trim(), identifiant: ident, categorie, mode, courriel });
        if (motDePasse) await definirMotDePasseApi(p.id, motDePasse);
      },
      motDePasse
        ? `Compte de ${nom.trim()} créé, avec un mot de passe provisoire.`
        : `Compte de ${nom.trim()} créé. Donnez-lui un mot de passe depuis sa fiche pour qu’il puisse se connecter.`,
    ).then((ok) => ok && onFermer());
  };

  return (
    <form className="champs-compte nouveau-compte" onSubmit={creer} aria-label="Nouvelle personne">
      <label htmlFor={id('nom')}>
        Nom
        <input id={id('nom')} required value={nom} onChange={(e) => setNom(e.target.value)} />
      </label>
      <label htmlFor={id('identifiant')}>
        Identifiant
        <input
          id={id('identifiant')}
          required
          value={ident}
          onChange={(e) => setIdentifiant(e.target.value)}
        />
      </label>
      <label htmlFor={id('mode')}>
        Droits
        <select id={id('mode')} value={mode} onChange={(e) => setMode(e.target.value as Mode)}>
          {modes.map((m) => (
            <option key={m} value={m}>
              {MODE_LABELS[m]}
            </option>
          ))}
        </select>
      </label>
      <label htmlFor={id('courriel')}>
        E-mail (facultatif)
        <input
          id={id('courriel')}
          type="email"
          value={courriel}
          onChange={(e) => setCourriel(e.target.value)}
        />
      </label>
      <label htmlFor={id('mdp')}>
        Mot de passe provisoire (facultatif)
        <input
          id={id('mdp')}
          type="password"
          autoComplete="new-password"
          minLength={LONGUEUR_MIN_MOT_DE_PASSE}
          value={motDePasse}
          onChange={(e) => setMotDePasse(e.target.value)}
        />
      </label>
      <div className="actions">
        <button type="submit" disabled={envoi}>
          Créer le compte
        </button>
        <button type="button" className="secondaire" onClick={onFermer}>
          Annuler
        </button>
      </div>
    </form>
  );
}
