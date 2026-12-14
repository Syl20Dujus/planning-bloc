import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  construireCsv,
  construireIcs,
  evenementsAgenda,
  slugNom,
  fmtHours,
  formatDateFr,
  mpWeekDates,
  parityFromDate,
  parseIsoDate,
  reelHm,
  semaineIade,
  semaineMar,
  type AffectationMp,
  type ContenuJourIade,
  type ContenuJourMar,
  type IsoDate,
  type JourMp,
} from '@planning/domain';
import type { Moi } from '../api';
import { Icone } from '../composants/navigation';
import { usePlanning } from '../planning';
import { TYPES_FICHIER, telecharger } from '../telechargement';

/** Majuscule au premier mot seulement (« Lundi 7 décembre », pas « Lundi 7 Décembre »). */
const initiale = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const dateLongue = (iso: IsoDate) =>
  initiale(parseIsoDate(iso).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }));
const dateCourte = (iso: IsoDate) =>
  initiale(parseIsoDate(iso).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric' }));
const moisCourt = (iso: IsoDate) =>
  parseIsoDate(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });

function Affectations({ liste }: { liste: AffectationMp[] }) {
  return (
    <>
      {liste.map((a) => (
        <div
          key={a.room.id + a.chir}
          className="affectation"
          style={
            a.specialite ? { borderLeftColor: a.specialite.color, background: a.specialite.bg } : undefined
          }
        >
          <div className="affectation-tete">
            <span>{a.specialite ? a.specialite.label : 'Secteur'}</span>
            <span>{a.creneau}</span>
          </div>
          <strong>{a.room.label}</strong>
          <div>{a.chirTxt}</div>
          {a.exFrom && <div className="echange">⇄ Échange validé · à la place de {a.exFrom}</div>}
        </div>
      ))}
    </>
  );
}

function CarteJour({
  j,
  attenue,
  aujourdhui,
  children,
}: {
  j: JourMp<unknown>;
  attenue: boolean;
  aujourdhui: boolean;
  children: ReactNode;
}) {
  // Jour sans information (non renseigné, repos, week-end…) : une ligne compacte, sauf aujourd'hui.
  const compacte = attenue && !aujourdhui && !j.souhait;
  return (
    <li
      className={`carte jour${attenue ? ' attenue' : ''}${compacte ? ' compacte' : ''}${aujourdhui ? ' aujourdhui' : ''}`}
      aria-current={aujourdhui ? 'date' : undefined}
    >
      <h3>
        {compacte ? dateCourte(j.w.iso) : dateLongue(j.w.iso)}
        {aujourdhui && <span className="badge-aujourdhui">Aujourd’hui</span>}
      </h3>
      {children}
      {j.souhait && <p className="badge souhait">★ Souhait accepté : {j.souhait.type}</p>}
    </li>
  );
}

const MESSAGES_FERIE = {
  recup: 'Droit à récupération de férié ouvert.',
  variable: 'Repos férié — repos variable : la récupération éventuelle est à confirmer par le cadre.',
  repos_ferie: 'Repos férié : jour normalement travaillé, sans récupération à ajouter.',
} as const;

function JourIade({ c }: { c: ContenuJourIade }) {
  switch (c.kind) {
    case 'ferie':
      return (
        <>
          <p className="badge ferie">Férié : {c.ferie}</p>
          <p className="note">
            {c.statut.type === 'recup' && 'weekend' in c.statut
              ? 'Férié tombant un week-end : récupération systématique.'
              : MESSAGES_FERIE[c.statut.type]}
          </p>
        </>
      );
    case 'weekend':
      return <p className="badge">Week-end</p>;
    case 'reel':
      return (
        <>
          <p className="horaire-jour">
            <strong>{c.code ?? fmtHours(c.h)}</strong> {reelHm(c.a)} → {reelHm(c.d)}
          </p>
          <p className="note">
            Durée {fmtHours(c.h)}
            {c.sup ? ' · heures supplémentaires' : ''}
          </p>
          <Affectations liste={c.affectations} />
        </>
      );
    case 'absence':
      return <p className="badge absence">{c.label}</p>;
    case 'repos':
      return <p className="badge">Repos hebdomadaire</p>;
    case 'non-renseigne':
      return <p className="badge">Non renseigné au planning</p>;
    case 'cede':
      return (
        <p className="badge echange">
          ⇄ Échange validé · créneau {c.code} cédé à {c.with}
        </p>
      );
    case 'variable':
      return (
        <>
          <p className="badge">Selon les besoins du service</p>
          <Affectations liste={c.affectations} />
        </>
      );
    case 'horaire':
      return (
        <>
          <p className="horaire-jour">
            <strong>{c.code ?? '—'}</strong> {c.info?.desc}
          </p>
          {c.info && <p className="note">Durée {c.info.dur}</p>}
          {c.echange && (
            <p className="badge echange">
              ⇄ Échange validé · {c.echange.type === 'swap' ? 'horaire échangé avec' : 'créneau repris à'}{' '}
              {c.echange.with}
            </p>
          )}
          {c.affectations.length ? (
            <Affectations liste={c.affectations} />
          ) : (
            <p className="note">Salle non encore attribuée.</p>
          )}
        </>
      );
  }
}

function JourMar({ c, ouvre }: { c: ContenuJourMar; ouvre: boolean }) {
  return (
    <>
      {c.ferie && (
        <>
          <p className="badge ferie">Férié : {c.ferie}</p>
          <p className="note">Bloc fermé : seuls les médecins de garde travaillent.</p>
        </>
      )}
      {c.absence && <p className="badge absence">{c.absence}</p>}
      {c.off && <p className="badge">OFF</p>}
      {c.vacations.map((v) => (
        <p key={v.label} className="badge mar">
          {v.label}
          {v.echange ? ' · ⇄ échange validé' : ''}
        </p>
      ))}
      <Affectations liste={c.affectations} />
      {c.vide && <p className="badge">{ouvre ? 'Aucune vacation attribuée' : 'Week-end'}</p>}
    </>
  );
}

/** Export vers l'agenda du téléphone (js/11) : 8 semaines à partir du lundi affiché, en .ics ou en CSV. */
function ExportAgenda({ moi, lundi }: { moi: Moi; lundi: IsoDate }) {
  const P = usePlanning();
  const [note, setNote] = useState('');
  if (moi.categorie !== 'iade' && moi.categorie !== 'mar') return null;
  const exporter = (format: 'ics' | 'csv') => {
    const ev = evenementsAgenda(P, { name: moi.nom, roleType: moi.categorie as 'iade' | 'mar' }, lundi, 8);
    const base = `planning-${slugNom(moi.nom)}`;
    if (format === 'ics')
      telecharger(`${base}.ics`, construireIcs(moi.nom, ev, new Date()), TYPES_FICHIER.ics);
    else telecharger(`${base}.csv`, construireCsv(ev), TYPES_FICHIER.csv);
    setNote(`${ev.length} évènement(s) exportés sur 8 semaines à partir du ${formatDateFr(lundi)}.`);
  };
  return (
    <div className="carte exports">
      <h3>Ajouter à mon agenda</h3>
      <div className="actions">
        <button type="button" className="secondaire" onClick={() => exporter('ics')}>
          Agenda du téléphone (.ics)
        </button>
        <button type="button" className="secondaire" onClick={() => exporter('csv')}>
          Google / Outlook (.csv)
        </button>
      </div>
      <p className="note" aria-live="polite">
        {note || '8 semaines à partir de la semaine affichée : horaires, salles, congés et fériés.'}
      </p>
    </div>
  );
}

/** « Mon planning » : la semaine de la personne connectée (fin de js/12). */
export function MonPlanning({
  moi,
  date,
  aujourdhui,
  entete,
}: {
  moi: Moi;
  date: IsoDate;
  aujourdhui: IsoDate;
  /** Bandeau sous le titre (compteurs d'un IADE). */
  entete?: ReactNode;
}) {
  const P = usePlanning();
  const [decalage, setDecalage] = useState(0);
  const liste = useRef<HTMLDivElement>(null);
  // À l'ouverture, amène la carte du jour à l'écran (utile sur téléphone en fin de semaine).
  useEffect(() => {
    liste.current?.querySelector('[aria-current="date"]')?.scrollIntoView?.({ block: 'nearest' });
  }, []);
  const jours = mpWeekDates(date, decalage);
  const lundi = jours[0]!;
  const iade = moi.categorie === 'iade' ? semaineIade(P, moi.nom, jours) : null;
  const mar = moi.categorie === 'mar' ? semaineMar(P, moi.nom, jours) : null;
  return (
    <section aria-labelledby="titre-mp">
      <h2 id="titre-mp">Ma semaine</h2>
      {entete}
      <div className="nav-semaine">
        <button
          type="button"
          className="secondaire icone-seule"
          aria-label="Semaine précédente"
          onClick={() => setDecalage(decalage - 1)}
        >
          <Icone nom="precedent" />
        </button>
        <p className="semaine-mp" aria-live="polite">
          Semaine {parityFromDate(parseIsoDate(lundi.iso))}
          <span>
            {moisCourt(lundi.iso)} → {moisCourt(jours[6]!.iso)}
            <span className="visuellement-cache">
              {' '}
              ({formatDateFr(lundi.iso).slice(0, 5)} → {formatDateFr(jours[6]!.iso).slice(0, 5)})
            </span>
          </span>
        </p>
        <button
          type="button"
          className="secondaire icone-seule"
          aria-label="Semaine suivante"
          onClick={() => setDecalage(decalage + 1)}
        >
          <Icone nom="suivant" />
        </button>
      </div>
      {decalage !== 0 && (
        <button type="button" className="secondaire petit cette-semaine" onClick={() => setDecalage(0)}>
          Revenir à cette semaine
        </button>
      )}
      {!iade && !mar && (
        <p className="note">
          Aucun planning personnel : votre fiche n’appartient ni à l’équipe IADE ni à l’équipe MAR.
        </p>
      )}
      <div ref={liste}>
        {iade && (
          <>
            <ul className="cartes jours">
              {iade.jours.map((j) => (
                <CarteJour
                  key={j.w.iso}
                  j={j}
                  aujourdhui={j.w.iso === aujourdhui}
                  attenue={!['horaire', 'reel', 'variable', 'ferie'].includes(j.contenu.kind)}
                >
                  <JourIade c={j.contenu} />
                </CarteJour>
              ))}
            </ul>
            <p className="total">
              Total de la semaine (hors congés) : <strong>{fmtHours(iade.total)}</strong> /{' '}
              {fmtHours(Number(iade.contrat))} au contrat
            </p>
          </>
        )}
        {mar && (
          <ul className="cartes jours">
            {mar.jours.map((j, i) => (
              <CarteJour key={j.w.iso} j={j} aujourdhui={j.w.iso === aujourdhui} attenue={j.contenu.vide}>
                <JourMar c={j.contenu} ouvre={i < 5} />
              </CarteJour>
            ))}
          </ul>
        )}
      </div>
      <ExportAgenda moi={moi} lundi={lundi.iso} />
    </section>
  );
}
