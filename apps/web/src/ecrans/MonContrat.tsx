import { useState, type FormEvent } from 'react';
import {
  JOURS,
  JOUR_LABELS_FULL,
  MAR_STATUT_LABEL,
  MAR_TEAM,
  OFF_QUOTA_TRIMESTRE,
  OT_KIND_LABEL,
  ancienneteDe,
  apercuEcriture,
  contingentHeures,
  congesAnciennete,
  dueMonthHours,
  estEditeurIade,
  estEditeurMar,
  ferieRecupSolde,
  fmtHours,
  formatDateFr,
  isPartTime,
  marAstreinteCounts,
  marOffDays,
  marWorkedDays,
  mondayIsoOf,
  parityFromDate,
  parseIsoDate,
  primeAnciennete,
  profilMar,
  quarterRange,
  r2,
  repriseMois,
  soldeCp,
  toIso,
  type GenreEcriture,
  type IsoDate,
  type PersonnePaie,
  type SoldeCp,
  type StatutMar,
} from '@planning/domain';
import {
  ajouterEcritureApi,
  fixerProfilMarApi,
  fixerSoldeDepartApi,
  supprimerEcritureApi,
  type Moi,
} from '../api';
import { ErreurEdition } from '../composants/edition';
import { usePaie } from '../paie';
import { useEdition, usePlanning } from '../planning';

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
  const { calc, executer, pret, envoi, options } = usePaie();
  const res = calc.ot(personne);
  const ct = contingentHeures(res, options.maintenant.getFullYear());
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
        {ct && (
          <div className={ct.alerte ? 'contingent alerte' : 'contingent'}>
            <label htmlFor={`contingent-${personne.name}`}>
              Contingent {ct.annee}
              {ct.depuis ? ` (compté depuis le ${formatDateFr(ct.depuis)})` : ''} :{' '}
              <strong>
                {fmtHours(ct.faites)} sur {fmtHours(ct.contingent)}
              </strong>
            </label>
            <meter
              id={`contingent-${personne.name}`}
              min={0}
              max={ct.contingent}
              high={ct.contingent * 0.8}
              optimum={0}
              value={Math.min(ct.faites, ct.contingent)}
            />
            {ct.depassement > 0 && (
              <p role="alert" className="erreur">
                Contingent dépassé de {fmtHours(ct.depassement)} : {fmtHours(ct.reposObligatoire)} de repos
                obligatoire dus.
              </p>
            )}
          </div>
        )}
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
  const cp = soldeCp(P, demandes, personne, maintenant);
  const feries = ferieRecupSolde(personne, demandes, maintenant);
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
        <Compteur
          libelle={`Congés à prendre avant le ${formatDateFr(cp.precedente.limite)}${cp.precedente.enAttente ? ` (${nombre(cp.precedente.enAttente)} j en attente)` : ''}`}
          valeur={cp.precedente.reste}
          unite="j ouvrés"
        />
        <Compteur
          libelle={`Congés en cours d’acquisition (${cp.enCours.label})${cp.enCours.anticipe ? `, dont ${nombre(cp.enCours.anticipe)} j déjà pris` : ''}`}
          valeur={cp.enCours.acquisition.acquis}
          unite="j ouvrés"
        />
        <Compteur
          libelle={`Récup. jours fériés (${feries.report ? `dont ${feries.report} reporté(s) de ${maintenant.getFullYear() - 1}, ` : ''}${feries.avenir} à venir)`}
          valeur={feries.solde}
          unite="j"
        />
        <Compteur
          libelle={`Ancienneté${reprise ? ` (dont reprise ${nombre(r2(reprise / 12))} an)` : ''}`}
          valeur={anc}
          unite={`ans · ${congesAnciennete(anc)} j congé suppl. · prime ${primeAnciennete(anc)} %`}
        />
      </div>
      <MouvementsCp cp={cp} />
      {voitHeures && <HeuresSup personne={personne} cadre={cadre} aujourdhui={date} />}
      {!voitHeures && isPartTime(personne) && <p className="note">Temps partiel.</p>}
    </>
  );
}

/** Détail des congés payés : acquisitions, retenues, fractionnement et jours posés, puis la règle appliquée. */
function MouvementsCp({ cp }: { cp: SoldeCp }) {
  const retenues = [
    ['précédente', cp.precedente.acquisition],
    ['en cours', cp.enCours.acquisition],
  ] as const;
  return (
    <details className="carte mouvements-cp">
      <summary>Détail des congés payés</summary>
      <table>
        <caption className="visuellement-cache">Mouvements des congés payés</caption>
        <thead>
          <tr>
            <th scope="col">Mouvement</th>
            <th scope="col">Jours</th>
          </tr>
        </thead>
        <tbody>
          {cp.mouvements.map((m) => (
            <tr key={m.date + m.libelle}>
              <td>{m.libelle}</td>
              <td className="nombre">{(m.jours > 0 ? '+' : '') + nombre(m.jours)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {retenues.map(([periode, a]) =>
        a.retenueMaladie || a.retenueSansSolde ? (
          <p key={periode} className="note">
            Période {periode} :{' '}
            {a.retenueMaladie ? `${nombre(a.retenueMaladie)} j en moins pour arrêt maladie` : ''}
            {a.retenueMaladie && a.retenueSansSolde ? ', ' : ''}
            {a.retenueSansSolde ? `${nombre(a.retenueSansSolde)} j en moins pour congé sans solde` : ''}.
          </p>
        ) : null,
      )}
      <p className="note">
        Les jours acquis du 1er juin au 31 mai se prennent jusqu’au 31 mai suivant ; les jours posés partent
        d’abord de ce solde, puis des jours en cours d’acquisition. Acquisition : 2,08 j ouvrés par mois de
        travail (25 j par an), 1,67 j pendant un arrêt maladie, rien pendant un congé sans solde. Jours du
        congé principal posés du 1er novembre au 30 avril : +1 jour de fractionnement de 3 à 5 jours
        ouvrables, +2 à partir de 6.
      </p>
    </details>
  );
}

/**
 * Onglet « Mon contrat » : fiche d'un IADE (semaine type, règle, compteurs de congés et d'ancienneté, heures
 * supplémentaires). Un IADE lecteur voit sa fiche ; les cadres choisissent la personne. La fiche des MAR (jours off,
 * astreintes) arrive avec l'étape 6c.
 */
/** Fiche d'un MAR (`renderPersonContent`, type mar) : statut, rythme, jours off du trimestre, astreintes du mois. */
function FicheMar({ name, moi, date }: { name: string; moi: Moi; date: IsoDate }) {
  const P = usePlanning();
  const { donnees, executer, pret, envoi } = useEdition();
  const profil = profilMar(name, donnees.marProfils);
  const ref = parseIsoDate(date);
  const q = quarterRange(ref);
  const debutMois = `${date.slice(0, 7)}-01` as IsoDate;
  const finMois = toIso(new Date(ref.getFullYear(), ref.getMonth() + 1, 0));
  const offQ = marOffDays(P.etat.marExtra, P.etat.leaveRequests, name, q.start, q.end);
  const quota = profil.statut === 'permanent' && profil.quotite >= 100 ? OFF_QUOTA_TRIMESTRE : null;
  const ac = marAstreinteCounts(P.etat.marExtra, debutMois, finMois, P.etat.marTeam)[name] ?? {
    op: 0,
    a2: 0,
    we: 0,
    cs: 0,
  };
  const mois = ref.toLocaleDateString('fr-FR', { month: 'long' });
  const [quotite, setQuotite] = useState(String(profil.quotite));
  const envoyer = (statut: StatutMar, q: number) => void executer(() => fixerProfilMarApi(name, statut, q));
  return (
    <>
      <div className="entete-personne">
        <h3>Dr {name}</h3>
        <span className="etiquette">
          {MAR_STATUT_LABEL[profil.statut]} · {profil.quotite} %
        </span>
      </div>
      {estEditeurMar(moi.mode) && name !== 'MAR Remplaçant' && (
        <div className="carte formulaire">
          <h4>Statut (modifiable par le MAR référent)</h4>
          <ErreurEdition />
          <div className="ligne-formulaire">
            <label>
              Statut
              <select
                value={profil.statut}
                disabled={!pret || envoi}
                onChange={(e) => envoyer(e.target.value as StatutMar, profil.quotite)}
              >
                {Object.entries(MAR_STATUT_LABEL).map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Quotité (%)
              <input
                type="number"
                min={10}
                max={100}
                step={5}
                value={quotite}
                disabled={!pret || envoi}
                onChange={(e) => setQuotite(e.target.value)}
                onBlur={() => {
                  const v = parseInt(quotite, 10) || 100;
                  if (v !== profil.quotite) envoyer(profil.statut, v);
                }}
              />
            </label>
          </div>
        </div>
      )}
      <div className="carte regle">
        {profil.statut === 'remplacant' ? (
          <p>
            <strong>Remplaçant</strong> — vacations ponctuelles, sans quota de jours off.
          </p>
        ) : (
          <p>
            <strong>Rythme</strong> — 3 jours et demi par semaine, complétés par les jours off et la ½ journée
            de consultation qui suit une astreinte op : cela représente un temps plein
            {profil.quotite < 100 ? ` (ici ${profil.quotite} % : temps partiel)` : ''}. Le lendemain d’une
            astreinte op : ½ journée de repos + ½ journée de consultation.
          </p>
        )}
      </div>
      <div className="compteurs">
        <Compteur
          libelle={`Jours off — ${q.label}`}
          valeur={quota ? `${offQ} / ${quota}` : offQ}
          unite={quota ? `j (reste ${Math.max(0, quota - offQ)})` : 'j'}
        />
        <Compteur
          libelle={`Jours travaillés — ${mois}`}
          valeur={marWorkedDays(P, name, debutMois, finMois)}
          unite="j"
        />
        <Compteur libelle={`Astreintes op — ${mois}`} valeur={ac.op} unite="" />
        <Compteur
          libelle={`Astreintes 2 — ${mois}`}
          valeur={ac.a2}
          unite={ac.we ? `(dont ${ac.we} week-end)` : ''}
        />
      </div>
    </>
  );
}

/** Personnes proposées selon le mode (`contratScope`) : cadres IADE et de bloc, IADE et MAR ; MAR référent, MAR. */
function portee(moi: Moi): { iade: boolean; mar: boolean; seul: 'iade' | 'mar' | null } {
  if (moi.mode === 'lecteur_iade') return { iade: true, mar: false, seul: 'iade' };
  if (moi.mode === 'lecteur_mar') return { iade: false, mar: true, seul: 'mar' };
  if (moi.mode === 'editeur_mar') return { iade: false, mar: true, seul: null };
  return { iade: true, mar: true, seul: null };
}

/** Onglet « Mon contrat » : fiche IADE (semaine type, compteurs, heures en plus) ou fiche MAR. */
export function MonContrat({ moi, date }: { moi: Moi; date: IsoDate }) {
  const P = usePlanning();
  const { equipe, erreur, options } = usePaie();
  const sc = portee(moi);
  const tri = (a: string, b: string) => a.localeCompare(b, 'fr');
  const choixPossibles = [
    ...(sc.iade
      ? equipe
          .map((p) => p.name)
          .sort(tri)
          .map((n) => ({ value: `iade:${n}`, label: `${n} (IADE)` }))
      : []),
    ...(sc.mar
      ? (P.etat.marTeam ?? MAR_TEAM)
          .map((m) => m.name)
          .sort(tri)
          .map((n) => ({ value: `mar:${n}`, label: `${n} (MAR)` }))
      : []),
  ];
  const [choix, setChoix] = useState<string>(choixPossibles[0]?.value ?? '');
  const valeur = sc.seul ? `${sc.seul}:${moi.nom}` : choix;
  const [type, ...reste] = valeur.split(':');
  const nom = reste.join(':');
  const personne = type === 'iade' ? equipe.find((p) => p.name === nom) : undefined;
  const mar = type === 'mar' && (P.etat.marTeam ?? MAR_TEAM).some((m) => m.name === nom);
  return (
    <section aria-labelledby="titre-contrat">
      <h2 id="titre-contrat">Mon contrat</h2>
      {erreur && (
        <p role="alert" className="erreur">
          {erreur}
        </p>
      )}
      {!sc.seul && (
        <label className="selecteur-personne">
          Personne
          <select value={choix} onChange={(e) => setChoix(e.target.value)}>
            {choixPossibles.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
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
      ) : mar ? (
        <FicheMar key={nom} name={nom} moi={moi} date={date} />
      ) : (
        <p className="note">Aucune fiche ne correspond à ce compte.</p>
      )}
    </section>
  );
}
