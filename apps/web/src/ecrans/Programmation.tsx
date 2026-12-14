import { useState, type FormEvent } from 'react';
import {
  JOURS,
  JOUR_LABELS_FULL,
  ROOMS,
  formatDateFr,
  modificationsTriees,
  type Demi,
  type IsoDate,
  type JourOuvre,
  type Parite,
  type Secteur,
} from '@planning/domain';
import { programmerModification, supprimerModificationApi } from '../api';
import { ErreurEdition } from '../composants/edition';
import { useEdition } from '../planning';

const SECTEURS: readonly [Secteur, string][] = [
  ['bloc', 'Bloc général'],
  ['crori', 'Coro'],
  ['endo', 'Endoscopie'],
];

/** Programmation (éditeurs) : modification récurrente de la répartition générale et liste des modifications actives. */
export function Programmation({ date }: { date: IsoDate }) {
  const { donnees, executer, pret, envoi } = useEdition();
  const [secteur, setSecteur] = useState<Secteur>('bloc');
  const salles = ROOMS.filter((r) => r.sector === secteur);
  const [roomId, setRoomId] = useState<string>(salles[0]!.id);
  const [weekday, setWeekday] = useState<JourOuvre>('lundi');
  const [demi, setDemi] = useState<Demi>('matin');
  const [parity, setParity] = useState<Parite>('impaire');
  const [effectiveFrom, setEffectiveFrom] = useState<string>(date);
  const [chir, setChir] = useState('');
  const [staff, setStaff] = useState('');
  const liste = modificationsTriees(donnees.overrides);

  const soumettre = async (e: FormEvent) => {
    e.preventDefault();
    const ok = await executer(() =>
      programmerModification({
        roomId,
        weekday,
        demi,
        parity,
        effectiveFrom: effectiveFrom as IsoDate,
        chir,
        staff,
      }),
    );
    if (ok) {
      setChir('');
      setStaff('');
    }
  };

  return (
    <section aria-labelledby="titre-programmation">
      <h2 id="titre-programmation">Programme opératoire</h2>
      <h3>Modifier la répartition générale</h3>
      <p className="note">
        La modification s’applique chaque semaine de la parité choisie, à partir de la date choisie, sur le
        jour et le créneau sélectionnés — jusqu’à nouvelle modification.
      </p>
      <form className="formulaire grille-formulaire" onSubmit={(e) => void soumettre(e)}>
        <label>
          Secteur
          <select
            value={secteur}
            onChange={(e) => {
              const s = e.target.value as Secteur;
              setSecteur(s);
              setRoomId(ROOMS.find((r) => r.sector === s)!.id);
            }}
          >
            {SECTEURS.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <label>
          Salle
          <select value={roomId} onChange={(e) => setRoomId(e.target.value)}>
            {salles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Jour
          <select value={weekday} onChange={(e) => setWeekday(e.target.value as JourOuvre)}>
            {JOURS.map((j) => (
              <option key={j} value={j}>
                {JOUR_LABELS_FULL[j]}
              </option>
            ))}
          </select>
        </label>
        <label>
          Créneau
          <select value={demi} onChange={(e) => setDemi(e.target.value as Demi)}>
            <option value="matin">Matin</option>
            <option value="apresmidi">Après-midi</option>
          </select>
        </label>
        <label>
          Semaine
          <select value={parity} onChange={(e) => setParity(e.target.value as Parite)}>
            <option value="impaire">Semaine impaire</option>
            <option value="paire">Semaine paire</option>
          </select>
        </label>
        <label>
          À partir du
          <input
            type="date"
            required
            value={effectiveFrom}
            onChange={(e) => setEffectiveFrom(e.target.value)}
          />
        </label>
        <label>
          Chirurgien / médecin
          <input
            type="text"
            required
            maxLength={120}
            placeholder="ex : Dr Nouveau"
            value={chir}
            onChange={(e) => setChir(e.target.value)}
          />
        </label>
        <label>
          Personnel affecté
          <input
            type="text"
            maxLength={120}
            placeholder="ex : IADE 3 ou un nom"
            value={staff}
            onChange={(e) => setStaff(e.target.value)}
          />
        </label>
        <button type="submit" disabled={!pret || envoi}>
          Appliquer à partir de cette date
        </button>
      </form>
      <ErreurEdition />
      <h3>Modifications actives</h3>
      {liste.length === 0 ? (
        <p className="note">Aucune modification active pour le moment.</p>
      ) : (
        <ul className="cartes">
          {liste.map((o) => (
            <li key={String(o.id)} className="carte">
              <h4>
                {ROOMS.find((r) => r.id === o.roomId)?.label ?? o.roomId} · {JOUR_LABELS_FULL[o.weekday]}{' '}
                {o.demi === 'matin' ? 'matin' : 'après-midi'}
              </h4>
              <p className="chirurgien">{o.chir}</p>
              <p>{o.staff}</p>
              <p className="note">
                {o.once
                  ? `Le ${formatDateFr(o.effectiveFrom)} uniquement — correction manuelle de la répartition automatique`
                  : `Semaine ${o.parity} — chaque semaine ${o.parity} à partir du ${formatDateFr(o.effectiveFrom)}`}
              </p>
              <button
                type="button"
                className="danger"
                disabled={!pret || envoi}
                onClick={() => void executer(() => supprimerModificationApi(o.id))}
              >
                Supprimer cette modification
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
