import { useState } from 'react';
import {
  dayKeyFromDate,
  isIadeGeneric,
  jourSalles,
  libelleSemaine,
  menuAffectation,
  menuChirurgien,
  parseIsoDate,
  type CarteSalle,
  type Demi,
  type IsoDate,
  type Secteur,
} from '@planning/domain';
import { affecter } from '../api';
import { Choix, EtiquetteSpecialite, PersonnelCase, SelecteurDate } from '../composants/communs';
import { ErreurEdition, MenuDeroulant, Reperes } from '../composants/edition';
import { useEdition, usePlanning } from '../planning';

const TITRES: Record<Secteur, string> = {
  bloc: 'Bloc général',
  crori: 'Coronarographie',
  endo: 'Endoscopie',
};

/** Salles d'un secteur pour une demi-journée (`renderRooms`) ; les éditeurs modifient les cases par menus. */
export function Salles({
  secteur,
  date,
  onDate,
  editeur = false,
}: {
  secteur: Secteur;
  date: IsoDate;
  onDate: (iso: IsoDate) => void;
  editeur?: boolean;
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
      {editeur && <ErreurEdition />}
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
              {editeur && !c.cell.reel ? (
                <CaseEditable c={c} date={date} demi={demi} />
              ) : (
                <>
                  <p className={c.cell.chir ? 'chirurgien' : 'chirurgien vide'}>
                    {c.cell.chir || 'Non programmé'}
                  </p>
                  {c.specialite && <EtiquetteSpecialite spec={c.specialite} />}
                  <div className="personnel">
                    <PersonnelCase c={c} />
                  </div>
                  {editeur && <RepereCase c={c} date={date} demi={demi} />}
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function RepereCase({ c, date, demi }: { c: CarteSalle; date: IsoDate; demi: Demi }) {
  const P = usePlanning();
  const key = dayKeyFromDate(parseIsoDate(date));
  return <Reperes liste={P.cellIssues(date, key, demi, c.room.id, c.cell)} />;
}

/** Case modifiable : chirurgien, personnel (ou poste à pourvoir avec remplaçants compatibles), repères. */
function CaseEditable({ c, date, demi }: { c: CarteSalle; date: IsoDate; demi: Demi }) {
  const P = usePlanning();
  const { executer, pret, envoi } = useEdition();
  const { cell, room } = c;
  const key = dayKeyFromDate(parseIsoDate(date))!;
  const envoyer = (champ: 'chir' | 'staff', valeur: string) =>
    void executer(() => affecter({ iso: date, demi, roomId: room.id, champ, valeur }));
  const aPersonnel = !!cell.staff && cell.staff !== '—';
  const typePoste = c.manquant ? c.staffType : null;
  const isIade = aPersonnel ? c.staffType === 'iade' : typePoste === 'iade';
  const suggestions =
    typePoste && c.manquant
      ? P.suggestReplacements(typePoste, { roomId: room.id, dayKey: key, demi, iso: date, cell }).ok
      : [];
  return (
    <>
      <MenuDeroulant
        libelle={`Chirurgien — ${room.label}`}
        menu={menuChirurgien(cell.chir || '', false, P.etat.chirurgiens)}
        onChange={(v) => envoyer('chir', v)}
        className="menu-affectation chirurgien"
      />
      {c.specialite && <EtiquetteSpecialite spec={c.specialite} />}
      <div className="personnel">
        {c.manquant && <PersonnelCase c={c} />}
        {(aPersonnel || typePoste) && (
          <MenuDeroulant
            libelle={`${isIade ? 'IADE' : 'MAR'} — ${room.label}`}
            menu={menuAffectation(P, {
              valeur: aPersonnel ? cell.staff : '',
              isIade,
              iso: date,
              roomId: room.id,
              chir: cell.chir,
              demi,
            })}
            onChange={(v) => (aPersonnel || v) && envoyer('staff', v)}
            className={`menu-affectation ${isIade ? 'iade' : 'mar'}`}
          />
        )}
        {aPersonnel && cell.exchangedFrom && (
          <div className="echange">⇄ Échange validé · à la place de {cell.exchangedFrom}</div>
        )}
      </div>
      {suggestions.length > 0 && (
        <div className="suggestions" role="group" aria-label={`Remplaçants compatibles — ${room.label}`}>
          <span className="note">Remplaçants compatibles :</span>
          {suggestions.slice(0, 3).map((s) => (
            <button
              key={s.name}
              type="button"
              className="secondaire"
              disabled={!pret || envoi}
              title={s.notes.join(' · ')}
              onClick={() => envoyer('staff', s.name)}
            >
              {s.name}
            </button>
          ))}
        </div>
      )}
      {cell.auto && (
        <p className="note">
          Répartition automatique ({cell.autoLabel})
          {cell.autoShare
            ? ` · journée partagée : ${cell.autoShare.matin} le matin, relève à 11 h 45 par ${cell.autoShare.rel}`
            : ''}
        </p>
      )}
      {cell.once && (
        <p className="note">
          Modifié à la main pour ce jour
          {cell.baseStaff && isIadeGeneric(cell.baseStaff)
            ? ` — choisir « ${cell.baseStaff} » pour revenir à l’automatique`
            : ''}
        </p>
      )}
      <RepereCase c={c} date={date} demi={demi} />
    </>
  );
}
