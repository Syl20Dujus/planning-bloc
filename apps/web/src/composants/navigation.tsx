import { useSyncExternalStore } from 'react';
import type { Onglet } from '@planning/domain';

/** Largeur sous laquelle la coquille passe en disposition téléphone (barre basse). */
export const REQUETE_TELEPHONE = '(max-width: 40rem)';

function abonner(rappel: () => void) {
  if (typeof window.matchMedia !== 'function') return () => {};
  const mq = window.matchMedia(REQUETE_TELEPHONE);
  mq.addEventListener('change', rappel);
  return () => mq.removeEventListener('change', rappel);
}

const lire = () => typeof window.matchMedia === 'function' && window.matchMedia(REQUETE_TELEPHONE).matches;

/** Vrai sur un écran étroit (téléphone) ; faux là où `matchMedia` n'existe pas (tests jsdom). */
export function useTelephone(): boolean {
  return useSyncExternalStore(abonner, lire, () => false);
}

/** Tracés des icônes de la barre basse : traits de 2 px sur une grille de 24, sans remplissage. */
type NomIcone = Onglet | 'plus' | 'precedent' | 'suivant';

const TRACES: Partial<Record<NomIcone, string>> = {
  monplanning: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M9 15l2 2 4-4',
  planningmois: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M8 14h2M14 14h2M8 17h2M14 17h2',
  conges: 'M4 12l16-8-6 16-2-7-8-1z',
  bloc: 'M4 20V8l8-4 8 4v12M9 20v-6h6v6M4 20h16',
  dashboard: 'M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z',
  plus: 'M4 7h16M4 12h16M4 17h16',
  precedent: 'M15 5l-7 7 7 7',
  suivant: 'M9 5l7 7-7 7',
};

export function Icone({ nom }: { nom: NomIcone }) {
  return (
    <svg
      className="icone"
      viewBox="0 0 24 24"
      width="22"
      height="22"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={TRACES[nom] ?? TRACES.plus} />
    </svg>
  );
}

/** Libellés courts de la barre basse (4 entrées sur 375 px). */
export const LIBELLES_COURTS: Partial<Record<Onglet, string>> = {
  monplanning: 'Ma semaine',
  planningmois: 'Mois',
  conges: 'Absences',
  bloc: 'Bloc',
  dashboard: 'Tableau de bord',
};
