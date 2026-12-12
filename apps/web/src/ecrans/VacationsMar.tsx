import {
  MAR_VACATIONS,
  MAR_VAC_COLOR,
  dayKeyFromDate,
  estEditeurIade,
  estEditeurMar,
  lendemainAstreinteOp,
  marDayChecks,
  marProposesOff,
  parityFromDate,
  parseIsoDate,
  vacationsDuJour,
  type IsoDate,
} from '@planning/domain';
import { fixerOffMarApi, type Moi } from '../api';
import { SelecteurDate } from '../composants/communs';
import { ErreurEdition } from '../composants/edition';
import { ChoixVacation, ControlesMar, EquiteMar } from '../composants/mar';
import { useEdition, usePlanning } from '../planning';

/** Onglet « Vacations MAR » (`renderMarExtra`) : astreintes, consultations et OFF d'un jour, règles, équité. */
export function VacationsMar({
  moi,
  date,
  onDate,
}: {
  moi: Moi;
  date: IsoDate;
  onDate: (iso: IsoDate) => void;
}) {
  const P = usePlanning();
  const { executer, pret, envoi } = useEdition();
  const editeur = estEditeurMar(moi.mode) || estEditeurIade(moi.mode);
  const d = parseIsoDate(date);
  const ouvre = !!dayKeyFromDate(d);
  const ex = vacationsDuJour(P.etat.marExtra, date);
  const controles = marDayChecks(P, date, P.etat.marSkillsMatrix);
  const lendemain = lendemainAstreinteOp(P.etat.marExtra, date);
  const groupes = [...new Set(MAR_VACATIONS.map((v) => v.group))];
  const noms = marProposesOff(P.etat.marTeam?.map((m) => m.name));
  const basculer = (nom: string, oui: boolean) =>
    void executer(() => fixerOffMarApi(date, oui ? [...ex.off, nom] : ex.off.filter((n) => n !== nom)));
  return (
    <section aria-labelledby="titre-vacations-mar">
      <h2 id="titre-vacations-mar">Vacations MAR</h2>
      <div className="barre">
        <SelecteurDate date={date} onChange={onDate} />
      </div>
      <p className="note">
        {ouvre ? `Semaine ${parityFromDate(d)} · ` : ''}
        {d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}
      </p>
      <ErreurEdition />
      {(lendemain || controles.length > 0) && (
        <div className="carte bord-mar">
          {lendemain && (
            <p className="rappel">
              Lendemain d’astreinte op pour <strong>{lendemain}</strong> : ½ journée de repos (matin ou
              après-midi) + ½ journée de consultation.
            </p>
          )}
          <ControlesMar liste={controles} />
        </div>
      )}
      {editeur && <EquiteMar date={date} />}
      {groupes.map((g) => (
        <div key={g}>
          <h3>{g}</h3>
          <ul className="cartes vacations">
            {MAR_VACATIONS.filter((v) => v.group === g).map((v) => (
              <li key={v.key} className="carte vacation" style={{ borderLeftColor: MAR_VAC_COLOR[g] }}>
                <strong>{v.label}</strong>
                {v.detail && <span className="note bloc">{v.detail}</span>}
                <ChoixVacation iso={date} cle={v.key} editable={editeur} libelle={v.label} />
              </li>
            ))}
          </ul>
        </div>
      ))}
      <fieldset className="off-mar" disabled={!editeur || !pret || envoi}>
        <legend>OFF du jour</legend>
        {editeur ? (
          noms.map((n) => (
            <label key={n}>
              <input
                type="checkbox"
                checked={ex.off.includes(n)}
                onChange={(e) => basculer(n, e.target.checked)}
              />{' '}
              {n}
            </label>
          ))
        ) : (
          <p className="note">{ex.off.length ? ex.off.join(', ') : 'Aucun MAR en OFF.'}</p>
        )}
      </fieldset>
    </section>
  );
}
