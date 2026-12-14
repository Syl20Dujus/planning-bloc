import { alertesAnciennete, estEditeurIade, formatDateFr, summerAlerts } from '@planning/domain';
import type { Moi } from '../api';
import { usePaie } from '../paie';
import { usePlanning } from '../planning';

/**
 * Alertes de l'équipe IADE (cadres IADE), en bas de l'onglet « À traiter » : congé principal d'été non posé et
 * paliers d'ancienneté des 60 prochains jours. Les autres rôles n'en ont pas.
 */
export function Alertes({ moi }: { moi: Moi }) {
  const P = usePlanning();
  const { equipe, options, erreur } = usePaie();
  if (!estEditeurIade(moi.mode)) return null;
  const annee = options.maintenant.getFullYear();
  const ete = summerAlerts(P, P.etat.leaveRequests, equipe, options.maintenant);
  const paliers = alertesAnciennete(equipe, 60, options.maintenant);
  return (
    <section aria-labelledby="titre-alertes">
      <h3 id="titre-alertes">Alertes de l’équipe IADE</h3>
      {erreur && (
        <p role="alert" className="erreur">
          {erreur}
        </p>
      )}
      {ete.length > 0 && (
        <article className="carte alerte-danger">
          <h4>Congé principal d’été {annee} non posé</h4>
          <p className="note">
            Entre le 1er mai et le 31 octobre, chaque IADE doit prendre un congé continu d’au moins 12 jours
            ouvrables (2 semaines).
          </p>
          <ul>
            {ete.map((a) => (
              <li key={a.name}>
                <strong>{a.name}</strong> —{' '}
                {a.best ? `plus long bloc : ${a.best.n} j ouvrables` : 'aucun congé posé dans l’application'}
              </li>
            ))}
          </ul>
          <p className="note">Basé uniquement sur les congés saisis dans l’application.</p>
        </article>
      )}
      {paliers.map((a) => (
        <article key={a.name} className="carte alerte-ambre">
          <h4>
            {a.name} — {a.years} ans le {formatDateFr(a.date)}
          </h4>
          <p>{a.label}</p>
        </article>
      ))}
      {!ete.length && !paliers.length && <p className="note">Aucune alerte en cours.</p>}
    </section>
  );
}
