import { useState, type FormEvent } from 'react';
import {
  HORAIRES,
  MAR_EX_SLOTS,
  exchangeTitle,
  formatDateFr,
  parseIsoDate,
  peutDecider,
  professionDuMode,
  slotLabel,
  type Echange,
  type IsoDate,
  type TypePersonnel,
} from '@planning/domain';
import { deciderEchangeApi, deposerEchangeApi, type Moi } from '../api';
import { ErreurEdition } from '../composants/edition';
import { useEdition, usePlanning } from '../planning';
import { Statut, equipeDe } from './Demandes';

const jourLong = (iso: IsoDate) =>
  parseIsoDate(iso).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });

/** Ce que chacun fait après l'échange (même jour : horaires intervertis ; sinon chacun prend le créneau de l'autre). */
export function apresEchange(
  role: string,
  x: { from: string; dateFrom: IsoDate; codeFrom: string; to: string; dateTo: IsoDate; codeTo: string },
): string {
  const q = (c: string) => `« ${slotLabel(role, c)} »`;
  return x.dateFrom === x.dateTo
    ? `Le ${jourLong(x.dateFrom)}, ${x.to} prend le créneau ${q(x.codeFrom)} et ${x.from} prend le créneau ${q(x.codeTo)}.`
    : `${x.to} prend le créneau ${q(x.codeFrom)} du ${jourLong(x.dateFrom)} à la place de ${x.from} ; ${x.from} prend le créneau ${q(x.codeTo)} du ${jourLong(x.dateTo)} à la place de ${x.to}.`;
}

/** Créneaux proposés et créneau tenu ce jour-là par la personne (horaire prévu IADE, vacation MAR). */
function useCreneaux(role: TypePersonnel) {
  const P = usePlanning();
  const { donnees } = useEdition();
  const options: readonly (readonly [string, string])[] =
    role === 'iade' ? HORAIRES.map((h) => [h.code, slotLabel('iade', h.code)] as const) : MAR_EX_SLOTS;
  const tenu = (n: string, iso: string): string | null => {
    if (!iso) return null;
    if (role === 'iade') return P.iadeScheduledCode(n, iso);
    const v = donnees.marExtra[iso] as Record<string, unknown> | undefined;
    return MAR_EX_SLOTS.find(([k]) => v?.[k] === n)?.[0] ?? 'salle';
  };
  return { options, tenu };
}

function FormulaireEchange({ moi, role }: { moi: Moi; role: TypePersonnel }) {
  const { executer, pret, envoi } = useEdition();
  const P = usePlanning();
  const equipe = equipeDe(role);
  const editeur = peutDecider(moi.mode, role);
  const { options, tenu } = useCreneaux(role);
  const [from, setFrom] = useState(editeur ? equipe[0]! : moi.nom);
  const [to, setTo] = useState(equipe.find((n) => n !== from)!);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [codeFrom, setCodeFrom] = useState<string | null>(null);
  const [codeTo, setCodeTo] = useState<string | null>(null);
  const [motif, setMotif] = useState('');
  const defaut = options[0]![0];
  const cF = codeFrom ?? tenu(from, dateFrom) ?? defaut;
  const cT = codeTo ?? tenu(to, dateTo) ?? defaut;
  const x = { from, dateFrom, codeFrom: cF, to, dateTo, codeTo: cT };
  const pretAVerifier = dateFrom && dateTo;
  const err = pretAVerifier ? P.exchangeError(role, from, dateFrom, cF, to, dateTo, cT) : null;

  const soumettre = async (e: FormEvent) => {
    e.preventDefault();
    const ok = await executer(() => deposerEchangeApi({ ...x, motif }));
    if (ok) {
      setDateFrom('');
      setDateTo('');
      setCodeFrom(null);
      setCodeTo(null);
      setMotif('');
    }
  };

  const select = (valeur: string, onChange: (v: string) => void, libelle: string) => (
    <label>
      {libelle}
      <select value={valeur} onChange={(e) => onChange(e.target.value)}>
        {options.map(([k, l]) => (
          <option key={k} value={k}>
            {l}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <form className="formulaire grille-formulaire" onSubmit={(e) => void soumettre(e)}>
      {editeur ? (
        <label>
          Je cède mon créneau (personne)
          <select value={from} onChange={(e) => setFrom(e.target.value)}>
            {equipe.map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
      ) : (
        <p className="note">
          Demandeur : <strong>{moi.nom}</strong>
        </p>
      )}
      <label>
        Le
        <input
          type="date"
          required
          value={dateFrom}
          onChange={(e) => (setDateFrom(e.target.value), setCodeFrom(null))}
        />
      </label>
      {select(cF, setCodeFrom, 'Mon créneau')}
      <label>
        Avec
        <select value={to} onChange={(e) => (setTo(e.target.value), setCodeTo(null))}>
          {equipe
            .filter((n) => n !== from)
            .map((n) => (
              <option key={n}>{n}</option>
            ))}
        </select>
      </label>
      <label>
        Son jour
        <input
          type="date"
          required
          value={dateTo}
          onChange={(e) => (setDateTo(e.target.value), setCodeTo(null))}
        />
      </label>
      {select(cT, setCodeTo, 'Son créneau')}
      <label className="pleine-largeur">
        Motif (facultatif)
        <input type="text" maxLength={300} value={motif} onChange={(e) => setMotif(e.target.value)} />
      </label>
      {pretAVerifier && (
        <p className={err ? 'erreur pleine-largeur' : 'note pleine-largeur'} role="status">
          {err ?? `Après l’échange : ${apresEchange(role, x)}`}
        </p>
      )}
      <button type="submit" disabled={!pret || envoi || !!err}>
        Proposer l’échange
      </button>
    </form>
  );
}

function CarteEchange({ x, moi }: { x: Echange; moi: Moi }) {
  const { executer, pret, envoi } = useEdition();
  const decide = x.status === 'en attente' && peutDecider(moi.mode, x.role);
  const avecCreneaux = !!x.dateFrom && x.codeFrom !== undefined;
  return (
    <li className={`carte demande bord-${x.role}`}>
      <div className="carte-tete">
        <h4>⇄ {exchangeTitle(x)}</h4>
        <Statut statut={x.status} />
      </div>
      {avecCreneaux ? (
        <>
          <p>
            {x.from} : {formatDateFr(x.dateFrom)}, {slotLabel(x.role, x.codeFrom)} ⇄ {x.to} :{' '}
            {formatDateFr(x.dateTo)}, {slotLabel(x.role, x.codeTo)}
          </p>
          <p className="note">
            {apresEchange(x.role, {
              from: x.from ?? '',
              dateFrom: x.dateFrom!,
              codeFrom: x.codeFrom!,
              to: x.to ?? '',
              dateTo: x.dateTo ?? x.dateFrom!,
              codeTo: x.codeTo ?? '',
            })}
          </p>
          {x.motif && <p className="note">Motif : {x.motif}</p>}
        </>
      ) : (
        <p className="note">{x.detail}</p>
      )}
      {decide && (
        <div className="actions">
          <button
            type="button"
            disabled={!pret || envoi}
            onClick={() => void executer(() => deciderEchangeApi(x.id, 'validé'))}
          >
            Valider
          </button>
          <button
            type="button"
            className="danger"
            disabled={!pret || envoi}
            onClick={() => void executer(() => deciderEchangeApi(x.id, 'refusé'))}
          >
            Refuser
          </button>
        </div>
      )}
    </li>
  );
}

/** Onglet « Échanges » : proposer un jour contre un autre, et demandes d'échange de sa profession. */
export function Echanges({ moi }: { moi: Moi }) {
  const { donnees } = useEdition();
  const role = professionDuMode(moi.mode);
  if (!role)
    return (
      <section aria-labelledby="titre-echanges">
        <h2 id="titre-echanges">Échanges</h2>
        <p className="note">Ce rôle n’a pas accès au détail des demandes d’échange par profession.</p>
      </section>
    );
  const titre = role === 'iade' ? 'IADE' : 'MAR';
  const items = donnees.exchanges.filter((x) => x.role === role);
  return (
    <section aria-labelledby="titre-echanges">
      <h2 id="titre-echanges">Échanges</h2>
      <h3>Proposer un échange</h3>
      <p className="note">
        Un jour contre un autre : chacun fait le créneau de l’autre, après validation par le cadre.
      </p>
      <FormulaireEchange moi={moi} role={role} />
      <ErreurEdition />
      <h3>Demandes d’échange — {titre}</h3>
      {items.length === 0 ? (
        <p className="note">Aucune demande d’échange pour le moment.</p>
      ) : (
        <ul className="cartes">
          {items.map((x) => (
            <CarteEchange key={String(x.id)} x={x} moi={moi} />
          ))}
        </ul>
      )}
    </section>
  );
}
