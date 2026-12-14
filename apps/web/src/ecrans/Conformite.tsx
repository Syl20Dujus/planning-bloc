import { conformiteJour, parseIsoDate, type IsoDate } from '@planning/domain';
import { PosteManquant, SelecteurDate } from '../composants/communs';
import { usePlanning } from '../planning';

/** Conformité du jour (éditeurs) : besoins, postes génériques à attribuer, salles ouvertes sans personnel. */
export function Conformite({ date, onDate }: { date: IsoDate; onDate: (iso: IsoDate) => void }) {
  const P = usePlanning();
  const c = conformiteJour(P, date);
  const jour = parseIsoDate(date).toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  return (
    <section aria-labelledby="titre-conformite">
      <h2 id="titre-conformite">Conformité — {jour}</h2>
      <div className="barre">
        <SelecteurDate date={date} onChange={onDate} />
      </div>
      {c.kind === 'weekend' ? (
        <p className="note">Week-end — pas de programmation type à vérifier.</p>
      ) : (
        <>
          <p className="note">
            Besoins du jour : {c.besoins.iade.nommes}/{c.besoins.iade.besoin} IADE nommés ·{' '}
            {c.besoins.mar.nommes}/{c.besoins.mar.besoin} MAR nommés
          </p>
          {c.aAttribuer.map((g) => (
            <div key={g.type} className={`carte bord-${g.type}`}>
              <h3>
                {g.liste.length} poste(s) {g.type === 'iade' ? 'IADE' : 'MAR'} pas encore attribué(s) à une
                personne
              </h3>
              <p className="note">
                {g.liste
                  .map((a) => `${a.room} ${a.demi === 'matin' ? 'matin' : 'après-midi'} (${a.label})`)
                  .join(' · ')}
              </p>
            </div>
          ))}
          {c.manquants.length === 0 ? (
            <p role="status" className="bandeau ok">
              ✅ Aucune salle ouverte sans poste prévu
            </p>
          ) : (
            <ul className="cartes">
              {c.manquants.map((m) => (
                <li key={m.message} className="carte alerte">
                  <PosteManquant type={m.type} />
                  <p>{m.message}</p>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
