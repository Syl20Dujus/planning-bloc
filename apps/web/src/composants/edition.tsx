import { Fragment } from 'react';
import type { Menu, Repere } from '@planning/domain';
import { useEdition } from '../planning';

/** Menu déroulant décrit par le paquet métier (options, groupes, options non sélectionnables). */
export function MenuDeroulant({
  menu,
  libelle,
  onChange,
  className = 'menu-affectation',
}: {
  menu: Menu;
  libelle: string;
  onChange: (valeur: string) => void;
  className?: string;
}) {
  const { pret, envoi } = useEdition();
  const options = (g: Menu['groupes'][number]) =>
    g.options.map((o, i) => (
      <option key={`${i}-${o.value}`} value={o.value} disabled={o.disabled}>
        {o.label}
      </option>
    ));
  return (
    <select
      className={className}
      aria-label={libelle}
      value={menu.valeur}
      disabled={!pret || envoi}
      onChange={(e) => onChange(e.target.value)}
    >
      {menu.groupes.map((g, i) =>
        g.label ? (
          <optgroup key={g.label} label={g.label}>
            {options(g)}
          </optgroup>
        ) : (
          // options hors groupe : directement dans le select
          <Fragment key={`sans-groupe-${i}`}>{options(g)}</Fragment>
        ),
      )}
    </select>
  );
}

/** Message d'erreur de la dernière modification refusée par le serveur. */
export function ErreurEdition() {
  const { erreur } = useEdition();
  return erreur ? (
    <p role="alert" className="erreur">
      {erreur}
    </p>
  ) : null;
}

/** Repères éditeur d'une case : poste vide, horaire, conflit. */
export function Reperes({ liste }: { liste: readonly Repere[] }) {
  if (!liste.length) return null;
  return (
    <ul className="reperes">
      {liste.map((r) => (
        <li key={r.text} className={`repere repere-${r.kind}`}>
          {r.text}
        </li>
      ))}
    </ul>
  );
}
