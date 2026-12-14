import { useState, type FormEvent } from 'react';
import {
  bornesMoisSouhaits,
  estEditeurIade,
  estEditeurMar,
  formatDateFr,
  joursAvantCloture,
  moisLabel,
  parseIsoDate,
  peutDecider,
  professionDuMode,
  souhaitTypes,
  souhaitsOuverts,
  souhaitsUtilises,
  type IsoDate,
  type Souhait,
  type TypePersonnel,
  libelleOnglet,
} from '@planning/domain';
import { configurerSouhaitsApi, deciderSouhaitApi, deposerSouhaitApi, type Moi } from '../api';
import { ErreurEdition } from '../composants/edition';
import { useEdition } from '../planning';
import { Statut, equipeDe } from './Demandes';

function Parametres() {
  const { donnees, executer, pret, envoi } = useEdition();
  const cfg = donnees.souhaitsCfg;
  return (
    <fieldset className="carte parametres">
      <legend>Paramètres du recueil</legend>
      <div className="formulaire grille-formulaire">
        <label>
          Mois concerné
          <input
            type="month"
            value={cfg.mois}
            disabled={!pret || envoi}
            onChange={(e) =>
              e.target.value && void executer(() => configurerSouhaitsApi({ mois: e.target.value }))
            }
          />
        </label>
        <label>
          Clôture le
          <input
            type="date"
            value={cfg.deadline}
            disabled={!pret || envoi}
            onChange={(e) =>
              e.target.value && void executer(() => configurerSouhaitsApi({ deadline: e.target.value }))
            }
          />
        </label>
        <label>
          Maximum par personne
          <input
            type="number"
            min={1}
            max={10}
            value={cfg.max}
            disabled={!pret || envoi}
            onChange={(e) => {
              const max = parseInt(e.target.value, 10);
              if (max > 0) void executer(() => configurerSouhaitsApi({ max }));
            }}
          />
        </label>
      </div>
    </fieldset>
  );
}

function FormulaireSouhait({ moi, role }: { moi: Moi; role: TypePersonnel }) {
  const { donnees, executer, pret, envoi } = useEdition();
  const editeur = peutDecider(moi.mode, role);
  const equipe = equipeDe(role);
  const types = souhaitTypes(role);
  const [name, setName] = useState(editeur ? equipe[0]! : moi.nom);
  const [date, setDate] = useState('');
  const [type, setType] = useState(types[0]!);
  const [comment, setComment] = useState('');
  const bornes = bornesMoisSouhaits(donnees.souhaitsCfg);

  const soumettre = async (e: FormEvent) => {
    e.preventDefault();
    if (await executer(() => deposerSouhaitApi({ name, date, type, comment }))) {
      setDate('');
      setComment('');
    }
  };

  return (
    <form className="formulaire grille-formulaire" onSubmit={(e) => void soumettre(e)}>
      {editeur ? (
        <label>
          Personne
          <select value={name} onChange={(e) => setName(e.target.value)}>
            {equipe.map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
      ) : (
        <p className="note">
          Pour : <strong>{moi.nom}</strong>
        </p>
      )}
      <label>
        Date
        <input
          type="date"
          required
          min={bornes.min}
          max={bornes.max}
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
      </label>
      <label>
        Souhait
        <select value={type} onChange={(e) => setType(e.target.value)}>
          {types.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </label>
      <label>
        Commentaire (facultatif)
        <input type="text" maxLength={300} value={comment} onChange={(e) => setComment(e.target.value)} />
      </label>
      <button type="submit" disabled={!pret || envoi}>
        Déposer le souhait
      </button>
    </form>
  );
}

function CarteSouhait({ sh, moi }: { sh: Souhait; moi: Moi }) {
  const { donnees, executer, pret, envoi } = useEdition();
  const decide = sh.status === 'en attente' && peutDecider(moi.mode, sh.role ?? 'iade');
  return (
    <li className={`carte demande bord-${sh.role ?? 'iade'}`}>
      <div className="carte-tete">
        <h4>
          {sh.name}{' '}
          <span className="note">
            · {souhaitsUtilises(donnees.souhaits, sh.name)}/{donnees.souhaitsCfg.max}
          </span>
        </h4>
        <Statut statut={sh.status} />
      </div>
      <p className="type-demande">{sh.type}</p>
      <p className="note">
        {parseIsoDate(sh.date).toLocaleDateString('fr-FR', {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
        })}
        {sh.comment ? ` · ${sh.comment}` : ''}
      </p>
      {decide && (
        <div className="actions">
          <button
            type="button"
            disabled={!pret || envoi}
            onClick={() => void executer(() => deciderSouhaitApi(sh.id!, 'accepté'))}
          >
            Accepter
          </button>
          <button
            type="button"
            className="danger"
            disabled={!pret || envoi}
            onClick={() => void executer(() => deciderSouhaitApi(sh.id!, 'refusé'))}
          >
            Refuser
          </button>
        </div>
      )}
    </li>
  );
}

/** Onglet « Souhaits » (« Mes souhaits » pour un lecteur) : recueil encadré d'un mois (date de clôture, nombre maximum), dépôt et décision. */
export function Souhaits({ moi, aujourdhui }: { moi: Moi; aujourdhui: IsoDate }) {
  const { donnees } = useEdition();
  const cfg = donnees.souhaitsCfg;
  // Ancienne appli : les comptes MAR voient les souhaits MAR, tous les autres ceux des IADE.
  const role: TypePersonnel = professionDuMode(moi.mode) ?? 'iade';
  const peutDeposer = professionDuMode(moi.mode) !== null;
  const ouvert = souhaitsOuverts(cfg, aujourdhui);
  const restants = joursAvantCloture(cfg, aujourdhui);
  const items = donnees.souhaits
    .filter((x) => (x.role ?? 'iade') === role)
    .sort((a, b) => (a.date < b.date ? -1 : 1));
  return (
    <section aria-labelledby="titre-souhaits">
      <h2 id="titre-souhaits">{libelleOnglet('souhaits', moi.mode)}</h2>
      <div className={ouvert ? 'carte recueil ouvert' : 'carte recueil clos'}>
        <h3>Planning de {moisLabel(cfg.mois)}</h3>
        <p>
          {ouvert ? (
            <>
              Recueil ouvert jusqu’au <strong>{formatDateFr(cfg.deadline)}</strong> ({restants} jour(s)
              restant(s))
            </>
          ) : (
            <>
              <strong>Recueil clôturé</strong> depuis le {formatDateFr(cfg.deadline)}
            </>
          )}{' '}
          · {cfg.max} souhaits maximum par personne.
        </p>
        <p className="note">
          Les souhaits sont pris en compte par les cadres, sans garantie : le planning reste validé par eux.
        </p>
      </div>
      {(estEditeurIade(moi.mode) || estEditeurMar(moi.mode)) && <Parametres />}
      {peutDeposer && (
        <>
          <h3>Déposer un souhait</h3>
          <FormulaireSouhait moi={moi} role={role} />
        </>
      )}
      <ErreurEdition />
      <h3>Souhaits {role === 'iade' ? 'IADE' : 'MAR'}</h3>
      {items.length === 0 ? (
        <p className="note">Aucun souhait déposé.</p>
      ) : (
        <ul className="cartes">
          {items.map((sh) => (
            <CarteSouhait key={String(sh.id ?? sh.name + sh.date)} sh={sh} moi={moi} />
          ))}
        </ul>
      )}
    </section>
  );
}
