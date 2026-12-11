import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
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
import { usePlanning } from '../planning';

const dateLongue = (iso: IsoDate) =>
  parseIsoDate(iso).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });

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
  return (
    <li
      className={`carte jour${attenue ? ' attenue' : ''}${aujourdhui ? ' aujourdhui' : ''}`}
      aria-current={aujourdhui ? 'date' : undefined}
    >
      <h3>
        {dateLongue(j.w.iso)}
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

/** « Mon planning » : la semaine de la personne connectée (fin de js/12). */
export function MonPlanning({ moi, date, aujourdhui }: { moi: Moi; date: IsoDate; aujourdhui: IsoDate }) {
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
      <h2 id="titre-mp">Mon planning — {moi.nom}</h2>
      <div className="barre">
        <button type="button" className="secondaire" onClick={() => setDecalage(decalage - 1)}>
          ← Semaine précédente
        </button>
        <p className="semaine-mp">
          Semaine {parityFromDate(parseIsoDate(lundi.iso))} · {formatDateFr(lundi.iso).slice(0, 5)} →{' '}
          {formatDateFr(jours[6]!.iso).slice(0, 5)}
        </p>
        <button type="button" className="secondaire" onClick={() => setDecalage(decalage + 1)}>
          Semaine suivante →
        </button>
      </div>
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
              Total de la semaine (hors congés) : <strong>{fmtHours(iade.total)}</strong> · contrat{' '}
              {iade.contrat} h/sem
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
    </section>
  );
}
