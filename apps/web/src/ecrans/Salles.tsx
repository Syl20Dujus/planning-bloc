import { useState } from 'react';
import { jourSalles, libelleSemaine, type Demi, type IsoDate, type Secteur } from '@planning/domain';
import { Choix, EtiquetteSpecialite, PersonnelCase, SelecteurDate } from '../composants/communs';
import { usePlanning } from '../planning';

const TITRES: Record<Secteur, string> = {
  bloc: 'Bloc général',
  crori: 'Coronarographie',
  endo: 'Endoscopie',
};

/** Salles d'un secteur pour une demi-journée (`renderRooms`, en lecture). */
export function Salles({
  secteur,
  date,
  onDate,
}: {
  secteur: Secteur;
  date: IsoDate;
  onDate: (iso: IsoDate) => void;
}) {
  const P = usePlanning();
  const [demi, setDemi] = useState<Demi>('matin');
  const jour = jourSalles(P, date, demi, secteur);
  return (
    <section aria-labelledby="titre-salles">
      <h2 id="titre-salles">{TITRES[secteur]}</h2>
      <div className="barre">
        <SelecteurDate date={date} onChange={onDate} />
        <Choix
          libelle="Demi-journée"
          valeur={demi}
          options={[
            ['matin', 'Matin'],
            ['apresmidi', 'Après-midi'],
          ]}
          onChange={setDemi}
        />
      </div>
      <p className="note">{libelleSemaine(date)}</p>
      {jour.kind === 'ferie' && (
        <p role="status" className="bandeau ferie">
          Jour férié : {jour.ferie} — bloc fermé.
        </p>
      )}
      {jour.kind === 'weekend' && (
        <p className="note">
          Pas de programmation type le week-end dans ce roulement — sélectionnez un jour de semaine (lundi à
          vendredi).
        </p>
      )}
      {jour.kind === 'jour' && (
        <ul className="cartes">
          {jour.cartes.map((c) => (
            <li
              key={c.room.id}
              className={`carte salle${c.manquant ? ' a-pourvoir' : ''}`}
              style={c.specialite ? { borderLeftColor: c.specialite.color } : undefined}
            >
              <h3>{c.room.label}</h3>
              <p className={c.cell.chir ? 'chirurgien' : 'chirurgien vide'}>
                {c.cell.chir || 'Non programmé'}
              </p>
              {c.specialite && <EtiquetteSpecialite spec={c.specialite} />}
              <div className="personnel">
                <PersonnelCase c={c} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
