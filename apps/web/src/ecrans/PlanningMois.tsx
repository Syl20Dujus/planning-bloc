import { useState } from 'react';
import {
  PM_KINDS,
  formatDateFr,
  paieYm,
  parseIsoDate,
  personColor,
  planningGlobalPdf,
  planningMoisPdf,
  planningMoisXlsx,
  pmData,
  pmResume,
  pmTotText,
  type CasePm,
  type EquipePm,
  type IsoDate,
  type JourPm,
  type Zone,
} from '@planning/domain';
import { Choix } from '../composants/communs';
import { usePlanning } from '../planning';
import { TYPES_FICHIER, telecharger } from '../telechargement';

/** Genres affichés sans couleur de fond (repos, jour off, week-end, vide). */
const DOUX = ['repos', 'off', 'we', 'none'];

const classesJour = (d: JourPm, aujourdhui: IsoDate) =>
  [d.we && 'pm-we', d.monday && 'pm-lundi', d.ferie && 'pm-ferie', d.iso === aujourdhui && 'pm-aujourdhui']
    .filter(Boolean)
    .join(' ');

function Case({ c, d, detail, aujourdhui }: { c: CasePm; d: JourPm; detail: boolean; aujourdhui: IsoDate }) {
  const g = PM_KINDS[c.k];
  const salles = c.rooms?.length ? c.rooms : null;
  return (
    <td
      className={`pm-c pm-k-${c.k.toLowerCase()} ${classesJour(d, aujourdhui)}`}
      style={DOUX.includes(c.k) ? undefined : { background: g.bg, color: g.fg }}
      title={c.tip ? c.tip + (salles ? ' · ' + salles.join(', ') : '') : undefined}
    >
      {c.t}
      {detail && salles && <small>{salles.join(' ')}</small>}
    </td>
  );
}

/**
 * Exports du mois (js/10) : PDF et tableur des deux équipes ; planning global du mois en PDF pour les éditeurs (une
 * page par jour ouvré, puis week-ends et fériés).
 */
function ExportsMois({
  y,
  m,
  detail,
  editeur,
  aujourdhui,
}: {
  y: number;
  m: number;
  detail: boolean;
  editeur: boolean;
  aujourdhui: IsoDate;
}) {
  const P = usePlanning();
  const [zone, setZone] = useState<Zone>('C');
  const [note, setNote] = useState('');
  const ym = paieYm(y, m);
  const exporter = (nom: string, octets: () => Uint8Array, type: string, message: string) => {
    telecharger(nom, octets(), type);
    setNote(`Fichier exporté : ${nom} — ${message}`);
  };
  return (
    <div className="carte exports">
      <h3>Exporter le mois</h3>
      <div className="actions">
        <button
          type="button"
          className="secondaire"
          onClick={() =>
            exporter(
              `planning-${ym}.pdf`,
              () => planningMoisPdf(P, y, m, detail, aujourdhui, { editeur }),
              TYPES_FICHIER.pdf,
              'IADE et MAR, une page par équipe (A4 paysage).',
            )
          }
        >
          PDF (A4 paysage)
        </button>
        <button
          type="button"
          className="secondaire"
          onClick={() =>
            exporter(
              `planning-${ym}.xlsx`,
              () => planningMoisXlsx(P, y, m, detail, aujourdhui, { editeur }),
              TYPES_FICHIER.xlsx,
              'IADE et MAR, une feuille par équipe.',
            )
          }
        >
          Tableur (.xlsx)
        </button>
      </div>
      {editeur && (
        <div className="actions">
          <button
            type="button"
            className="secondaire"
            onClick={() =>
              exporter(
                `planning-global-${ym}.pdf`,
                () => planningGlobalPdf(P, y, m, zone, aujourdhui),
                TYPES_FICHIER.pdf,
                'une page par jour ouvré (salles et vacations MAR), puis les week-ends et fériés.',
              )
            }
          >
            Planning global du mois (PDF)
          </button>
          <Choix
            libelle="Zone scolaire"
            valeur={zone}
            options={[
              ['A', 'Zone A'],
              ['B', 'Zone B'],
              ['C', 'Zone C'],
            ]}
            onChange={setZone}
          />
        </div>
      )}
      <p className="note" aria-live="polite">
        {note ||
          (detail
            ? 'Les salles tenues figurent sous l’horaire.'
            : 'Choisissez « Avec les salles » pour les inclure.')}
      </p>
    </div>
  );
}

/** Planning du mois par équipe (js/10). */
export function PlanningMois({
  date,
  equipeParDefaut,
  editeur,
  aujourdhui,
  onOuvrirJour,
}: {
  date: IsoDate;
  equipeParDefaut: EquipePm;
  editeur: boolean;
  aujourdhui: IsoDate;
  onOuvrirJour: (iso: IsoDate) => void;
}) {
  const P = usePlanning();
  const ref = parseIsoDate(date);
  const [mois, setMois] = useState({ y: ref.getFullYear(), m: ref.getMonth() });
  const [equipe, setEquipe] = useState<EquipePm>(equipeParDefaut);
  const [detail, setDetail] = useState(false);
  const data = pmData(P, mois.y, mois.m, equipe, { editeur });
  const decaler = (n: number) => {
    const d = new Date(mois.y, mois.m + n, 1);
    setMois({ y: d.getFullYear(), m: d.getMonth() });
  };
  return (
    <section aria-labelledby="titre-pm">
      <h2 id="titre-pm">Planning du mois — {data.title}</h2>
      <div className="barre">
        <button type="button" className="secondaire" onClick={() => decaler(-1)}>
          ← Mois précédent
        </button>
        <button type="button" className="secondaire" onClick={() => decaler(1)}>
          Mois suivant →
        </button>
        <Choix
          libelle="Équipe"
          valeur={equipe}
          options={[
            ['iade', 'IADE'],
            ['mar', 'MAR'],
          ]}
          onChange={setEquipe}
        />
        <Choix
          libelle="Détail des salles"
          valeur={detail ? 'oui' : 'non'}
          options={[
            ['non', 'Sans les salles'],
            ['oui', 'Avec les salles'],
          ]}
          onChange={(v) => setDetail(v === 'oui')}
        />
      </div>
      <p className="note">{pmResume(data)}</p>
      <div className="defilement">
        <table className="tableau pm">
          <caption>
            Planning {data.teamLabel} de {data.title}
          </caption>
          <thead>
            <tr>
              <th scope="col" className="pm-nom">
                {data.teamLabel}
              </th>
              {data.days.map((d) => (
                <th scope="col" key={d.iso} className={classesJour(d, aujourdhui)}>
                  <button
                    type="button"
                    className="pm-jour"
                    title={`${d.ferie ? d.ferie + ' — ' : ''}Ouvrir le ${formatDateFr(d.iso)}`}
                    onClick={() => onOuvrirJour(d.iso)}
                  >
                    <span className="pm-dow">{d.dow}</span>
                    <span>{d.n}</span>
                    <span className="visuellement-cache"> — ouvrir le {formatDateFr(d.iso)}</span>
                  </button>
                </th>
              ))}
              {data.totHead.map((t) => (
                <th scope="col" key={t} className="pm-tot">
                  {t}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.rows.map((r) => (
              <tr key={r.name}>
                <th scope="row" className="pm-nom">
                  <span className="pastille" style={{ background: personColor(r.name) }} aria-hidden="true" />
                  {r.name}
                  {r.sub && <small>{r.sub}</small>}
                </th>
                {r.cells.map((c, i) => (
                  <Case
                    key={data.days[i]!.iso}
                    c={c}
                    d={data.days[i]!}
                    detail={detail}
                    aujourdhui={aujourdhui}
                  />
                ))}
                {r.tot.map((v, i) => (
                  <td key={i} className="pm-tot">
                    {pmTotText(data, v, i)}
                  </td>
                ))}
              </tr>
            ))}
            {data.foot.map((f) => (
              <tr key={f.label} className="pm-pied">
                <th scope="row" className="pm-nom">
                  {f.label}
                </th>
                {f.vals.map((v, i) => (
                  <td
                    key={data.days[i]!.iso}
                    className={`${f.alert && typeof v === 'number' && v > 0 ? 'pm-alerte ' : ''}${classesJour(data.days[i]!, aujourdhui)}`}
                  >
                    {f.alert && v === 0 ? '·' : v}
                  </td>
                ))}
                <td colSpan={data.totHead.length} />
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ExportsMois y={mois.y} m={mois.m} detail={detail} editeur={editeur} aujourdhui={aujourdhui} />
      <ul className="pm-legende" aria-label="Légende">
        {data.kinds.map((k) => (
          <li key={k}>
            <span
              className={`pm-pastille${DOUX.includes(k) ? ' douce' : ''}`}
              style={DOUX.includes(k) ? undefined : { background: PM_KINDS[k].bg, color: PM_KINDS[k].fg }}
            >
              {PM_KINDS[k].ex}
            </span>
            {PM_KINDS[k].label}
          </li>
        ))}
      </ul>
    </section>
  );
}
