/** Habilitations par secteur des IADE et des MAR. Porté de js/01-donnees.js. */

export type SecteurCompetence =
  'gyneco' | 'ortho' | 'ctv' | 'digestif' | 'orl' | 'esthetique' | 'coeur' | 'hybride' | 'coro' | 'endos';

export interface SecteurSkill {
  readonly id: SecteurCompetence;
  readonly label: string;
  readonly detail: string;
}

/**
 * Secteurs, dans l'ordre des colonnes de SKILLS_MATRIX et MAR_SKILLS_MATRIX.
 * ⚠️ L'esthétique s'appelle `esthetique` ici et `plastie` dans SPECIALTIES.
 */
export const SECTOR_SKILLS: readonly SecteurSkill[] = [
  { id: 'gyneco', label: 'Gynéco', detail: 'Salles 1, 2, 5, 6 (Dr Baissas, Bassil, Tourné)' },
  { id: 'ortho', label: 'Orthopédie', detail: 'Salles 3, 4, 5 (Dr Muneton)' },
  { id: 'ctv', label: 'CTV', detail: 'Salles 10, 6, 5' },
  { id: 'digestif', label: 'Digestif', detail: 'Salles 7, 8' },
  { id: 'orl', label: 'ORL', detail: 'Salle 9' },
  { id: 'esthetique', label: 'Esthétique', detail: 'Salle 6 (Dr Lanfrey, Condrea)' },
  { id: 'coeur', label: 'Cœur', detail: 'Salle 11' },
  { id: 'hybride', label: 'Hybride', detail: 'Salle 12' },
  { id: 'coro', label: 'Coro', detail: 'Salle 3 / ETO' },
  { id: 'endos', label: 'Endos', detail: 'Endoscopie 1 et 2' },
];

/** 1 = habilité, 0 = non habilité, null = non renseigné (ne bloque pas une proposition). */
export type Habilitation = 0 | 1 | null;
export type MatriceCompetences = Readonly<Record<string, readonly Habilitation[]>>;

const CAROL: readonly Habilitation[] = [1, 1, 1, 1, 1, 1, 0, 1, 1, 1];

/** Tableur « Compétences IADE et MAR » de la structure, septembre 2026. */
export const SKILLS_MATRIX: MatriceCompetences = {
  Alex: [1, 1, 1, 1, 1, 1, 0, 1, 1, 1],
  Carol: CAROL,
  Christine: [1, 1, 0, 1, 0, 0, 0, 0, 0, 1],
  Cindy: [1, 1, 1, 1, 1, 1, 0, 1, 1, 1],
  'Jean Yves': [1, 1, 1, 1, 1, 1, 0, 1, 1, 1],
  Nadia: [1, 1, 1, 1, 1, 1, 0, 0, 1, 1],
  Natacha: [1, 1, 1, 1, 1, 1, 0, 1, 1, 1],
  Philippe: [1, 1, 0, 1, 1, 1, 0, 1, 1, 1],
  Raphaël: [1, 1, 1, 1, 1, 1, 0, 1, 1, 1],
  Sylvain: [1, 1, 1, 1, 1, 1, 0, 1, 1, 1],
  Sébastien: [1, 1, 1, 1, 1, 1, 0, 1, 1, 1],
  Thibault: [1, 1, 0, 1, 1, 1, 0, 1, 1, 1],
  'Nouvelle IADE': [...CAROL], // provisoire : habilitations de Carol, à confirmer à l'embauche
};

export const MAR_SKILLS_MATRIX: MatriceCompetences = {
  Bianca: [1, 1, 0, 1, 0, 1, 0, 1, 1, 1],
  Cacheux: [1, 1, 1, 1, 0, 1, 1, 1, 1, 1],
  Chaarani: [0, 0, 0, 0, 0, 0, 0, 0, 0, 1],
  Chessa: [0, 0, 0, 0, 0, 0, 0, 0, 0, 1],
  Cuignet: [1, 1, 1, 1, 0, 1, 0, 0, 1, 1],
  Dobrowolska: [1, 1, 1, 1, 0, 1, 0, 0, 1, 1],
  Fratani: [1, 1, 1, 1, 0, 1, 0, 0, 1, 1],
  Guinot: [1, 1, 1, 1, 0, 1, 1, 1, 1, 1],
  Landi: [1, 1, 1, 1, 0, 1, 1, 1, 1, 1],
  Maghrebi: [1, 1, 1, 1, 0, 1, 1, 1, 1, 1],
  Marchesan: [1, 1, 1, 1, 0, 1, 1, 1, 1, 1],
  Meriem: [1, 1, 1, 1, 0, 1, 0, 0, 1, 1],
  Missaoui: [1, 1, 1, 1, 0, 1, 0, 0, 1, 1],
  Montis: [1, 1, 1, 1, 0, 1, 0, 0, 1, 1],
  Muanasaka: [1, 1, 1, 1, 0, 1, 0, 0, 1, 1],
  Perez: [1, 1, 1, 1, 0, 1, 0, 0, 1, 1],
  Radutoiu: [1, 1, 1, 1, 0, 1, 0, 0, 1, 1],
  Soltani: [1, 1, 1, 1, 0, 1, 0, 0, 1, 1],
  Tartaglia: [1, 1, 1, 1, 0, 1, 1, 1, 1, 1],
  Wolter: [1, 1, 1, 1, 0, 1, 0, 1, 1, 1],
};
