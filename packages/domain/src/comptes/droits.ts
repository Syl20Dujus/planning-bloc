/**
 * Comptes : catégories de personnes, modes (droits) autorisés, règles de retrait et mot de passe temporaire.
 * Porté de js/12-comptes.js (hors affichage HTML et hors « Mon planning », qui ira dans apps/web).
 */
import type { Mode } from '../referentiels/equipes.js';

export type Categorie = 'iade' | 'mar' | 'bloc';

export const CATEGORIES: readonly Categorie[] = ['iade', 'mar', 'bloc'];

/** Modes proposés dans la fiche d'une personne selon son équipe (`renderEquipeIade`, `renderEquipeMar`, `renderDroitsTab`). */
export const MODES_PAR_CATEGORIE: Readonly<Record<Categorie, readonly Mode[]>> = {
  iade: ['lecteur_iade', 'editeur_iade1', 'editeur_iade2'],
  mar: ['lecteur_mar', 'editeur_mar'],
  bloc: ['lecteur_bloc', 'editeur_bloc'],
};

/** Mode donné par défaut à une nouvelle personne de l'équipe. */
export const MODE_PAR_DEFAUT: Readonly<Record<Categorie, Mode>> = {
  iade: 'lecteur_iade',
  mar: 'lecteur_mar',
  bloc: 'lecteur_bloc',
};

export function categorieDuMode(mode: Mode): Categorie {
  return CATEGORIES.find((c) => MODES_PAR_CATEGORIE[c].includes(mode)) as Categorie;
}

export function modeAutorise(categorie: Categorie, mode: Mode): boolean {
  return MODES_PAR_CATEGORIE[categorie].includes(mode);
}

/** Ancienne appli : une fiche est modifiable dès que le rôle connecté commence par « editeur ». */
export function estEditeur(mode: Mode): boolean {
  return mode.startsWith('editeur');
}

/** Personnes génériques que l'on ne retire jamais de l'équipe. */
export const PERSONNES_NON_RETIRABLES: readonly string[] = ['MAR Remplaçant'];

export function peutRetirer(nom: string): boolean {
  return !PERSONNES_NON_RETIRABLES.includes(nom);
}

/** Alphabet sans caractères ambigus (ni I, O, 0, 1). */
export const ALPHABET_MOT_DE_PASSE_TEMPORAIRE = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const LONGUEUR_MOT_DE_PASSE_TEMPORAIRE = 8;

/**
 * Mot de passe temporaire de 8 caractères (`genTempPassword`). Le hasard est fourni par l'appelant
 * (`crypto.getRandomValues` côté serveur) pour garder la fonction pure et testable.
 */
export function motDePasseTemporaire(aleatoire: ArrayLike<number>): string {
  if (aleatoire.length < LONGUEUR_MOT_DE_PASSE_TEMPORAIRE) {
    throw new RangeError(`${LONGUEUR_MOT_DE_PASSE_TEMPORAIRE} valeurs aléatoires attendues`);
  }
  let out = '';
  for (let i = 0; i < LONGUEUR_MOT_DE_PASSE_TEMPORAIRE; i++) {
    const n = aleatoire[i] as number;
    out += ALPHABET_MOT_DE_PASSE_TEMPORAIRE[n % ALPHABET_MOT_DE_PASSE_TEMPORAIRE.length];
  }
  return out;
}

/** Longueur minimale d'un mot de passe choisi (l'ancienne appli acceptait tout mot de passe non vide). */
export const LONGUEUR_MIN_MOT_DE_PASSE = 8;

/**
 * Empreintes SHA-256 (hex) des anciens mots de passe de démonstration (« demo », « Demo ») de l'ancienne appli :
 * une empreinte héritée égale à l'une d'elles n'ouvre jamais de session.
 */
export const EMPREINTES_DEMO: readonly string[] = [
  '2a97516c354b68848cdbd8f54a226a0a55b21ed138e207ad6c5cbb9c00aa5aea',
  '8a2cc0673b1c428315fe84c0138d95c3ddda30baf81e7d9aa821f1ca47098193',
];

/** Empreinte de l'ancienne appli (SHA-256 hex, `hashPassword`) reprise telle quelle, hors démonstration. */
export function empreinteHeriteeAcceptee(empreinte: string): boolean {
  return /^[0-9a-f]{64}$/.test(empreinte) && !EMPREINTES_DEMO.includes(empreinte);
}
