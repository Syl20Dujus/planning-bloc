import { useState, type FormEvent } from 'react';
import {
  JOURS,
  JOUR_LABELS_FULL,
  OT_KIND_LABEL,
  ancienneteDe,
  apercuEcriture,
  congesAnciennete,
  cpAcquisPeriode,
  cpPrisPeriode,
  cpReferencePeriod,
  dueMonthHours,
  estEditeurIade,
  ferieRecupYear,
  fmtHours,
  formatDateFr,
  isPartTime,
  mondayIsoOf,
  parityFromDate,
  parseIsoDate,
  primeAnciennete,
  r2,
  repriseMois,
  type GenreEcriture,
  type IsoDate,
  type PersonnePaie,
} from '@planning/domain';
import { ajouterEcritureApi, fixerSoldeDepartApi, supprimerEcritureApi, type Moi } from '../api';
import { usePaie } from '../paie';
import { usePlanning } from '../planning';

const nombre = (v: number) => String(v).replace('.', ',');

function Compteur({ libelle, valeur, unite }: { libelle: string; valeur: string | number; unite: string }) {
  return (
    <div className="compteur">
      <span className="note">{libelle}</span>
      <strong>
        {typeof valeur === 'number' ? nombre(valeur) : valeur} <span className="unite">{unite}</span>
      </strong>
    </div>
  );
}

/** Formulaire d'une écriture (cadres IADE), avec l'aperçu du calcul avant enregistrement. */
function NouvelleEcriture({ personne, aujourdhui }: { personne: PersonnePaie; aujourdhui: IsoDate }) {
  const P = usePlanning();
  const { reponse, options, executer, pret, envoi } = usePaie();
  const [kind, setKind] = useState<GenreEcriture>('paiement');
  const [date, setDate] = useState<string>(aujourdhui);
  const [heures, setHeures] = useState('');
  const [note, setNote] = useState('');
  const h = parseFloat(heures.replace(',', '.'));
  const ap = apercuEcriture(P, reponse.paie, options, personne, { date, kind, heures: h });

  const soumettre = async (e: FormEvent) => {
    e.preventDefault();
    if (await executer(() => ajouterEcritureApi({ name: personne.name, date, kind, heures: h, note }))) {
      setHeures('');
      setNote('');
    }
  };
  return (
    <form className="carte formulaire grille-formulaire" onSubmit={(e) => void soumettre(e)}>
      <h4 className="pleine-largeur">Nouvelle écriture</h4>
      <label className="pleine-largeur">
        Type
        <select value={kind} onChange={(e) => setKind(e.target.value as GenreEcriture)}>
          <option value="paiement">Heures payées par la comptabilité (heures réelles)</option>
          <option value="credit">Heures faites en plus (heures réelles)</option>
          <option value="recup">Heures récupérées en repos (heures majorées)</option>
        </select>
      </label>
      <label>
        Date
        <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
      </label>
      <label>
        Heures
        <input
          type="number"
          min={0}
          step={0.25}
          required
          value={heures}
          onChange={(e) => setHeures(e.target.value)}
        />
      </label>
      <label className="pleine-largeur">
        Note (facultatif)
        <input
          type="text"
          maxLength={200}
          placeholder="ex. : bulletin de mars"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </label>
      <p role="status" className="note pleine-largeur">
        {ap
          ? `${ap.ligne.detail} → ${ap.ligne.valorise > 0 ? '+' : ''}${nombre(ap.ligne.valorise)} h majorées · nouveau solde : ${nombre(ap.soldeReel)} h réelles / ${nombre(ap.soldeValorise)} h majorées`
          : ''}
      </p>
      <button type="submit" disabled={!pret || envoi || !(h > 0) || !date}>
        Enregistrer
      </button>
    </form>
  );
}

/** Solde de départ au 30/09/2026 (« Total restant » du tableau des heures), saisi par les cadres IADE. */
function SoldeDepart({ personne }: { personne: PersonnePaie }) {
  const { reponse, executer, pret, envoi } = usePaie();
  const actuel = reponse.paie.soldesDepart[personne.name] ?? '';
  const [saisie, setSaisie] = useState(actuel);
  return (
    <form
      className="carte formulaire grille-formulaire"
      onSubmit={(e) => {
        e.preventDefault();
        void executer(() => fixerSoldeDepartApi(personne.name, saisie));
      }}
    >
      <label>
        Solde de départ au 30/09/2026 (h:mm)
        <input
          type="text"
          inputMode="numeric"
          placeholder="+12:30 ou -0:45"
          maxLength={12}
          value={saisie}
          onChange={(e) => setSaisie(e.target.value)}
        />
      </label>
      <button type="submit" className="secondaire" disabled={!pret || envoi || saisie === actuel}>
        Enregistrer le solde
      </button>
    </form>
  );
}

/** Compteur des heures supplémentaires / complémentaires (`renderOtSection`). */
function HeuresSup({
  personne,
  cadre,
  aujourdhui,
}: {
  personne: PersonnePaie;
  cadre: boolean;
  aujourdhui: IsoDate;
}) {
  const { calc, executer, pret, envoi } = usePaie();
  const res = calc.ot(personne);
  return (
    <section aria-labelledby="titre-heures">
      <h3 id="titre-heures">
        {res.partTime ? 'Heures complémentaires (temps partiel)' : 'Heures supplémentaires'}
      </h3>
      <div className="carte">
        <div className="compteurs">
          <Compteur libelle="Solde (heures réelles)" valeur={res.soldeReel} unite="h" />
          <Compteur libelle="Solde majoré (à récupérer)" valeur={res.soldeValorise} unite="h" />
        </div>
        <p className="note">
          Cette année : {nombre(res.payeesAnnee)} h payées · {nombre(res.recupAnnee)} h récupérées.{' '}
          {res.partTime
            ? 'Majorations : +10 % jusqu’à 10 % de la durée contractuelle hebdomadaire, +25 % au-delà (limite : 1/3).'
            : 'Majorations : +25 % pour les 8 premières heures de la semaine, +50 % au-delà.'}
        </p>
        {res.warnings.map((w) => (
          <p key={w} role="alert" className="erreur">
            {w}
          </p>
        ))}
      </div>
      {cadre && (
        <>
          <NouvelleEcriture key={personne.name} personne={personne} aujourdhui={aujourdhui} />
          <SoldeDepart key={'s' + personne.name} personne={personne} />
        </>
      )}
      {res.lines.length > 0 && (
        <>
          <h4>Historique des heures</h4>
          <ul className="cartes">
            {res.lines
              .slice()
              .reverse()
              .map((l) => (
                <li key={String(l.e.id)} className={`carte ecriture ecriture-${l.e.kind}`}>
                  <div className="carte-tete">
                    <strong>
                      {OT_KIND_LABEL[l.e.kind]} · {nombre(l.e.heures)} h
                    </strong>
                    <span className="note">{formatDateFr(l.e.date)}</span>
                  </div>
                  <p className="note">
                    {l.detail} →{' '}
                    <strong>
                      {l.valorise > 0 ? '+' : ''}
                      {nombre(l.valorise)} h majorées
                    </strong>
                    {l.e.note ? ` · ${l.e.note}` : ''}
                  </p>
                  {cadre && !l.e.fromRequest && (
                    <button
                      type="button"
                      className="danger"
                      disabled={!pret || envoi}
                      onClick={() => void executer(() => supprimerEcritureApi(l.e.id))}
                    >
                      Supprimer
                    </button>
                  )}
                </li>
              ))}
          </ul>
        </>
      )}
    </section>
  );
}

function FicheIade({
  personne,
  moi,
  date,
  maintenant,
}: {
  personne: PersonnePaie;
  moi: Moi;
  date: IsoDate;
  maintenant: Date;
}) {
  const P = usePlanning();
  const demandes = P.etat.leaveRequests;
  const ref = parseIsoDate(date);
  const semaine = P.plannedWeekHours(personne, mondayIsoOf(date));
  const per = cpReferencePeriod(maintenant);
  const acquis = cpAcquisPeriode(personne, maintenant);
  const pris = cpPrisPeriode(P, demandes, personne, 'validé', maintenant);
  const attente = cpPrisPeriode(P, demandes, personne, 'en attente', maintenant);
  const feries = ferieRecupYear(personne, demandes, maintenant.getFullYear(), maintenant);
  const anc = ancienneteDe(personne, maintenant);
  const reprise = repriseMois(personne);
  const cadre = estEditeurIade(moi.mode);
  const voitHeures = cadre || personne.name === moi.nom;
  return (
    <>
      <div className="carte entete-personne">
        <h3>{personne.name}</h3>
        <p className="etiquette">
          {personne.pct} % · {fmtHours(personne.contrat)}/sem · {nombre(dueMonthHours(personne))} h/mois
        </p>
      </div>
      <ul className="semaine-type" aria-label="Semaine type">
        {JOURS.map((j) => {
          const repos = personne.repos.includes(j);
          const code = personne.flexRepos ? null : P.iadeCode(personne.name, date, j);
          return (
            <li key={j} className={repos ? 'repos' : undefined}>
              <span className="note">{JOUR_LABELS_FULL[j]}</span>
              <strong>
                {repos
                  ? 'Repos'
                  : personne.flexRepos
                    ? 'Selon besoin'
                    : code && code !== 'repos'
                      ? code
                      : '—'}
              </strong>
            </li>
          );
        })}
      </ul>
      {personne.flexRepos && (
        <p className="note">
          Pas de repos hebdomadaire fixe — 3 jours travaillés par semaine, positionnés selon les besoins.
        </p>
      )}
      <p className="carte regle">
        <strong>Règle de roulement — </strong>
        {personne.rule}
      </p>
      <h3>Compteurs</h3>
      <div className="compteurs">
        <Compteur
          libelle={`Heures prévues semaine ${parityFromDate(ref)} (contrat ${fmtHours(personne.contrat)})`}
          valeur={(semaine.approx ? '≈ ' : '') + fmtHours(semaine.h)}
          unite=""
        />
        <Compteur libelle={`Congés acquis (période ${per.label})`} valeur={acquis} unite="j ouvrés" />
        <Compteur libelle="Congés pris (validés)" valeur={pris} unite="j ouvrés" />
        <Compteur
          libelle={`Solde de congés${attente ? ` (${attente} j en attente)` : ''}`}
          valeur={r2(acquis - pris)}
          unite="j ouvrés"
        />
        <Compteur
          libelle={`Récup. jours fériés (${feries.avenir} à venir)`}
          valeur={feries.solde}
          unite="j"
        />
        <Compteur
          libelle={`Ancienneté${reprise ? ` (dont reprise ${nombre(r2(reprise / 12))} an)` : ''}`}
          valeur={anc}
          unite={`ans · ${congesAnciennete(anc)} j congé suppl. · prime ${primeAnciennete(anc)} %`}
        />
      </div>
      <p className="note">
        Congés payés : période de référence du 1er juin au 31 mai. Acquisition de 2,08 jours ouvrés par mois
        de travail effectif (25 jours pour l’année complète), ou depuis la date d’entrée si elle tombe dans la
        période.
      </p>
      {voitHeures && <HeuresSup personne={personne} cadre={cadre} aujourdhui={date} />}
      {!voitHeures && isPartTime(personne) && <p className="note">Temps partiel.</p>}
    </>
  );
}

/**
 * Onglet « Mon contrat » : fiche d'un IADE (semaine type, règle, compteurs de congés et d'ancienneté, heures
 * supplémentaires). Un IADE lecteur voit sa fiche ; les cadres choisissent la personne. La fiche des MAR (jours off,
 * astreintes) arrive avec l'étape 6c.
 */
export function MonContrat({ moi, date }: { moi: Moi; date: IsoDate }) {
  const { equipe, erreur, options } = usePaie();
  const lecteurIade = moi.mode === 'lecteur_iade';
  const mar = moi.categorie === 'mar' || moi.mode === 'editeur_mar' || moi.mode === 'lecteur_mar';
  const tries = equipe.slice().sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  const [choix, setChoix] = useState<string>(lecteurIade ? moi.nom : (tries[0]?.name ?? ''));
  const personne = equipe.find((p) => p.name === (lecteurIade ? moi.nom : choix));
  return (
    <section aria-labelledby="titre-contrat">
      <h2 id="titre-contrat">Mon contrat</h2>
      {erreur && (
        <p role="alert" className="erreur">
          {erreur}
        </p>
      )}
      {mar ? (
        <p className="note">La fiche des MAR (statut, jours off, astreintes) sera reprise à l’étape 6c.</p>
      ) : (
        <>
          {!lecteurIade && (
            <label className="selecteur-personne">
              Personne
              <select value={choix} onChange={(e) => setChoix(e.target.value)}>
                {tries.map((p) => (
                  <option key={p.name}>{p.name}</option>
                ))}
              </select>
            </label>
          )}
          {personne ? (
            <FicheIade
              key={personne.name}
              personne={personne}
              moi={moi}
              date={date}
              maintenant={options.maintenant}
            />
          ) : (
            <p className="note">Aucune fiche IADE ne correspond à ce compte.</p>
          )}
        </>
      )}
    </section>
  );
}
