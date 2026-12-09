/**
 * Équipes IADE, MAR et bloc, roulement de référence, rôles. Porté de js/01-donnees.js.
 * Les coordonnées personnelles (téléphone, courriel, adresse) ne sont volontairement pas dans le dépôt :
 * elles seront saisies en base (étape 4).
 */
import type { IsoDate, JourOuvre, Parite } from '../calendrier/dates.js';
import type { Jour } from './gabarit.js';

export type Mode =
  | 'lecteur_iade'
  | 'editeur_iade1'
  | 'editeur_iade2'
  | 'lecteur_mar'
  | 'editeur_mar'
  | 'editeur_bloc'
  | 'lecteur_bloc';

export const MODE_LABELS: Readonly<Record<Mode, string>> = {
  lecteur_iade: 'Lecteur IADE',
  editeur_iade1: 'Éditeur Cadre IADE 1',
  editeur_iade2: 'Éditeur Cadre IADE 2',
  lecteur_mar: 'Lecteur MAR',
  editeur_mar: 'Éditeur MAR référent',
  editeur_bloc: 'Éditeur Cadre de bloc',
  lecteur_bloc: 'Lecteur Cadre de bloc',
};

export interface Iade {
  readonly name: string;
  /** Quotité en % (contrat / 35, arrondie au dixième). */
  readonly pct: number;
  /** Heures hebdomadaires du contrat. */
  readonly contrat: number;
  readonly repos: readonly Jour[];
  /** Christine : pas de jour de repos fixe. */
  readonly flexRepos?: true;
  readonly rule: string;
  readonly mode: Mode;
  readonly identifiant: string;
  readonly dateEntree: IsoDate | '';
}

/** Dates d'entrée fournies par la structure (jour et mois approximés au 1er janvier quand seule l'année est connue). */
export const IADE_ENTREE_EXEMPLE: Readonly<Record<string, IsoDate>> = {
  Philippe: '2005-01-01',
  Cindy: '2025-01-01',
  Nadia: '2014-01-01',
  Carol: '2016-01-01',
  Sylvain: '2021-11-01',
  Alex: '2024-01-01',
  Raphaël: '2026-01-01',
  'Jean Yves': '2024-01-01',
  Thibault: '2026-09-01',
  Christine: '2025-12-01',
  Natacha: '2024-01-01',
};

/** Anciennes dates d'exemple : remplacées par les vraies si elles n'ont pas été modifiées à la main. */
export const IADE_ENTREE_ANCIENNES: Readonly<Record<string, IsoDate>> = {
  Nadia: '2014-10-05',
  Cindy: '2020-10-01',
  'Jean Yves': '2004-03-15',
  Philippe: '2016-10-10',
  Christine: '2011-10-15',
  Alex: '2023-10-01',
  Raphaël: '1995-05-01',
  Carol: '2018-06-12',
  Natacha: '2007-10-20',
  Sylvain: '2021-04-01',
  Thibault: '2015-02-01',
};

/** Contrats différents du temps plein (35 h). */
export const IADE_CONTRATS: Readonly<Record<string, number>> = {
  Philippe: 33,
  'Jean Yves': 30.75,
  Cindy: 30.75,
  Nadia: 30.75,
  Christine: 18,
};

export const IADE_CADRES: Readonly<Record<string, Mode>> = {
  Sylvain: 'editeur_iade1',
  Alex: 'editeur_iade2',
};

/** « Jean Yves » → « jean.yves ». */
export function defaultIdentifiant(name: string): string {
  return name.toLowerCase().replace(/\s+/g, '.');
}

type IadeSaisie = Omit<Iade, 'mode' | 'identifiant' | 'dateEntree'> &
  Partial<Pick<Iade, 'mode' | 'identifiant' | 'dateEntree'>>;

/**
 * Applique les données de référence de la structure à une fiche (y compris une fiche déjà enregistrée) :
 * date d'entrée si vide ou encore à l'ancienne valeur d'exemple, contrat et quotité, rôle de cadre si la personne
 * est simple lectrice. Ne modifie pas la fiche reçue.
 */
export function applyIadeReferenceData(p: IadeSaisie): Iade {
  const dateEntree =
    !p.dateEntree || p.dateEntree === IADE_ENTREE_ANCIENNES[p.name]
      ? IADE_ENTREE_EXEMPLE[p.name] || p.dateEntree || ''
      : p.dateEntree;
  const contrat = IADE_CONTRATS[p.name] ?? 35;
  const cadre = IADE_CADRES[p.name];
  const mode = p.mode ?? 'lecteur_iade';
  return {
    ...p,
    pct: Math.round((contrat / 35) * 1000) / 10,
    contrat,
    mode: cadre && mode === 'lecteur_iade' ? cadre : mode,
    identifiant: p.identifiant || defaultIdentifiant(p.name),
    dateEntree,
  };
}

const IADE_SAISIE: readonly IadeSaisie[] = [
  {
    name: 'Nadia',
    pct: 87.9,
    contrat: 30.75,
    repos: ['lundi', 'mardi'],
    rule: '3 jours en 18H, du mercredi au vendredi.',
  },
  {
    name: 'Cindy',
    pct: 87.9,
    contrat: 30.75,
    repos: ['jeudi', 'vendredi'],
    rule: '3 jours en 18H, du lundi au mercredi.',
  },
  {
    name: 'Jean Yves',
    pct: 87.9,
    contrat: 30.75,
    repos: ['jeudi', 'vendredi'],
    rule: '3 jours en 18H, du lundi au mercredi.',
  },
  {
    name: 'Philippe',
    pct: 94.3,
    contrat: 33,
    repos: ['mercredi'],
    rule: 'Travaille toujours lundi, mardi, jeudi, vendredi. Fait deux 18H et deux 14H (ou 11H45), répartis indifféremment dans la semaine selon les besoins.',
  },
  {
    name: 'Christine',
    pct: 51.4,
    contrat: 18,
    repos: [],
    flexRepos: true,
    rule: "Mi-temps thérapeutique. Travaille 3 jours par semaine en 14H, sans jour de repos fixe : en priorité sur les créneaux d'orthopédie non pourvus, sinon en renfort au bloc les jours les plus chargés.",
  },
  // ⚠️ Alex et Raphaël : le texte parle du jeudi alors que le roulement (IADE_SEMAINE_*) change le mercredi.
  {
    name: 'Alex',
    pct: 100,
    contrat: 35,
    repos: ['jeudi', 'vendredi'],
    rule: '3 jours en 20H, sauf les jeudis des semaines impaires en 18H. Travaille toujours du lundi au mercredi.',
  },
  {
    name: 'Raphaël',
    pct: 100,
    contrat: 35,
    repos: ['lundi', 'mardi'],
    rule: '3 jours en 20H, sauf les jeudis des semaines paires en 18H.',
  },
  {
    name: 'Carol',
    pct: 100,
    contrat: 35,
    repos: ['mercredi'],
    rule: 'Travaille toujours lundi, mardi, jeudi, vendredi. Deux 18H, un 16H, un 14H ou 11H45.',
  },
  {
    name: 'Nouvelle IADE',
    pct: 100,
    contrat: 35,
    repos: ['mercredi'],
    rule: 'Reprend le roulement de Carol à partir du 04/01/2027 (embauche en cours, nom à remplacer). Travaille toujours lundi, mardi, jeudi, vendredi. Deux 18H, un 16H, un 14H ou 11H45.',
  },
  {
    name: 'Sébastien',
    pct: 100,
    contrat: 35,
    repos: ['mercredi'],
    rule: 'Travaille toujours lundi, mardi, jeudi, vendredi. Deux 18H, un 16H, un 14H ou 11H45.',
  },
  {
    name: 'Natacha',
    pct: 100,
    contrat: 35,
    repos: ['jeudi'],
    rule: 'Travaille toujours lundi, mardi, mercredi, vendredi. Deux 18H, un 16H, un 14H ou 11H45.',
  },
  {
    name: 'Sylvain',
    pct: 100,
    contrat: 35,
    repos: ['vendredi'],
    rule: 'Travaille toujours lundi, mardi, mercredi, jeudi. Deux 18H, un 16H, un 14H ou 11H45.',
  },
  {
    name: 'Thibault',
    pct: 100,
    contrat: 35,
    repos: ['mercredi'],
    rule: 'Travaille toujours lundi, mardi, jeudi, vendredi. Deux 18H, un 16H, un 14H ou 11H45.',
  },
];

/** Équipe IADE initiale, données de référence appliquées (modifiable dans l'appli). */
export const IADE_TEAM: readonly Iade[] = IADE_SAISIE.map(applyIadeReferenceData);

/** Horaire prévu d'un jour : code d'horaire (« 18H »…), « repos » ou « variable » (Christine). */
export type HorairePrevu = string;
export type Roulement = Readonly<Record<string, Readonly<Record<JourOuvre, HorairePrevu>>>>;

/** Roulement IADE des semaines impaires. Heures effectives, sans pause repas déduite. */
export const IADE_SEMAINE_IMPAIRE: Roulement = {
  Nadia: { lundi: 'repos', mardi: 'repos', mercredi: '18H', jeudi: '18H', vendredi: '18H' },
  Cindy: { lundi: '18H', mardi: '18H', mercredi: '18H', jeudi: 'repos', vendredi: 'repos' },
  'Jean Yves': { lundi: '18H', mardi: '18H', mercredi: '18H', jeudi: 'repos', vendredi: 'repos' },
  Philippe: { lundi: '18H', mardi: '14H', mercredi: 'repos', jeudi: '18H', vendredi: '14H' },
  Christine: {
    lundi: 'variable',
    mardi: 'variable',
    mercredi: 'variable',
    jeudi: 'variable',
    vendredi: 'variable',
  },
  Alex: { lundi: '20H', mardi: '20H', mercredi: '18H', jeudi: 'repos', vendredi: 'repos' },
  Raphaël: { lundi: 'repos', mardi: 'repos', mercredi: '20H', jeudi: '20H', vendredi: '20H' },
  Carol: { lundi: '18H', mardi: '16H', mercredi: 'repos', jeudi: '14H', vendredi: '18H' },
  'Nouvelle IADE': { lundi: '18H', mardi: '16H', mercredi: 'repos', jeudi: '14H', vendredi: '18H' }, // roulement de Carol à partir du 04/01/2027
  Sébastien: { lundi: '18H', mardi: '16H', mercredi: 'repos', jeudi: '18H', vendredi: '14H' },
  Natacha: { lundi: '18H', mardi: '18H', mercredi: '16H', jeudi: 'repos', vendredi: '14H' },
  Sylvain: { lundi: '16H', mardi: '18H', mercredi: '18H', jeudi: '14H', vendredi: 'repos' },
  Thibault: { lundi: '18H', mardi: '18H', mercredi: 'repos', jeudi: '16H', vendredi: '14H' },
};

const DIFF_PAIRE: Readonly<Record<string, Partial<Record<JourOuvre, HorairePrevu>>>> = {
  Alex: { mercredi: '20H' },
  Raphaël: { mercredi: '18H' },
  Carol: { jeudi: '18H', vendredi: '14H' },
  'Nouvelle IADE': { jeudi: '18H', vendredi: '14H' },
  Sébastien: { jeudi: '14H', vendredi: '18H' },
};

/** Roulement des semaines paires : celui des impaires, sauf pour quelques personnes. */
export const IADE_SEMAINE_PAIRE: Roulement = Object.fromEntries(
  Object.entries(IADE_SEMAINE_IMPAIRE).map(([n, sem]) => [n, { ...sem, ...DIFF_PAIRE[n] }]),
);

export function roulement(parite: Parite): Roulement {
  return parite === 'paire' ? IADE_SEMAINE_PAIRE : IADE_SEMAINE_IMPAIRE;
}

/**
 * À partir de cette date, les 14H / 11H45 / 16H / 18H d'un temps plein ne sont plus attachés à un jour fixe :
 * la répartition automatique les place chaque semaine selon les besoins (mêmes heures sur la semaine).
 */
export const ROUL_ADJ_START: IsoDate = '2027-01-04';

/** Seuils d'ancienneté (années) ouvrant une prime, puis des jours de congé supplémentaires. */
export const ANCIENNETE_THRESHOLDS_PRIME: readonly number[] = [3, 6, 9, 12, 15, 18, 20];
export const ANCIENNETE_THRESHOLDS_CONGE: readonly number[] = [10, 20, 30];

/** Libellés génériques du gabarit (« IADE 3 », « MAR 1 ») avant affectation nominative. */
export const IADE_GENERIC: readonly string[] = Array.from({ length: 9 }, (_, i) => `IADE ${i + 1}`);
export const MAR_GENERIC: readonly string[] = Array.from({ length: 8 }, (_, i) => `MAR ${i + 1}`);

/** Noms proposés dans les menus d'affectation IADE. */
export const IADE_NAMES: readonly string[] = IADE_TEAM.map((p) => p.name).concat(['IADE Remplaçant']);

export const MAR_NAMES_BASE: readonly string[] = [
  'Bianca',
  'Cacheux',
  'Chaarani',
  'Chessa',
  'Cuignet',
  'Dobrowolska',
  'Fratani',
  'Guinot',
  'Landi',
  'Maghrebi',
  'Marchesan',
  'Mas',
  'Meriem',
  'Missaoui',
  'Montis',
  'Muanasaka',
  'Perez',
  'Radutoiu',
  'Soltani',
  'Tartaglia',
  'Wolter',
];

export interface Membre {
  readonly name: string;
  readonly mode: Mode;
  readonly identifiant: string;
}

export const MAR_TEAM: readonly Membre[] = MAR_NAMES_BASE.map((n): Membre => ({
  name: n,
  mode: 'lecteur_mar',
  identifiant: n.toLowerCase(),
})).concat([{ name: 'MAR Remplaçant', mode: 'lecteur_mar', identifiant: 'mar.remplacant' }]);

export const MAR_NAMES: readonly string[] = MAR_TEAM.map((m) => m.name);

export const EQUIPE_BLOC: readonly Membre[] = [
  { name: 'Cadre de bloc', mode: 'editeur_bloc', identifiant: 'cadre.bloc' },
];
