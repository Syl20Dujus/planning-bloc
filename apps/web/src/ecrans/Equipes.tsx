import {
  IADE_TEAM,
  JOUR_LABELS_FULL,
  MAR_STATUT_LABEL,
  MAR_TEAM,
  fmtHours,
  isCoeurMar,
  profilMar,
  lignesEquipeIade,
  tableauCompetences,
  type TypePersonnel,
} from '@planning/domain';
import { useEdition, usePlanning } from '../planning';

/** Compétences IADE ou MAR : habilitations par secteur. */
export function Competences({ type }: { type: TypePersonnel }) {
  const P = usePlanning();
  const t = tableauCompetences(type, P.etat);
  const titre = type === 'iade' ? 'Compétences IADE' : 'Compétences MAR';
  return (
    <section aria-labelledby={`titre-competences-${type}`}>
      <h2 id={`titre-competences-${type}`}>{titre}</h2>
      <div className="defilement">
        <table className="tableau">
          <caption className="visuellement-cache">{titre} par secteur</caption>
          <thead>
            <tr>
              <th scope="col">{type === 'iade' ? 'IADE' : 'MAR'}</th>
              {t.colonnes.map((c) => (
                <th key={c.label} scope="col" title={c.detail}>
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {t.lignes.map((l) => (
              <tr key={l.name}>
                <th scope="row">{l.name}</th>
                {l.valeurs.map((v, i) => (
                  <td key={t.colonnes[i]!.label} className="centre">
                    {v === 1 ? (
                      <span aria-label="habilité">✅</span>
                    ) : v === 0 ? (
                      <span aria-label="non habilité">—</span>
                    ) : (
                      <span className="note" aria-label="non renseigné">
                        ?
                      </span>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/** Équipe IADE : quotité, contrat hebdomadaire et repos fixes. */
export function EquipeIade() {
  const P = usePlanning();
  return (
    <section aria-labelledby="titre-equipe-iade">
      <h2 id="titre-equipe-iade">Équipe IADE</h2>
      <div className="defilement">
        <table className="tableau">
          <thead>
            <tr>
              <th scope="col">IADE</th>
              <th scope="col">Quotité</th>
              <th scope="col">Contrat / semaine</th>
              <th scope="col">Repos</th>
            </tr>
          </thead>
          <tbody>
            {lignesEquipeIade(P.etat.iadeTeam ?? IADE_TEAM).map((l) => (
              <tr key={l.name}>
                <th scope="row">{l.name}</th>
                <td>{l.pct} %</td>
                <td>{fmtHours(l.contrat)}</td>
                <td>
                  {l.repos === null
                    ? 'Variable (3 j/sem)'
                    : l.repos.map((j) => JOUR_LABELS_FULL[j]).join(', ') || '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="note">Heures dues par mois : reprises avec la paie à l’étape 6.</p>
    </section>
  );
}

/** Équipe MAR : statut, quotité et habilitation Cœur (statut et quotité modifiables dans « Mon contrat »). */
export function EquipeMar() {
  const P = usePlanning();
  const { donnees } = useEdition();
  return (
    <section aria-labelledby="titre-equipe-mar">
      <h2 id="titre-equipe-mar">Équipe MAR</h2>
      <div className="defilement">
        <table className="tableau">
          <thead>
            <tr>
              <th scope="col">MAR</th>
              <th scope="col">Statut</th>
              <th scope="col">Quotité</th>
              <th scope="col">Cœur</th>
            </tr>
          </thead>
          <tbody>
            {(P.etat.marTeam ?? MAR_TEAM).map((m) => {
              const p = profilMar(m.name, donnees.marProfils);
              return (
                <tr key={m.name}>
                  <th scope="row">{m.name}</th>
                  <td>{MAR_STATUT_LABEL[p.statut]}</td>
                  <td>{p.quotite} %</td>
                  <td>{isCoeurMar(m.name, P.etat.marSkillsMatrix) ? '♥ habilité' : '—'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="note">
        Statut et quotité : modifiables par le MAR référent dans « Mon contrat ». Habilitations : onglet «
        Compétences MAR ».
      </p>
    </section>
  );
}
