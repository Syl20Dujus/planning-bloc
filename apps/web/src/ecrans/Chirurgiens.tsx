import { useState, type FormEvent } from 'react';
import {
  SPECIALTIES,
  chirurgiensEffectifs,
  chirurgiensPourConge,
  congesTries,
  formatDateFr,
  groupesChirurgiens,
  type IsoDate,
  type SpecialiteId,
} from '@planning/domain';
import { ajouterCongeChirApi, annulerCongeChirApi, changerSpecialiteChirApi } from '../api';
import { ErreurEdition } from '../composants/edition';
import { useEdition } from '../planning';

/**
 * Onglet « Équipe chirurgicale » (éditeurs, `renderChirurgiens` de js/12) : chirurgiens par spécialité, spécialité
 * modifiable, congés qui ferment leurs créneaux (sauf la salle 11, une salle d'orthopédie et une de digestif).
 */
export function Chirurgiens({ aujourdhui }: { aujourdhui: IsoDate }) {
  const { donnees, executer, envoi, pret } = useEdition();
  const chirurgiens = chirurgiensEffectifs(donnees.specialitesChir);
  const noms = chirurgiensPourConge(chirurgiens);
  const [nom, setNom] = useState('');
  const [debut, setDebut] = useState<IsoDate>(aujourdhui);
  const [fin, setFin] = useState<IsoDate>(aujourdhui);
  const choisi = nom || noms[0] || '';
  const bloque = envoi || !pret;

  const poser = (e: FormEvent) => {
    e.preventDefault();
    void executer(() => ajouterCongeChirApi(choisi, debut, fin));
  };

  return (
    <section aria-labelledby="titre-chirurgiens" className="chirurgiens">
      <h2 id="titre-chirurgiens">Équipe chirurgicale</h2>
      <ErreurEdition />

      <div className="carte bord-primaire">
        <h3>Congé d’un chirurgien</h3>
        <p className="note">
          Ses créneaux se ferment automatiquement, en gardant la salle 11, une salle d’orthopédie et une de
          digestif ouvertes.
        </p>
        <form className="champs-conge" onSubmit={poser}>
          <label>
            Chirurgien
            <select value={choisi} onChange={(e) => setNom(e.target.value)}>
              {noms.map((n) => (
                <option key={n} value={n}>
                  Dr {n}
                </option>
              ))}
            </select>
          </label>
          <label>
            Du
            <input type="date" required value={debut} onChange={(e) => setDebut(e.target.value)} />
          </label>
          <label>
            Au
            <input type="date" required min={debut} value={fin} onChange={(e) => setFin(e.target.value)} />
          </label>
          <button type="submit" disabled={bloque}>
            Fermer ses créneaux
          </button>
        </form>
        {donnees.chirVacances.length > 0 ? (
          <ul className="conges-chir" aria-label="Congés des chirurgiens">
            {congesTries(donnees.chirVacances).map((v) => (
              <li key={v.id}>
                <span>
                  <strong>Dr {v.name}</strong> — {formatDateFr(v.debut)} → {formatDateFr(v.fin)}
                </span>
                <button
                  type="button"
                  className="secondaire"
                  disabled={bloque}
                  onClick={() => void executer(() => annulerCongeChirApi(v.id))}
                >
                  Réouvrir ses créneaux<span className="visuellement-cache"> (Dr {v.name})</span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="note">Aucun congé de chirurgien enregistré.</p>
        )}
      </div>

      {groupesChirurgiens(chirurgiens).map(({ specialite: s, chirurgiens: liste }) => (
        <div key={s.id} className="specialite-chir">
          <h3 style={{ borderLeftColor: s.color, background: s.bg }}>{s.label}</h3>
          {liste.length ? (
            <ul>
              {liste.map((c) => (
                <li key={c.name} style={{ borderLeftColor: s.color }}>
                  <span>Dr {c.name}</span>
                  <select
                    aria-label={`Spécialité de Dr ${c.name}`}
                    value={c.specialty ?? ''}
                    disabled={bloque}
                    onChange={(e) =>
                      void executer(() => changerSpecialiteChirApi(c.name, e.target.value as SpecialiteId))
                    }
                  >
                    {SPECIALTIES.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.label}
                      </option>
                    ))}
                  </select>
                </li>
              ))}
            </ul>
          ) : (
            <p className="note">Aucun chirurgien.</p>
          )}
        </div>
      ))}
    </section>
  );
}
