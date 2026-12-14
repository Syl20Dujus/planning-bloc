import { useState } from 'react';
import {
  ROUL_ADJ_START,
  anneeRoulement,
  bilanRoulement,
  carteRepartition,
  fmtHours,
  MOIS_COURTS,
  conformiteJour,
  formatDateFr,
  marWeekChecks,
  mondayIsoOf,
  parseIsoDate,
  roulSimulate,
  type BilanRoulement,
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

/**
 * Ajustement du roulement (cadres IADE) : bilan de l'année avec les horaires souples et journées partagées, comparé
 * aux jours fixes du tableau, et besoin de volant de remplacement. Calculé à la demande (toute l'année, deux fois).
 */
function AjustementRoulement({ date }: { date: IsoDate }) {
  const P = usePlanning();
  const annee = anneeRoulement(date);
  const [bilan, setBilan] = useState<BilanRoulement | null>(null);
  const [calcul, setCalcul] = useState(false);
  const affiche = bilan && bilan.annee === annee ? bilan : null;
  const calculer = () => {
    setCalcul(true);
    // laisse le navigateur afficher « Calcul en cours… » avant le calcul
    setTimeout(() => {
      setBilan(bilanRoulement(roulSimulate(P.etat, annee)));
      setCalcul(false);
    }, 30);
  };
  return (
    <div className="carte bord-ambre roulement">
      <h3>Roulement souple — à partir du {formatDateFr(ROUL_ADJ_START)}</h3>
      <p className="note">
        Les 14H, 11H45, 16H et 18H d’un temps plein sont placés chaque semaine selon les besoins, sans changer
        ses heures ni ses jours de repos. Une salle à la journée peut être partagée : un 16H ou un 14H le
        matin, relevé à 11 h 45 par un IADE en 6 h 15 encore sans salle. À défaut, un 16H qui tient une salle
        à la journée fait 2 h supplémentaires. Christine fait trois 6 h 15 par semaine, en 14H ou en 11H45.
      </p>
      <button type="button" className="secondaire" onClick={calculer} disabled={calcul}>
        {calcul ? 'Calcul en cours…' : `Calculer le bilan ${annee} et le besoin de volant`}
      </button>
      {affiche && (
        <>
          <div className="defilement">
            <table className="tableau">
              <caption>Bilan {affiche.annee}</caption>
              <thead>
                <tr>
                  <th scope="col">{affiche.annee}</th>
                  <th scope="col">Horaires souples + journées partagées</th>
                  <th scope="col">Jours fixes du tableau, sans partage</th>
                </tr>
              </thead>
              <tbody>
                {affiche.comparaison.map((l) => (
                  <tr key={l.libelle}>
                    <th scope="row">{l.libelle}</th>
                    <td>
                      <strong>{l.souple}</strong>
                    </td>
                    <td>{l.fixe}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <h4>Volant de remplacement — réservé aux lundis et mardis</h4>
          <div className="defilement">
            <table className="tableau volant-annee">
              <caption className="visuellement-cache">
                Volant de remplacement par mois, {affiche.annee}
              </caption>
              <thead>
                <tr>
                  <th scope="col">Lundis et mardis {affiche.annee}</th>
                  {MOIS_COURTS.map((m) => (
                    <th key={m} scope="col">
                      {m}
                    </th>
                  ))}
                  <th scope="col">Total</th>
                </tr>
              </thead>
              <tbody>
                {affiche.volant.map((l) => (
                  <tr key={l.libelle} className={l.alerte ? 'alerte-ligne' : undefined}>
                    <th scope="row">{l.libelle}</th>
                    {l.valeurs.map((v, i) => (
                      <td key={i}>{v}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="note">
            Le volant (« IADE Remplaçant ») se pose d’abord sur les lundis et mardis où un poste reste sans
            IADE, puis sur ceux où tous les IADE présents sont déjà en salle (sans marge, la moindre absence
            crée un poste vide), enfin sur ceux où seul un 14H ou un 16H reste libre. Les postes sans IADE des
            autres jours restent à couvrir par échange ou en heures supplémentaires. Calcul fait avec les
            congés déjà validés.
          </p>
          {affiche.dates.length > 0 && (
            <details>
              <summary>Voir les dates</summary>
              {affiche.dates.map((d) => (
                <div key={d.priorite}>
                  <h5>Priorité {d.priorite}</h5>
                  <ul className="dates-volant">
                    {d.mois.map((m) => (
                      <li key={m.mois}>
                        <strong>{m.mois}</strong> {m.jours.join(', ')}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </details>
          )}
          <p className="note">
            Repère pour dimensionner le volant : les 5 semaines de congés payés de l’équipe représentent
            environ {fmtHours(affiche.congesHeures)} par an (soit{' '}
            {String(affiche.congesEtp).replace('.', ',')} équivalent temps plein).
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
      {repartition && <AjustementRoulement date={date} />}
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
