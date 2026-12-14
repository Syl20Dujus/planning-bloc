import { useState } from 'react';
import {
  NOTE_BILAN_CHIRURGIENS,
  NOTE_REALISE,
  bilanChirurgiensRealise,
  decalerSemaineRealise,
  estEditeurIade,
  lundiRealise,
  semaineRealise,
  type CaseRealise,
  type IsoDate,
} from '@planning/domain';
import type { Moi } from '../api';
import { useEdition } from '../planning';

function Case({ c }: { c: CaseRealise }) {
  const haut =
    c.barre === 'non-tenu' ? (
      <s>
        {c.haut}
        <span className="visuellement-cache"> (non tenu)</span>
      </s>
    ) : c.barre === 'en-partie' ? (
      <span className="en-partie" title="En partie barré dans le tableur">
        {c.haut}
        <span className="visuellement-cache"> (en partie non tenu)</span>
      </span>
    ) : (
      c.haut
    );
  return (
    <>
      {c.haut && <div className="realise-haut">{haut}</div>}
      {c.bas && <div className="realise-bas">{c.bas}</div>}
    </>
  );
}

/**
 * Onglet « Réalisé » (éditeurs, `renderReel2026` de js/05) : le tableur « PLANNING 2026 » semaine par semaine, en
 * lecture seule ; absences IADE pour les cadres IADE ; créneaux non tenus par les chirurgiens.
 */
export function Realise({ moi, aujourdhui }: { moi: Moi; aujourdhui: IsoDate }) {
  const { reel } = useEdition();
  const [lundi, setLundi] = useState(() => lundiRealise(aujourdhui));
  const cadre = estEditeurIade(moi.mode);
  const s = semaineRealise(reel, lundi, cadre);
  const bilan = bilanChirurgiensRealise(reel);

  return (
    <section aria-labelledby="titre-realise" className="realise">
      <h2 id="titre-realise">Réalisé 2026</h2>
      <div className="navigation-semaine">
        <button
          type="button"
          className="secondaire"
          aria-label="Semaine précédente"
          disabled={s.premiere}
          onClick={() => setLundi(decalerSemaineRealise(lundi, -1))}
        >
          ◀
        </button>
        <h3 aria-live="polite">{s.titre}</h3>
        <button
          type="button"
          className="secondaire"
          aria-label="Semaine suivante"
          disabled={s.derniere}
          onClick={() => setLundi(decalerSemaineRealise(lundi, 1))}
        >
          ▶
        </button>
      </div>
      {s.tableau ? (
        <div className="defilement">
          <table className="tableau tableau-realise">
            <caption className="visuellement-cache">{s.titre}</caption>
            <thead>
              <tr>
                <th scope="col">Jour</th>
                {s.tableau.colonnes.map((c, i) => (
                  <th key={i} scope="col">
                    {c}
                  </th>
                ))}
                {cadre && <th scope="col">Absences IADE</th>}
              </tr>
            </thead>
            <tbody>
              {s.tableau.lignes.map((l) => (
                <tr key={l.iso}>
                  <th scope="row">{l.libelle}</th>
                  {l.cases.map((c, i) => (
                    <td key={i}>{c && <Case c={c} />}</td>
                  ))}
                  {cadre && (
                    <td className="realise-absences">
                      {l.absences.map(([libelle, noms]) => (
                        <div key={libelle}>
                          <strong>{libelle}</strong> : {noms}
                        </div>
                      ))}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="note">Aucune donnée pour cette semaine.</p>
      )}
      <p className="note">{NOTE_REALISE}</p>

      <div className="carte">
        <table className="tableau">
          <caption>Créneaux non tenus par les chirurgiens en 2026</caption>
          <thead>
            <tr>
              <th scope="col">Chirurgien</th>
              <th scope="col">Jours prévus</th>
              <th scope="col">Non tenus</th>
              <th scope="col">dont barrés</th>
              <th scope="col">%</th>
              <th scope="col">Équiv. semaines</th>
            </tr>
          </thead>
          <tbody>
            {bilan.length ? (
              bilan.map((l) => (
                <tr key={l.nom} className={l.nom === 'Ensemble' ? 'total' : undefined}>
                  <th scope="row">{l.nom}</th>
                  <td>{l.prevus}</td>
                  <td>{l.nonTenus}</td>
                  <td>{l.barres}</td>
                  <td>{l.pourcentage}</td>
                  <td>{l.semaines}</td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={6}>Bilan non chargé : réimportez le planning réel (reel:importer).</td>
              </tr>
            )}
          </tbody>
        </table>
        <p className="note">{NOTE_BILAN_CHIRURGIENS}</p>
      </div>
    </section>
  );
}
