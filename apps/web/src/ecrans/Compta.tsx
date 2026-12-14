import { useState, type FormEvent } from 'react';
import {
  ENTETE_CSV_PAIE,
  FICHE_KINDS,
  R27_SRC,
  R27_START,
  feriesOfYear,
  ferieName,
  fichePdf,
  nomFichierReleves,
  relevePdf,
  ficheDateLabel,
  ficheDur,
  ficheEcart,
  ficheH,
  ficheHM,
  ficheLabel,
  fmtHours,
  formatDateFr,
  moisLabel,
  monthBounds,
  paieRegulText,
  paieYm,
  reqSign,
  saisieFicheParDefaut,
  titreCaseFiche,
  toIso,
  type IsoDate,
  type Regularisation,
} from '@planning/domain';
import { cloturerMoisApi, corrigerFicheApi, rouvrirMoisApi, viserReleveApi } from '../api';
import { ErreurEdition } from '../composants/edition';
import { usePaie } from '../paie';
import { useEdition, usePlanning } from '../planning';
import { TYPES_FICHIER, telecharger } from '../telechargement';

const MOIS_COURTS = [
  'Janv.',
  'Févr.',
  'Mars',
  'Avr.',
  'Mai',
  'Juin',
  'Juil.',
  'Août',
  'Sept.',
  'Oct.',
  'Nov.',
  'Déc.',
];
const titreMois = (y: number, m: number) =>
  new Date(y, m, 1).toLocaleDateString('fr-FR', { month: 'long' }).toUpperCase() + ' ' + y;
const signe = (t: number) => (t > 0.005 ? '+' : t < -0.005 ? '−' : '') + fmtHours(Math.abs(t));
const sens = (t: number) => (Math.abs(t) < 0.01 ? 'neutre' : t > 0 ? 'plus' : 'moins');
/** Couleurs de la fiche, avec les fonds « CA » et « Férié » foncés pour un contraste AA (texte blanc). */
const FONCES: Readonly<Record<string, string>> = { CA: '#1A6DB8', FERIE: '#C42B2B' };
const couleurFiche = (k: string) => ({
  background: FONCES[k] ?? FICHE_KINDS[k]!.bg,
  color: FICHE_KINDS[k]!.fg,
});
const plusMoins = (e: number) => (e < -0.004 ? 'MOINS' : e > 0.004 ? 'PLUS' : '');

/** Correction d'une case de la fiche horaire (cadres IADE). */
function CorrectionCase({ iso, name, onFermer }: { iso: IsoDate; name: string; onFermer: () => void }) {
  const P = usePlanning();
  const { executer, pret, envoi } = useEdition();
  const [saisie, setSaisie] = useState(() => saisieFicheParDefaut(P, name, iso));
  const soumettre = async (e: FormEvent) => {
    e.preventDefault();
    if (await executer(() => corrigerFicheApi(iso, name, saisie))) onFermer();
  };
  return (
    <form className="carte formulaire correction-fiche" onSubmit={(e) => void soumettre(e)}>
      <label>
        {titreCaseFiche(name, iso)}
        <input
          type="text"
          autoFocus
          maxLength={40}
          value={saisie}
          onChange={(e) => setSaisie(e.target.value)}
        />
      </label>
      <p className="note">
        Heures réelles « 7:45-18:30 », ou REPOS, CA, REC 10H, AM, EF, SS, FERIE. « - » : case vide. Rien :
        revenir au planning.
      </p>
      <div className="actions">
        <button type="submit" disabled={!pret || envoi}>
          Enregistrer
        </button>
        <button type="button" className="secondaire" onClick={onFermer}>
          Annuler
        </button>
      </div>
    </form>
  );
}

/** Fiche horaire du mois : semaines du lundi au dimanche, colonnes arrivée / départ / total par IADE. */
function FicheHoraire({ y, m, close }: { y: number; m: number; close: boolean }) {
  const P = usePlanning();
  const [edition, setEdition] = useState<{ iso: IsoDate; name: string } | null>(null);
  const D = P.ficheData(y, m);
  const { options } = usePaie();
  return (
    <>
      <div className="carte bord-ambre">
        <h3>Fiche horaire — {titreMois(y, m)}</h3>
        <p className="note">
          Du {formatDateFr(D.first)} au {formatDateFr(D.last)} : semaines du lundi au dimanche dont le lundi
          tombe dans le mois.{' '}
          {close ? 'Mois clôturé : la fiche ne se corrige plus.' : 'Cliquez une case pour la corriger.'}
        </p>
      </div>
      <ErreurEdition />
      {edition && (
        <CorrectionCase key={edition.iso + edition.name} {...edition} onFermer={() => setEdition(null)} />
      )}
      {!D.cols.length ? (
        <p className="note">Aucune donnée pour ce mois.</p>
      ) : (
        <div className="defilement">
          <table className="tableau fiche">
            <thead>
              <tr>
                <th rowSpan={3} scope="col">
                  {titreMois(y, m)}
                </th>
                {D.cols.map((c) => (
                  <th key={c.name} colSpan={3} className="fc-ct">
                    {ficheH(c.contrat)}/SEM
                  </th>
                ))}
              </tr>
              <tr>
                {D.cols.map((c) => (
                  <th key={c.name} colSpan={3} scope="colgroup">
                    {c.name.toUpperCase()}
                  </th>
                ))}
              </tr>
              <tr>
                {D.cols.map((c) => [
                  <th key={c.name + 'a'} className="fc-l">
                    Arriv.
                  </th>,
                  <th key={c.name + 'd'}>Dép.</th>,
                  <th key={c.name + 't'}>Total</th>,
                ])}
              </tr>
            </thead>
            <tbody>
              {D.weeks.map((days, wi) =>
                days.map((iso, di) => (
                  <tr key={iso} className={(di > 4 ? 'fc-we' : '') + (di === 0 ? ' fc-lundi' : '')}>
                    <th scope="row" className={ferieName(iso) ? 'ferie' : undefined}>
                      {ficheDateLabel(iso)}
                    </th>
                    {D.cols.map((col) => {
                      const w = col.wk[wi]!;
                      const c = w.cells[di]!;
                      const k = col.name + iso;
                      const corriger = close ? undefined : () => setEdition({ iso, name: col.name });
                      const ed = c.edit ? ' fc-ed' : '';
                      if (di === 5 && !c.t)
                        return w.due ? (
                          [
                            <td key={k + 'a'} className="fc-wk fc-l">
                              {ficheH(w.due)}
                            </td>,
                            <td key={k + 'd'} className="fc-wk" />,
                            <td
                              key={k + 't'}
                              className="fc-wk fc-tt"
                              title={
                                w.neutral ? 'Semaine entièrement en absence : comptée au contrat' : undefined
                              }
                            >
                              {ficheH(w.tot)}
                            </td>,
                          ]
                        ) : (
                          <td key={k} className="fc-wk fc-l" colSpan={3} />
                        );
                      if (di === 6 && !c.t)
                        return w.ecart === null ? (
                          <td key={k} className="fc-wk fc-l" colSpan={3} />
                        ) : (
                          [
                            <td key={k + 'a'} className="fc-wk fc-l" />,
                            <td key={k + 'd'} className="fc-wk fc-ec">
                              {plusMoins(w.ecart)}
                            </td>,
                            <td key={k + 't'} className="fc-wk fc-ec fc-tt">
                              {ficheEcart(w.ecart)}
                            </td>,
                          ]
                        );
                      if (c.t === 'W')
                        return [
                          <td key={k + 'a'} className={'fc-h fc-l' + ed} onClick={corriger}>
                            {ficheHM(c.a!)}
                          </td>,
                          <td key={k + 'd'} className={'fc-h' + ed} onClick={corriger}>
                            {ficheHM(c.d!)}
                          </td>,
                          <td key={k + 't'} className={'fc-h fc-tt' + ed} onClick={corriger}>
                            {ficheDur(c.h!)}
                            {c.sup ? ' s' : ''}
                          </td>,
                        ];
                      const kind = FICHE_KINDS[c.t];
                      if (kind)
                        return (
                          <td
                            key={k}
                            colSpan={3}
                            className={'fc-st fc-l' + ed}
                            style={couleurFiche(c.t)}
                            onClick={corriger}
                          >
                            {ficheLabel(c, iso)}
                            {c.est && c.h ? <span className="fc-est"> ({ficheDur(c.h)})</span> : null}
                          </td>
                        );
                      return (
                        <td key={k} colSpan={3} className={'fc-vide fc-l' + ed} onClick={corriger}>
                          {c.edit ? '—' : ''}
                        </td>
                      );
                    })}
                  </tr>
                )),
              )}
              <tr className="fc-tot">
                <th scope="row">Total du mois</th>
                {D.cols.map((c) =>
                  c.due ? (
                    [
                      <td key={c.name + 'a'} className="fc-wk fc-l">
                        {ficheH(c.due)}
                      </td>,
                      <td key={c.name + 'd'} className="fc-wk" />,
                      <td key={c.name + 't'} className="fc-wk fc-tt">
                        {ficheH(c.tot)}
                      </td>,
                    ]
                  ) : (
                    <td key={c.name} className="fc-wk fc-l" colSpan={3} />
                  ),
                )}
              </tr>
              <tr className="fc-tot">
                <th scope="row">Écart du mois</th>
                {D.cols.map((c) =>
                  c.due ? (
                    [
                      <td key={c.name + 'a'} className="fc-wk fc-l" />,
                      <td key={c.name + 'd'} className="fc-wk fc-ec">
                        {plusMoins(c.ecart)}
                      </td>,
                      <td key={c.name + 't'} className="fc-wk fc-ec fc-tt">
                        {ficheEcart(c.ecart)}
                      </td>,
                    ]
                  ) : (
                    <td key={c.name} className="fc-wk fc-l" colSpan={3} />
                  ),
                )}
              </tr>
            </tbody>
          </table>
        </div>
      )}
      <p className="pm-legende">
        {['REPOS', 'CA', 'REC', 'RECF', 'AM', 'EF', 'SS', 'FERIE'].map((k) => (
          <span key={k} style={couleurFiche(k)}>
            {k === 'RECF' ? 'REC. férié' : k === 'CA' ? 'CA (congé annuel)' : FICHE_KINDS[k]!.label}
          </span>
        ))}
      </p>
      <p className="note">
        Samedi : contrat de la semaine et total ; dimanche : écart (total − contrat). Une absence est comptée
        à l’horaire habituel du même jour, indiqué entre parenthèses ; une semaine entièrement en absence est
        comptée au contrat. « s » : horaire noté « sup » au tableur.
      </p>
      <p className="note">
        {D.real
          ? D.last >= R27_START
            ? `Planning réel 2027 : tableur « ${R27_SRC} ».`
            : 'Planning réel 2026 : tableur « PLANNING 2026 ».'
          : 'Planning prévisionnel (roulement et demandes validées).'}
      </p>
      {D.cols.length > 0 && (
        <button
          type="button"
          className="secondaire"
          onClick={() =>
            telecharger(
              `fiche-horaire-${paieYm(y, m)}.pdf`,
              fichePdf(P, y, m, toIso(options.maintenant)),
              TYPES_FICHIER.pdf,
            )
          }
        >
          Fiche du mois en PDF (A4 paysage)
        </button>
      )}
    </>
  );
}

function ListeRegul({
  titre,
  liste,
  note,
}: {
  titre: string;
  liste: readonly Regularisation[];
  note: string;
}) {
  if (!liste.length) return null;
  return (
    <div className="carte bord-danger">
      <h3>{titre}</h3>
      <ul className="liste-simple">
        {liste.map((r) => (
          <li key={r.ym + r.name + r.k}>↺ {paieRegulText(r)}</li>
        ))}
      </ul>
      <p className="note">{note}</p>
    </div>
  );
}

/** Résumé de paie du mois : chiffres par IADE, visas, clôture, régularisations, export. */
function ResumePaie({ y, m }: { y: number; m: number }) {
  const { calc, executer, pret, envoi, options } = usePaie();
  const [confirmer, setConfirmer] = useState(false);
  const ym = paieYm(y, m);
  const titre = moisLabel(ym);
  const fer = Object.entries(feriesOfYear(y)).filter(([iso]) => Number(iso.slice(5, 7)) === m + 1);
  const c = calc.paieClosed(y, m);
  const equipeMois = calc.paieSorted(y, m);
  const lignes = equipeMois.map((p) => calc.ligneCompta(p, y, m));
  /** Relevés PDF d'une personne ou de toute l'équipe du mois, à faire viser. */
  const releves = (noms: readonly string[]) => {
    const people = equipeMois.filter((p) => noms.includes(p.name));
    telecharger(
      nomFichierReleves(noms, y, m),
      relevePdf(calc, people, y, m, toIso(options.maintenant)),
      TYPES_FICHIER.pdf,
    );
  };
  const nonVises = lignes.filter((l) => !l.visa).map((l) => l.v.name);
  const enCours = monthBounds(y, m).ei >= toIso(options.maintenant);
  const pending = calc.paiePendingReguls();
  return (
    <>
      <div className="carte bord-ambre">
        <h3 className="majuscule">Résumé de {titre}</h3>
        <p className="note">
          {fer.length
            ? `Jours fériés du mois : ${fer.map(([iso, n]) => `${n} (${formatDateFr(iso).slice(0, 5)})`).join(', ')}. `
            : ''}
          Heures effectives, sans pause repas. Seules les demandes validées sont comptées.
        </p>
      </div>
      {c ? (
        <div className="carte bord-primaire">
          <h3>
            Mois clôturé le {formatDateFr(c.at.slice(0, 10))} par {c.by}
          </h3>
          <p className="note">
            Chiffres figés tels que transmis. Toute correction ultérieure apparaît en régularisation et sera
            reprise à la prochaine clôture.
          </p>
          {calc.paieLastClosed() === ym && (
            <button
              type="button"
              className="secondaire"
              disabled={!pret || envoi}
              onClick={() => void executer(() => rouvrirMoisApi(ym))}
            >
              Annuler la clôture
            </button>
          )}
        </div>
      ) : (
        <div className="carte bord-ambre">
          <h3>Mois provisoire</h3>
          <p className="note">
            Les chiffres suivent le planning et les demandes. Faites viser les relevés, puis clôturez : le
            mois sera verrouillé.
            {nonVises.length
              ? ` Relevés non visés : ${nonVises.join(', ')}.`
              : ' Tous les relevés sont visés.'}
          </p>
          {!confirmer ? (
            <button type="button" disabled={!pret || envoi} onClick={() => setConfirmer(true)}>
              Valider et clôturer {titre}
            </button>
          ) : (
            <div className="actions" role="group" aria-label="Confirmation de la clôture">
              <p className="note pleine-largeur">
                {enCours ? 'Ce mois n’est pas terminé. ' : ''}Clôturer {titre} ? Les chiffres seront figés ;
                toute correction passera en régularisation.
              </p>
              <button
                type="button"
                disabled={!pret || envoi}
                onClick={() => void executer(() => cloturerMoisApi(ym)).then(() => setConfirmer(false))}
              >
                Confirmer la clôture
              </button>
              <button type="button" className="secondaire" onClick={() => setConfirmer(false)}>
                Annuler
              </button>
            </div>
          )}
        </div>
      )}
      <ListeRegul
        titre="Régularisations reprises dans cette clôture"
        liste={c?.reguls ?? []}
        note="Corrections de mois antérieurs transmises avec ce mois."
      />
      <ListeRegul
        titre="Régularisations à reprendre"
        liste={pending}
        note={
          c
            ? 'Corrections faites après une clôture : elles seront jointes à la prochaine clôture.'
            : 'Corrections faites après la clôture d’un mois antérieur : elles sont jointes à l’export de ce mois et seront soldées à sa clôture.'
        }
      />
      <h3>Suivi des IADE</h3>
      <div className="defilement">
        <table className="tableau paie">
          <thead>
            <tr>
              <th scope="col">IADE</th>
              <th scope="col">Heures à faire (mensualisées)</th>
              <th scope="col">Heures travaillées</th>
              <th scope="col">Heures sup. / compl. à payer</th>
              <th scope="col">Absences et congés</th>
              <th scope="col">Arrêt de travail</th>
              <th scope="col">Relevé</th>
            </tr>
          </thead>
          <tbody>
            {lignes.map(({ v, abs, absTot, visa }) => (
              <tr key={v.name}>
                <th scope="row">
                  {v.name}
                  <span className="note bloc">{fmtHours(v.contrat)}/sem</span>
                </th>
                <td>
                  <strong>{v.due.toFixed(2).replace('.', ',')} h</strong>
                  <span className="note bloc">soit {fmtHours(v.due)}</span>
                </td>
                <td>
                  {v.worked === null ? (
                    '≈ variable'
                  ) : (
                    <>
                      <strong>{fmtHours(v.worked)}</strong>
                      {v.hPlus ? <span className="note bloc">dont {fmtHours(v.hPlus)} en plus</span> : null}
                      {v.assimil ? (
                        <span className="note bloc">+ {fmtHours(v.assimil)} assimilées (congés, fériés)</span>
                      ) : null}
                      <span className={`bloc ecart-${sens(v.ecart!)}`}>écart du mois {signe(v.ecart!)}</span>
                      {v.cumul !== null && (
                        <span className={`bloc ecart-${sens(v.cumul)}`}>
                          cumul depuis janv. {signe(v.cumul)}
                        </span>
                      )}
                    </>
                  )}
                </td>
                <td>
                  {v.aPayer > 0 ? (
                    <>
                      <strong className="ecart-plus">{fmtHours(v.aPayer)}</strong>
                      <span className="note bloc">{v.reste}</span>
                      <span className="note bloc">soit {fmtHours(v.aPayerMaj)} majorées</span>
                    </>
                  ) : v.aPayer < 0 ? (
                    <>
                      <strong className="ecart-moins">{fmtHours(v.aPayer)}</strong>
                      <span className="note bloc">heures dues (solde négatif)</span>
                    </>
                  ) : (
                    '—'
                  )}
                </td>
                <td>
                  {absTot ? (
                    <>
                      <strong>{absTot} j</strong>
                      <span className="note bloc">
                        {abs.map((a) => `${reqSign(a[0])} ${a[1]} j`).join(' · ')}
                      </span>
                    </>
                  ) : (
                    '—'
                  )}
                </td>
                <td>{v.arret ? <strong className="ecart-moins">{v.arret} j</strong> : '—'}</td>
                <td>
                  <label className="case-visa">
                    <input
                      type="checkbox"
                      checked={!!visa}
                      disabled={!pret || envoi}
                      onChange={(e) => void executer(() => viserReleveApi(ym, v.name, e.target.checked))}
                    />{' '}
                    {visa ? `visé le ${formatDateFr(visa).slice(0, 5)}` : 'visé'}
                  </label>
                  <button
                    type="button"
                    className="secondaire petit"
                    aria-label={`Relevé de ${v.name} en PDF`}
                    onClick={() => releves([v.name])}
                  >
                    PDF
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="note">
        Heures à faire = mensualisation : contrat hebdomadaire × 52 / 12 (151,67 h pour 35 h), identique
        chaque mois. Écart = heures travaillées + heures assimilées (congés payés, récupérations, événement
        familial, fériés chômés un jour travaillé) − heures à faire ; il se lisse sur l’année, d’où le cumul
        depuis janvier. L’arrêt maladie n’est pas assimilé. « À payer » = heures en plus non encore payées ni
        récupérées à la fin du mois. Arrêt de travail en jours calendaires. Relevé : à remettre au salarié
        pour visa avant l’envoi à la comptabilité, puis cocher « visé ».
      </p>
      <div className="actions">
        <button
          type="button"
          className="secondaire"
          disabled={!equipeMois.length}
          onClick={() => releves(equipeMois.map((p) => p.name))}
        >
          Relevés de tous les IADE (PDF)
        </button>
        <button
          type="button"
          className="secondaire"
          title={ENTETE_CSV_PAIE.join(' · ')}
          onClick={() => telecharger(`compta-${ym}.csv`, '﻿' + calc.comptaCsv(y, m), TYPES_FICHIER.csv)}
        >
          Exporter le mois (.csv, Excel)
        </button>
      </div>
    </>
  );
}

/** Onglet « Paie du mois » (cadres IADE) : fiche horaire et résumé de paie, mois par mois. */
export function Compta({ aujourdhui }: { aujourdhui: Date }) {
  const { calc, erreur } = usePaie();
  const [y, setY] = useState(aujourdhui.getFullYear());
  const [m, setM] = useState(aujourdhui.getMonth());
  const [vue, setVue] = useState<'fiche' | 'resume'>('fiche');
  return (
    <section aria-labelledby="titre-compta">
      <h2 id="titre-compta">Paie du mois</h2>
      {erreur && (
        <p role="alert" className="erreur">
          {erreur}
        </p>
      )}
      <div className="nav-semaine">
        <button
          type="button"
          className="secondaire"
          aria-label="Année précédente"
          onClick={() => setY(y - 1)}
        >
          ‹
        </button>
        <strong>{y}</strong>
        <button type="button" className="secondaire" aria-label="Année suivante" onClick={() => setY(y + 1)}>
          ›
        </button>
      </div>
      <div className="choix" role="group" aria-label="Mois">
        {MOIS_COURTS.map((lab, i) => (
          <button
            key={lab}
            type="button"
            aria-pressed={i === m}
            className={i === m ? 'actif' : undefined}
            onClick={() => setM(i)}
          >
            {calc.paieClosed(y, i) ? '🔒 ' : ''}
            {lab}
          </button>
        ))}
      </div>
      <div className="choix" role="group" aria-label="Vue">
        {(
          [
            ['fiche', 'Fiche horaire'],
            ['resume', 'Résumé de paie'],
          ] as const
        ).map(([v, lab]) => (
          <button
            key={v}
            type="button"
            aria-pressed={vue === v}
            className={vue === v ? 'actif' : undefined}
            onClick={() => setVue(v)}
          >
            {lab}
          </button>
        ))}
      </div>
      {vue === 'fiche' ? (
        <FicheHoraire y={y} m={m} close={!!calc.paieClosed(y, m)} />
      ) : (
        <ResumePaie y={y} m={m} />
      )}
    </section>
  );
}
