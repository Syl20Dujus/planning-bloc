/**
 * Onglet « Comptes et droits » (`renderDroitsTab`, js/12) : comptes de connexion regroupés par équipe, avec leurs
 * droits et l'état de leur mot de passe. L'ancienne appli n'éditait ici que l'équipe du bloc (les IADE et MAR se
 * réglaient dans leurs fiches) ; la nouvelle gère tous les comptes au même endroit.
 */
import { EQUIPE_BLOC, IADE_NAMES, MAR_NAMES, type Mode } from '../referentiels/equipes.js';
import { CATEGORIES, MODES_PAR_CATEGORIE, type Categorie } from './droits.js';

/** Ce que l'écran lit d'un compte (vue renvoyée par `GET /api/personnes`). */
export interface CompteVu {
  readonly id: number;
  readonly nom: string;
  readonly categorie: Categorie;
  readonly mode: Mode;
  readonly identifiant: string;
  readonly aMotDePasse: boolean;
  readonly doitChangerMotDePasse: boolean;
}

export type EtatCompte = 'actif' | 'a-changer' | 'sans-mot-de-passe';

export const LIBELLES_ETAT_COMPTE: Readonly<Record<EtatCompte, string>> = {
  actif: 'Actif',
  'a-changer': 'Mot de passe provisoire',
  'sans-mot-de-passe': 'Sans mot de passe : ne peut pas se connecter',
};

export function etatCompte(c: Pick<CompteVu, 'aMotDePasse' | 'doitChangerMotDePasse'>): EtatCompte {
  if (!c.aMotDePasse) return 'sans-mot-de-passe';
  return c.doitChangerMotDePasse ? 'a-changer' : 'actif';
}

export const TITRES_EQUIPES: Readonly<Record<Categorie, string>> = {
  iade: 'Équipe IADE',
  mar: 'Équipe MAR',
  bloc: 'Équipe du bloc',
};

/** Noms connus du planning, par équipe : un compte dont le nom n'y figure pas n'aura pas de planning à lui. */
const NOMS_PLANNING: Readonly<Record<Categorie, readonly string[]>> = {
  iade: IADE_NAMES,
  mar: MAR_NAMES,
  bloc: EQUIPE_BLOC.map((p) => p.name),
};

export interface LigneCompte<C extends CompteVu = CompteVu> {
  readonly compte: C;
  readonly etat: EtatCompte;
  /** Le nom ne correspond à personne du planning (IADE, MAR) : la personne se connecte mais n'a pas de planning. */
  readonly horsPlanning: boolean;
}

export interface GroupeComptes<C extends CompteVu = CompteVu> {
  readonly categorie: Categorie;
  readonly titre: string;
  readonly modes: readonly Mode[];
  readonly lignes: readonly LigneCompte<C>[];
}

/** Comptes regroupés par équipe (IADE, MAR, bloc), triés par nom. */
export function groupesComptes<C extends CompteVu>(comptes: readonly C[]): GroupeComptes<C>[] {
  return CATEGORIES.map((categorie) => ({
    categorie,
    titre: TITRES_EQUIPES[categorie],
    modes: MODES_PAR_CATEGORIE[categorie],
    lignes: comptes
      .filter((c) => c.categorie === categorie)
      .sort((a, b) => a.nom.localeCompare(b.nom, 'fr'))
      .map((compte) => ({
        compte,
        etat: etatCompte(compte),
        horsPlanning: categorie !== 'bloc' && !NOMS_PLANNING[categorie].includes(compte.nom),
      })),
  }));
}

/** Identifiant proposé pour une nouvelle personne : nom en minuscules, sans accents ni espaces (comme l'ancienne appli). */
export function identifiantPropose(nom: string): string {
  return nom
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.+|\.+$/g, '');
}
