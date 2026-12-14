import { useState, type FormEvent } from 'react';
import {
  HORAIRES,
  MAR_EX_SLOTS,
  erreurOffre,
  exchangeTitle,
  formatDateFr,
  parseIsoDate,
  peutDecider,
  professionDuMode,
  slotLabel,
  type DonneesPlanning,
  type Echange,
  type IsoDate,
  type TypePersonnel,
} from '@planning/domain';
import {
  deciderEchangeApi,
  deposerEchangeApi,
  deposerOffreApi,
  reprendreOffreApi,
  repondreEchangeApi,
  retirerEchangeApi,
  type Moi,
} from '../api';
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
  const [ouvert, setOuvert] = useState(false);
  const defaut = options[0]![0];
  const cF = codeFrom ?? tenu(from, dateFrom) ?? defaut;
  const cT = codeTo ?? tenu(to, dateTo) ?? defaut;
  const x = { from, dateFrom, codeFrom: cF, to, dateTo, codeTo: cT };
  const pretAVerifier = ouvert ? !!dateFrom : !!(dateFrom && dateTo);
  const err = !pretAVerifier
    ? null
    : ouvert
      ? erreurOffre(P, { role, from, dateFrom, codeFrom: cF })
      : P.exchangeError(role, from, dateFrom, cF, to, dateTo, cT);

  const soumettre = async (e: FormEvent) => {
    e.preventDefault();
    const ok = await executer(() =>
      ouvert ? deposerOffreApi({ from, dateFrom, codeFrom: cF, motif }) : deposerEchangeApi({ ...x, motif }),
    );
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
      <fieldset className="pleine-largeur choix-echange">
        <legend>À qui ?</legend>
        <label>
          <input type="radio" name="destinataire" checked={!ouvert} onChange={() => setOuvert(false)} />
          Un collègue précis (il devra accepter)
        </label>
        <label>
          <input type="radio" name="destinataire" checked={ouvert} onChange={() => setOuvert(true)} />
          Toute l’équipe (le premier qui reprend propose un de ses créneaux)
        </label>
      </fieldset>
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
      {!ouvert && (
        <>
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
        </>
      )}
      <label className="pleine-largeur">
        Motif (facultatif)
        <input type="text" maxLength={300} value={motif} onChange={(e) => setMotif(e.target.value)} />
      </label>
      {pretAVerifier && (
        <p className={err ? 'erreur pleine-largeur' : 'note pleine-largeur'} role="status">
          {err ??
            (ouvert
              ? `Offre visible par toute l’équipe : ${slotLabel(role, cF)} le ${jourLong(dateFrom)}.`
              : `Après l’échange : ${apresEchange(role, x)}`)}
        </p>
      )}
      <button type="submit" disabled={!pret || envoi || !!err}>
        {ouvert ? 'Publier l’offre' : 'Proposer l’échange'}
      </button>
    </form>
  );
}

/** Où en est l'accord du collègue (bourse aux échanges, étape 7c). */
export function etatAccord(x: Echange): string | null {
  if (x.status !== 'en attente') return null;
  if (x.ouvert && !x.to) return 'Offre ouverte : en attente d’un collègue';
  if (x.accord === 'attendu') return `En attente de l’accord de ${x.to}`;
  if (x.accord === 'accepté') return `${x.to} est d’accord : à valider par le cadre`;
  return null;
}

/** Reprise d'une offre ouverte : la personne donne un de ses créneaux en retour. */
function ReprendreOffre({ x, moi }: { x: Echange; moi: Moi }) {
  const { executer, pret, envoi } = useEdition();
  const P = usePlanning();
  const { options, tenu } = useCreneaux(x.role);
  const [dateTo, setDateTo] = useState('');
  const [codeTo, setCodeTo] = useState<string | null>(null);
  const cT = codeTo ?? tenu(moi.nom, dateTo) ?? options[0]![0];
  const err = dateTo
    ? P.exchangeError(x.role, x.from ?? '', x.dateFrom ?? '', x.codeFrom ?? '', moi.nom, dateTo, cT)
    : null;
  const id = `reprise-${String(x.id)}`;
  return (
    <form
      className="reprise"
      aria-label={`Reprendre l’offre de ${x.from}`}
      onSubmit={(e) => {
        e.preventDefault();
        void executer(() => reprendreOffreApi(x.id, { dateTo, codeTo: cT }));
      }}
    >
      <label htmlFor={`${id}-date`}>En échange, mon jour</label>
      <input
        id={`${id}-date`}
        type="date"
        required
        value={dateTo}
        onChange={(e) => (setDateTo(e.target.value), setCodeTo(null))}
      />
      <label htmlFor={`${id}-code`}>Mon créneau</label>
      <select id={`${id}-code`} value={cT} onChange={(e) => setCodeTo(e.target.value)}>
        {options.map(([k, l]) => (
          <option key={k} value={k}>
            {l}
          </option>
        ))}
      </select>
      <button type="submit" disabled={!pret || envoi || !dateTo || !!err}>
        Reprendre
      </button>
      {err && (
        <p className="erreur" role="status">
          {err}
        </p>
      )}
    </form>
  );
}

function CarteEchange({ x, moi }: { x: Echange; moi: Moi }) {
  const { executer, pret, envoi } = useEdition();
  const enAttente = x.status === 'en attente';
  const decide = enAttente && peutDecider(moi.mode, x.role);
  const repond = enAttente && x.accord === 'attendu' && !!x.to && x.to === moi.nom;
  const auteur = enAttente && x.from === moi.nom && professionDuMode(moi.mode) === x.role;
  const reprend = enAttente && !!x.ouvert && !x.to && !auteur && professionDuMode(moi.mode) === x.role;
  const avecCreneaux = !!x.dateFrom && x.codeFrom !== undefined && !!x.to;
  const accord = etatAccord(x);
  const bouton = (
    libelle: string,
    action: () => Promise<DonneesPlanning>,
    classe?: string,
    desactive = false,
  ) => (
    <button
      type="button"
      className={classe}
      disabled={!pret || envoi || desactive}
      onClick={() => void executer(action)}
    >
      {libelle}
    </button>
  );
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
        </>
      ) : x.ouvert ? (
        <p>
          {x.from} cède : {formatDateFr(x.dateFrom)}, {slotLabel(x.role, x.codeFrom)}
        </p>
      ) : (
        <p className="note">{x.detail}</p>
      )}
      {x.motif && <p className="note">Motif : {x.motif}</p>}
      {accord && <p className="accord">{accord}</p>}
      {reprend && <ReprendreOffre x={x} moi={moi} />}
      {(repond || decide || auteur) && (
        <div className="actions">
          {repond && bouton('J’accepte', () => repondreEchangeApi(x.id, true))}
          {repond && bouton('Je refuse', () => repondreEchangeApi(x.id, false), 'danger')}
          {decide &&
            bouton('Valider', () => deciderEchangeApi(x.id, 'validé'), undefined, x.accord === 'attendu')}
          {decide && bouton('Refuser', () => deciderEchangeApi(x.id, 'refusé'), 'danger')}
          {auteur && bouton('Retirer', () => retirerEchangeApi(x.id), 'secondaire')}
        </div>
      )}
    </li>
  );
}

function ListeEchanges({ items, moi, vide }: { items: readonly Echange[]; moi: Moi; vide: string }) {
  return items.length === 0 ? (
    <p className="note">{vide}</p>
  ) : (
    <ul className="cartes">
      {items.map((x) => (
        <CarteEchange key={String(x.id)} x={x} moi={moi} />
      ))}
    </ul>
  );
}

/**
 * Onglet « Échanges » : proposer un jour contre un autre à un collègue (qui accepte) ou à toute l'équipe (bourse),
 * puis décision du cadre.
 */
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
  const enAttente = (x: Echange) => x.status === 'en attente';
  const aMoi = items.filter((x) => enAttente(x) && x.accord === 'attendu' && x.to === moi.nom);
  const ouvertes = items.filter((x) => enAttente(x) && x.ouvert && !x.to);
  const autres = items.filter((x) => !aMoi.includes(x) && !ouvertes.includes(x));
  return (
    <section aria-labelledby="titre-echanges">
      <h2 id="titre-echanges">Échanges</h2>
      <h3>Proposer un échange</h3>
      <p className="note">
        Un jour contre un autre : le collègue donne son accord, puis le cadre valide. Une offre ouverte à
        toute l’équipe est reprise par le premier collègue disponible.
      </p>
      <FormulaireEchange moi={moi} role={role} />
      <ErreurEdition />
      {aMoi.length > 0 && (
        <>
          <h3>Proposés à moi</h3>
          <ListeEchanges items={aMoi} moi={moi} vide="" />
        </>
      )}
      <h3>Ouverts à toute l’équipe</h3>
      <ListeEchanges items={ouvertes} moi={moi} vide="Aucune offre ouverte pour le moment." />
      <h3>Demandes d’échange — {titre}</h3>
      <ListeEchanges items={autres} moi={moi} vide="Aucune demande d’échange pour le moment." />
    </section>
  );
}
