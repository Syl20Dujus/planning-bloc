import { alertesAnciennete, estEditeurIade, formatDateFr, summerAlerts } from '@planning/domain';
import type { Moi } from '../api';
import { usePaie } from '../paie';
import { usePlanning } from '../planning';

/**
 * Onglet « Alertes » (éditeurs) : congé principal d'été non posé et paliers d'ancienneté des 60 prochains jours.
 * Ces alertes ne concernent que les IADE : les autres éditeurs n'en ont pas pour le moment.
 */
export function Alertes({ moi }: { moi: Moi }) {
  const P = usePlanning();
  const { equipe, options, erreur } = usePaie();
  if (!estEditeurIade(moi.mode))
    return (
      <section aria-labelledby="titre-alertes">
        <h2 id="titre-alertes">Alertes</h2>
        <p className="note">Aucune alerte de cette nature pour ce rôle pour le moment.</p>
      </section>
    );
  const annee = options.maintenant.getFullYear();
  const ete = summerAlerts(P, P.etat.leaveRequests, equipe, options.maintenant);
  const paliers = alertesAnciennete(equipe, 60, options.maintenant);
  return (
    <section aria-labelledby="titre-alertes">
      <h2 id="titre-alertes">Alertes</h2>
      {erreur && (
        <p role="alert" className="erreur">
          {erreur}
        </p>
      )}
      {ete.length > 0 && (
        <article className="carte alerte-danger">
          <h3>Congé principal d’été {annee} non posé</h3>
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
          <h3>
            {a.name} — {a.years} ans le {formatDateFr(a.date)}
          </h3>
          <p>{a.label}</p>
        </article>
      ))}
      {!ete.length && !paliers.length && <p className="note">Aucune alerte en cours.</p>}
    </section>
  );
}
