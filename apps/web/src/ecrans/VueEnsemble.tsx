import { enAttente, parseIsoDate, presenceIade, type IsoDate } from '@planning/domain';
import { SelecteurDate } from '../composants/communs';
import { usePlanning } from '../planning';

/** Tableau de bord (cadres IADE) : présence des IADE du jour et demandes en attente. */
export function VueEnsemble({ date, onDate }: { date: IsoDate; onDate: (iso: IsoDate) => void }) {
  const P = usePlanning();
  const presence = presenceIade(P, date);
  const jour = parseIsoDate(date).toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  return (
    <section aria-labelledby="titre-vue-ensemble">
      <h2 id="titre-vue-ensemble">Tableau de bord</h2>
      <div className="barre">
        <SelecteurDate date={date} onChange={onDate} />
      </div>
      <ul className="compteurs">
        {enAttente(P.etat).map((k) => (
          <li key={k.label} className="compteur">
            <span className="note">{k.label}</span>
            <strong>{k.value}</strong>
          </li>
        ))}
      </ul>
      <h3>Présence des IADE — {jour}</h3>
      <ul className="liste-presence">
        {presence.map((p) =>
          p.kind === 'ferie' ? (
            <li key={p.name} className="presence ferie">
              <span>{p.name}</span>
              <span>
                Férié
                {p.statut.type === 'recup'
                  ? ' · récupération'
                  : p.statut.type === 'variable'
                    ? ' · selon besoin'
                    : ''}
              </span>
            </li>
          ) : (
            <li key={p.name} className={p.off ? 'presence repos' : 'presence'}>
              <span>{p.name}</span>
              <span className="etiquette iade">{p.label}</span>
            </li>
          ),
        )}
      </ul>
    </section>
  );
}
