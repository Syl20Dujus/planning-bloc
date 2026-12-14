import {
  formatDateFr,
  isoShift,
  personColor,
  type CaseSalle,
  type IsoDate,
  type Specialite,
} from '@planning/domain';

/** Personnel d'une case de salle : personne (et horaire), autres personnes notées, échange, poste à pourvoir. */
export function PersonnelCase({ c }: { c: CaseSalle }) {
  const { cell } = c;
  return (
    <>
      {cell.staff && cell.staff !== '—' ? (
        <Personne nom={cell.staff} connu={c.personne} horaire={cell.hor} />
      ) : c.manquant ? (
        <PosteManquant type={c.staffType} />
      ) : (
        <span className="vide">—</span>
      )}
      {cell.also?.map((a) => (
        <div key={a.name} className="aussi">
          + <Personne nom={a.name} horaire={a.abs ? 'arrêt' : a.hor} />
        </div>
      ))}
      {cell.exchangedFrom && (
        <div className="echange">⇄ Échange validé · à la place de {cell.exchangedFrom}</div>
      )}
    </>
  );
}

/** Choix d'une date, avec jour précédent / suivant. */
export function SelecteurDate({
  date,
  onChange,
  pas = 1,
  libelle = 'Date',
}: {
  date: IsoDate;
  onChange: (iso: IsoDate) => void;
  pas?: number;
  libelle?: string;
}) {
  const unite = pas === 7 ? 'Semaine' : 'Jour';
  return (
    <div className="selecteur-date">
      <button type="button" className="secondaire" onClick={() => onChange(isoShift(date, -pas))}>
        ← {unite} précédent{pas === 7 ? 'e' : ''}
      </button>
      <label>
        {libelle}
        <input
          type="date"
          value={date}
          required
          onChange={(e) => e.target.value && onChange(e.target.value as IsoDate)}
        />
      </label>
      <button type="button" className="secondaire" onClick={() => onChange(isoShift(date, pas))}>
        {unite} suivant{pas === 7 ? 'e' : ''} →
      </button>
      <span className="note">{formatDateFr(date)}</span>
    </div>
  );
}

/** Groupe de boutons à choix unique (matin / après-midi, IADE / MAR…). */
export function Choix<T extends string>({
  libelle,
  valeur,
  options,
  onChange,
}: {
  libelle: string;
  valeur: T;
  options: readonly (readonly [T, string])[];
  onChange: (v: T) => void;
}) {
  return (
    <div role="group" aria-label={libelle} className="choix">
      {options.map(([v, l]) => (
        <button
          key={v}
          type="button"
          aria-pressed={v === valeur}
          className={v === valeur ? 'actif' : 'secondaire'}
          onClick={() => onChange(v)}
        >
          {l}
        </button>
      ))}
    </div>
  );
}

/** Nom d'une personne avec sa pastille de couleur individuelle. */
export function Personne({
  nom,
  connu,
  horaire,
}: {
  nom: string;
  connu?: string | null;
  horaire?: string | undefined;
}) {
  return (
    <span className="personne">
      <span className="pastille" style={{ background: personColor(connu ?? nom) }} aria-hidden="true" />
      {nom}
      {horaire && <span className="horaire">{horaire}</span>}
    </span>
  );
}

/** Étiquette de spécialité (bordure à la couleur de la spécialité, texte foncé lisible). */
export function EtiquetteSpecialite({ spec }: { spec: Specialite }) {
  return (
    <span className="specialite" style={{ borderColor: spec.color, background: spec.bg }}>
      {spec.label}
    </span>
  );
}

/** Poste à pourvoir. */
export function PosteManquant({ type }: { type: 'iade' | 'mar' | null }) {
  return (
    <span className={`manquant manquant-${type ?? 'inconnu'}`}>
      {type === 'iade' ? 'IADE à attribuer' : type === 'mar' ? 'MAR à attribuer' : 'Personnel à attribuer'}
    </span>
  );
}
