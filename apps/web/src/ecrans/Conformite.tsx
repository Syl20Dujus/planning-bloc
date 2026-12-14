import {
  carteRepartition,
  conformiteJour,
  formatDateFr,
  marWeekChecks,
  mondayIsoOf,
  parseIsoDate,
  type IsoDate,
} from '@planning/domain';
import { PosteManquant, SelecteurDate } from '../composants/communs';
import { ControlesMar } from '../composants/mar';
import { usePlanning } from '../planning';

/** Règles MAR de la semaine (astreintes, Cœur, week-end, consultations journée) : MAR référent et cadres IADE. */
function ReglesMarSemaine({ date }: { date: IsoDate }) {
  const P = usePlanning();
  const lundi = mondayIsoOf(date);
  const liste = marWeekChecks(P, lundi, P.etat.marSkillsMatrix);
  return (
    <div className="carte bord-mar">
      <h3>Règles MAR — semaine du {formatDateFr(lundi)}</h3>
      {liste.length ? (
        <ControlesMar liste={liste} />
      ) : (
        <p role="status" className="bandeau ok">
          ✅ Astreintes et consultations conformes
        </p>
      )}
    </div>
  );
}

/**
 * Répartition automatique des IADE (cadres IADE) : bilan de la semaine, volant de remplacement à poser en priorité,
 * jours par spécialité sur le trimestre.
 */
function CarteRepartition({ date }: { date: IsoDate }) {
  const P = usePlanning();
  const c = carteRepartition(P, date);
  if (c.kind === 'avant')
    return (
      <div className="carte bord-iade">
        <h3>Répartition automatique des IADE</h3>
        <p className="note">
          Active à partir du {formatDateFr(c.debut)}. Avant cette date, le planning nominatif reste celui du
          tableur 2026.
        </p>
      </div>
    );
  return (
    <div className="carte bord-iade repartition">
      <h3>Répartition automatique des IADE — semaine du {formatDateFr(c.lundi)}</h3>
      {c.alertes.length ? (
        <ul className="alertes-repartition">
          {c.alertes.map((t) => (
            <li key={t}>⚠ {t}</li>
          ))}
        </ul>
      ) : (
        <p role="status" className="bandeau ok">
          ✅ Tous les postes sont pourvus, sans horaire à adapter
        </p>
      )}
      {c.volant.length > 0 && (
        <p className="volant">
          <strong>Volant de remplacement</strong> — à poser en priorité :{' '}
          {c.volant.map((v) => v.texte).join(' · ')}
        </p>
      )}
      {c.trimestre && (
        <>
          <div className="defilement">
            <table className="tableau">
              <caption className="visuellement-cache">
                Jours par spécialité et par IADE, {c.trimestre.label}
              </caption>
              <thead>
                <tr>
                  <th scope="col">IADE ({c.trimestre.label})</th>
                  {c.trimestre.colonnes.map((sp) => (
                    <th key={sp.id} scope="col">
                      {sp.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {c.trimestre.lignes.map((l) => (
                  <tr key={l.name}>
                    <th scope="row">{l.name}</th>
                    {c.trimestre!.colonnes.map((sp) => (
                      <td key={sp.id}>{l.jours[sp.id] || '—'}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="note">
            Jours par spécialité sur le trimestre, dans la limite des habilitations et des jours de présence.
          </p>
        </>
      )}
    </div>
  );
}

/** Conformité du jour (éditeurs) : besoins, postes génériques à attribuer, salles ouvertes sans personnel. */
export function Conformite({
  date,
  onDate,
  reglesMar = false,
  repartition = false,
}: {
  date: IsoDate;
  onDate: (iso: IsoDate) => void;
  /** MAR référent et cadres IADE : contrôles des règles MAR de la semaine. */
  reglesMar?: boolean;
  /** Cadres IADE : carte de la répartition automatique des IADE. */
  repartition?: boolean;
}) {
  const P = usePlanning();
  const c = conformiteJour(P, date);
  const jour = parseIsoDate(date).toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  return (
    <section aria-labelledby="titre-conformite">
      <h2 id="titre-conformite">Conformité — {jour}</h2>
      <div className="barre">
        <SelecteurDate date={date} onChange={onDate} />
      </div>
      {repartition && <CarteRepartition date={date} />}
      {reglesMar && <ReglesMarSemaine date={date} />}
      {c.kind === 'weekend' ? (
        <p className="note">Week-end — pas de programmation type à vérifier.</p>
      ) : (
        <>
          <p className="note">
            Besoins du jour : {c.besoins.iade.nommes}/{c.besoins.iade.besoin} IADE nommés ·{' '}
            {c.besoins.mar.nommes}/{c.besoins.mar.besoin} MAR nommés
          </p>
          {c.aAttribuer.map((g) => (
            <div key={g.type} className={`carte bord-${g.type}`}>
              <h3>
                {g.liste.length} poste(s) {g.type === 'iade' ? 'IADE' : 'MAR'} pas encore attribué(s) à une
                personne
              </h3>
              <p className="note">
                {g.liste
                  .map((a) => `${a.room} ${a.demi === 'matin' ? 'matin' : 'après-midi'} (${a.label})`)
                  .join(' · ')}
              </p>
            </div>
          ))}
          {c.manquants.length === 0 ? (
            <p role="status" className="bandeau ok">
              ✅ Aucune salle ouverte sans poste prévu
            </p>
          ) : (
            <ul className="cartes">
              {c.manquants.map((m) => (
                <li key={m.message} className="carte alerte">
                  <PosteManquant type={m.type} />
                  <p>{m.message}</p>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
