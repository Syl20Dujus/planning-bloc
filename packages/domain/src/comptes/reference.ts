/** Fiches de départ des comptes, tirées des référentiels (équipes IADE, MAR, bloc), sans coordonnées ni mot de passe. */
import { EQUIPE_BLOC, IADE_TEAM, MAR_TEAM, type Mode } from '../referentiels/equipes.js';
import type { Categorie } from './droits.js';

export interface CompteDeReference {
  readonly nom: string;
  readonly categorie: Categorie;
  readonly mode: Mode;
  readonly identifiant: string;
  readonly dateEntree: string;
}

export function comptesDeReference(): CompteDeReference[] {
  return [
    ...IADE_TEAM.map((p) => ({
      nom: p.name,
      categorie: 'iade' as const,
      mode: p.mode,
      identifiant: p.identifiant.toLowerCase(),
      dateEntree: p.dateEntree,
    })),
    ...MAR_TEAM.map((m) => ({
      nom: m.name,
      categorie: 'mar' as const,
      mode: m.mode,
      identifiant: m.identifiant.toLowerCase(),
      dateEntree: '',
    })),
    ...EQUIPE_BLOC.map((m) => ({
      nom: m.name,
      categorie: 'bloc' as const,
      mode: m.mode,
      identifiant: m.identifiant.toLowerCase(),
      dateEntree: '',
    })),
  ];
}
