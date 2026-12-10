import { useState } from 'react';
import {
  JOUR_LABELS_FULL,
  formatDateFr,
  vueGlobaleJour,
  vueGlobaleSemaine,
  type IsoDate,
  type LigneVueJour,
  type LigneVueSemaine,
  type Zone,
} from '@planning/domain';
import { Choix, EtiquetteSpecialite, PersonnelCase, SelecteurDate } from '../composants/communs';
import { usePlanning } from '../planning';

function CelluleSalle({ ligne }: { ligne: LigneVueJour | LigneVueSemaine }) {
  return (
    <th scope="row" style={ligne.specialite ? { borderLeftColor: ligne.specialite.color } : undefined}>
      {ligne.room.label}
      {ligne.specialite && (
        <div>
          <EtiquetteSpecialite spec={ligne.specialite} />
        </div>
      )}
    </th>
  );
}

function Jour({ date, zone }: { date: IsoDate; zone: Zone }) {
  const P = usePlanning();
  const v = vueGlobaleJour(P, date, zone);
  return (
    <>
      {v.vacances && (
        <p className="bandeau vacances">
          Vacances scolaires — {v.vacances} (zone {zone})
        </p>
      )}
      {v.kind === 'ferie' && (
        <p role="status" className="bandeau ferie">
          Jour férié : {v.ferie} — bloc fermé ; seuls les médecins de garde travaillent.
        </p>
      )}
      {v.kind === 'weekend' && <p className="note">Week-end — pas de programmation de salles.</p>}
      {v.kind === 'jour' && (
        <div className="defilement">
          <table className="tableau">
            <caption>
              Salles du {formatDateFr(date)} — semaine {v.parite}
            </caption>
            <thead>
              <tr>
                <th scope="col">Salle</th>
                <th scope="col">Matin — chirurgien</th>
                <th scope="col">Matin — personnel</th>
                <th scope="col">Après-midi — chirurgien</th>
                <th scope="col">Après-midi — personnel</th>
              </tr>
            </thead>
            <tbody>
              {v.lignes.map((l) => (
                <tr key={l.room.id}>
                  <CelluleSalle ligne={l} />
                  <td>{l.matin.cell.chir || '—'}</td>
                  <td>
                    <PersonnelCase c={l.matin} />
                  </td>
                  <td>{l.apresmidi.cell.chir || '—'}</td>
                  <td>
                    <PersonnelCase c={l.apresmidi} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function Semaine({ date, zone }: { date: IsoDate; zone: Zone }) {
  const P = usePlanning();
  const v = vueGlobaleSemaine(P, date, zone);
  return (
    <>
      {v.vacances && (
        <p className="bandeau vacances">
          Semaine en vacances scolaires — {v.vacances} (zone {zone})
        </p>
      )}
      <div className="defilement">
        <table className="tableau semaine">
          <caption>Créneaux du matin, semaine du {formatDateFr(v.jours[0]!.iso)}</caption>
          <thead>
            <tr>
              <th scope="col">Salle</th>
              {v.jours.map((j) => (
                <th scope="col" key={j.iso} className={j.ferie ? 'ferie' : undefined}>
                  {JOUR_LABELS_FULL[j.key]}
                  <br />
                  <span className="note">{formatDateFr(j.iso).slice(0, 5)}</span>
                  {j.ferie && (
                    <>
                      <br />
                      <span className="puce-ferie" title={j.ferie}>
                        Férié
                      </span>
                    </>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {v.lignes.map((l) => (
              <tr key={l.room.id}>
                <CelluleSalle ligne={l} />
                {l.cases.map((c, i) =>
                  c.kind === 'jour' ? (
                    <td key={i} className={c.vacances ? 'vacances' : undefined}>
                      <div>{c.cell.chir || '—'}</div>
                      <PersonnelCase c={c} />
                    </td>
                  ) : (
                    <td key={i} className={c.kind === 'ferie' ? 'ferie' : 'weekend'}>
                      {c.kind === 'ferie' ? 'Férié' : '—'}
                    </td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

/** Planning global du jour ou de la semaine (`renderVueGlobale`, en lecture). */
export function VueGlobale({ date, onDate }: { date: IsoDate; onDate: (iso: IsoDate) => void }) {
  const [mode, setMode] = useState<'jour' | 'semaine'>('jour');
  const [zone, setZone] = useState<Zone>('C');
  return (
    <section aria-labelledby="titre-vg">
      <h2 id="titre-vg">Planning global</h2>
      <div className="barre">
        <Choix
          libelle="Affichage"
          valeur={mode}
          options={[
            ['jour', 'Jour'],
            ['semaine', 'Semaine'],
          ]}
          onChange={setMode}
        />
        <SelecteurDate date={date} onChange={onDate} pas={mode === 'semaine' ? 7 : 1} />
        <label>
          Zone scolaire
          <select value={zone} onChange={(e) => setZone(e.target.value as Zone)}>
            <option value="A">Zone A</option>
            <option value="B">Zone B</option>
            <option value="C">Zone C</option>
          </select>
        </label>
      </div>
      {mode === 'jour' ? <Jour date={date} zone={zone} /> : <Semaine date={date} zone={zone} />}
      <p className="note">Vacations et astreintes MAR : à venir avec l’écran « Vacations MAR » (étape 6).</p>
    </section>
  );
}
