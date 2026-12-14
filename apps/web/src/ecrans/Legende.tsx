import { legende, type ExempleLegende } from '@planning/domain';
import { PosteManquant } from '../composants/communs';
import { Reperes } from '../composants/edition';

/** Échantillon dessiné avec les mêmes composants que les écrans du planning. */
function Exemple({ e }: { e: ExempleLegende }) {
  switch (e.kind) {
    case 'manquant':
      return <PosteManquant type={e.type} />;
    case 'repere':
      return <Reperes liste={[e.repere]} />;
    case 'horaire':
      return (
        <span>
          Prénom <span className="horaire">{e.code}</span>
        </span>
      );
    case 'echange':
      return <span className="badge echange">⇄ Échange validé</span>;
    case 'ferie':
      return <span className="badge ferie">Férié</span>;
    case 'signe':
      return (
        <span className="signe-legende" aria-hidden="true">
          {e.signe}
        </span>
      );
    case 'code':
      return <span className="code-legende">{e.code}</span>;
  }
}

/** Onglet « Légende » (index.html `view-legende`, js/09) : codes couleurs et symboles de l'application. */
export function Legende() {
  return (
    <section aria-labelledby="titre-legende" className="legende">
      <h2 id="titre-legende">Légende</h2>
      {legende().map((s) => (
        <div key={s.titre} className="carte">
          <h3>{s.titre}</h3>
          {s.groupes.map((g, i) => (
            <div key={g.titre ?? i}>
              {g.titre && <h4>{g.titre}</h4>}
              <dl>
                {g.entrees.map((x, j) => (
                  <div key={j} className="ligne-legende">
                    <dt>
                      {x.exemple && <Exemple e={x.exemple} />}
                      {x.titre && <strong>{x.titre}</strong>}
                    </dt>
                    {x.texte && <dd>{x.texte}</dd>}
                  </div>
                ))}
              </dl>
            </div>
          ))}
          {s.note && <p className="note">{s.note}</p>}
        </div>
      ))}
    </section>
  );
}
