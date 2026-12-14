import { useMemo } from 'react';
import { equiteHorsRoulement, formatDateFr, type IsoDate } from '@planning/domain';
import { usePaie } from '../paie';
import { usePlanning } from '../planning';

const heures = (h: number) => `${h.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} h`;
const pourcent = (e: number) => `${e > 0 ? '+' : ''}${Math.round(e * 100)} %`;

/**
 * Tableau d'équité (cadres IADE, étape 7c) : heures faites hors roulement sur 12 mois glissants, ramenées à un temps
 * plein. Aide à répartir les prochains remplacements ; les écarts de plus de 20 % à la moyenne sont signalés.
 */
export function EquiteHeures({ aujourdhui }: { aujourdhui: IsoDate }) {
  const P = usePlanning();
  const { equipe } = usePaie();
  const t = useMemo(() => equiteHorsRoulement(P, equipe, aujourdhui), [P, equipe, aujourdhui]);
  return (
    <section aria-labelledby="titre-equite" className="carte equite">
      <h3 id="titre-equite">Équité des heures hors roulement</h3>
      <p className="note">
        Jours programmés un jour de repos, du {formatDateFr(t.du)} au {formatDateFr(t.au)}, ramenés à un temps
        plein (un jour à mi-temps compte double). Moyenne de l’équipe : {heures(t.moyenne)}. Écart signalé
        au-delà de {Math.round(t.seuil * 100)} %.
      </p>
      <table>
        <caption className="visuellement-cache">Heures hors roulement par IADE</caption>
        <thead>
          <tr>
            <th scope="col">IADE</th>
            <th scope="col">Quotité</th>
            <th scope="col">Jours</th>
            <th scope="col">Heures</th>
            <th scope="col">Équivalent temps plein</th>
            <th scope="col">Écart à la moyenne</th>
          </tr>
        </thead>
        <tbody>
          {t.lignes.map((l) => (
            <tr key={l.name} className={l.signale ? 'signale' : undefined}>
              <th scope="row">{l.name}</th>
              <td>{Math.round(l.quotite * 100)} %</td>
              <td>{l.jours}</td>
              <td>{heures(l.heures)}</td>
              <td>{heures(l.heuresTempsPlein)}</td>
              <td>
                {l.ecart === null ? '—' : pourcent(l.ecart)}
                {l.signale && <span className="visuellement-cache"> (écart signalé)</span>}
                {l.signale && <span aria-hidden="true"> ⚠</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
