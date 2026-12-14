import {
  JOUR_LABELS_FULL,
  MAR_VACATIONS,
  MAR_VAC_COLOR,
  dayKeyFromDate,
  ferieName,
  formatDateFr,
  isSchoolHoliday,
  marEquite,
  menuVacationMar,
  parseIsoDate,
  vacationsDuJour,
  type CleVacationMar,
  type ControleMar,
  type IsoDate,
  type VacationsMar,
  type Zone,
} from '@planning/domain';
import { affecterVacationMarApi } from '../api';
import { useEdition, usePlanning } from '../planning';
import { MenuDeroulant } from './edition';

/** Nom d'un MAR affecté, ou « Non attribué ». */
export function BadgeMar({ nom }: { nom: string | undefined }) {
  return nom ? <span className="badge-mar">{nom}</span> : <span className="non-attribue">Non attribué</span>;
}

/** Repère d'échange validé sur une vacation (`marExBadge`). */
export function RepereEchangeMar({ ex, cle }: { ex: VacationsMar; cle: CleVacationMar }) {
  const was = ex._ex?.[cle];
  return was ? <span className="repere-echange">⇄ échange validé · remplace {was}</span> : null;
}

/** Vacation d'une date : menu pour les éditeurs, nom sinon. */
export function ChoixVacation({
  iso,
  cle,
  editable,
  libelle,
}: {
  iso: IsoDate;
  cle: CleVacationMar;
  editable: boolean;
  libelle: string;
}) {
  const P = usePlanning();
  const { executer } = useEdition();
  const ex = vacationsDuJour(P.etat.marExtra, iso);
  return (
    <>
      {editable ? (
        <MenuDeroulant
          libelle={libelle}
          menu={menuVacationMar(P, ex[cle] || '', iso)}
          onChange={(v) => void executer(() => affecterVacationMarApi(iso, cle, v))}
        />
      ) : (
        <BadgeMar nom={ex[cle]} />
      )}
      <RepereEchangeMar ex={ex} cle={cle} />
    </>
  );
}

/** Tableau des vacations MAR (astreintes, consultations, OFF) d'une ou plusieurs dates (`buildMarVacTable`). */
export function TableauVacationsMar({
  dates,
  editable,
  zone,
}: {
  dates: readonly IsoDate[];
  editable: boolean;
  zone?: Zone;
}) {
  const P = usePlanning();
  const semaine = dates.length > 1;
  const classe = (iso: IsoDate, i: number) =>
    [
      ferieName(iso) ? 'ferie' : semaine && i >= 5 ? 'weekend' : '',
      zone && isSchoolHoliday(iso, zone) ? 'vacances' : '',
    ]
      .filter(Boolean)
      .join(' ') || undefined;
  return (
    <div className="defilement">
      <table className="tableau vacations-mar">
        <caption>Vacations MAR — astreintes et consultations</caption>
        <thead>
          <tr>
            <th scope="col">Vacation</th>
            {dates.map((iso) => {
              const key = dayKeyFromDate(parseIsoDate(iso));
              const jour = parseIsoDate(iso).toLocaleDateString('fr-FR', { weekday: 'long' });
              return (
                <th scope="col" key={iso} className={ferieName(iso) ? 'ferie' : undefined}>
                  {semaine
                    ? key
                      ? JOUR_LABELS_FULL[key]
                      : jour.charAt(0).toUpperCase() + jour.slice(1)
                    : 'MAR'}
                  {semaine && <span className="note bloc">{formatDateFr(iso).slice(0, 5)}</span>}
                  {ferieName(iso) && <span className="puce-ferie bloc">Férié · garde</span>}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {MAR_VACATIONS.map((v) => (
            <tr key={v.key}>
              <th scope="row" style={{ borderLeftColor: MAR_VAC_COLOR[v.group] }} className="vacation">
                {v.label}
                <span className="note bloc" style={{ color: MAR_VAC_COLOR[v.group] }}>
                  {v.group === 'Astreintes' ? 'Astreinte' : 'Consultation'}
                </span>
                {v.detail && <span className="note bloc">{v.detail}</span>}
              </th>
              {dates.map((iso, i) => (
                <td key={iso} className={classe(iso, i)}>
                  <ChoixVacation
                    iso={iso}
                    cle={v.key}
                    editable={editable}
                    libelle={`${v.label} — ${formatDateFr(iso)}`}
                  />
                </td>
              ))}
            </tr>
          ))}
          <tr>
            <th scope="row" className="vacation">
              OFF
            </th>
            {dates.map((iso) => {
              const off = vacationsDuJour(P.etat.marExtra, iso).off;
              return <td key={iso}>{off.length ? off.join(', ') : '—'}</td>;
            })}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

/** Contrôles des règles MAR (alertes et repères). */
export function ControlesMar({ liste }: { liste: readonly ControleMar[] }) {
  return (
    <ul className="controles-mar">
      {liste.map((c, i) => (
        <li key={i} className={c.level === 'warn' ? 'alerte' : 'repere'}>
          {c.level === 'warn' ? '⚠' : 'ℹ'} {c.text}
        </li>
      ))}
    </ul>
  );
}

/** Équité des astreintes sur le trimestre (éditeurs). */
export function EquiteMar({ date }: { date: IsoDate }) {
  const P = usePlanning();
  const { donnees } = useEdition();
  const e = marEquite(P.etat.marExtra, parseIsoDate(date), {
    equipe: P.etat.marTeam,
    profils: donnees.marProfils,
    matrice: P.etat.marSkillsMatrix,
  });
  return (
    <>
      <h3>Équité des astreintes</h3>
      <div className="defilement">
        <table className="tableau">
          <thead>
            <tr>
              <th scope="col">MAR ({e.label})</th>
              <th scope="col">Astr. op</th>
              <th scope="col">Astr. 2</th>
              <th scope="col">dont WE</th>
              <th scope="col">CS journée</th>
            </tr>
          </thead>
          <tbody>
            {e.lignes.map((l) => (
              <tr key={l.name}>
                <th scope="row">
                  {l.name}
                  {l.coeur && <span className="coeur"> ♥ Cœur</span>}
                </th>
                <td>{l.op}</td>
                <td>{l.a2}</td>
                <td>{l.we}</td>
                <td>{l.cs}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="note">
        Répartition des astreintes entre MAR permanents et assistant sur le trimestre — moyenne :{' '}
        {String(e.moyenne).replace('.', ',')} astreinte(s) par MAR.
      </p>
    </>
  );
}
