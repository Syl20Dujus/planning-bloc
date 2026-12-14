/**
 * Qui dépose et qui décide, pour les demandes, souhaits et échanges. Porté de `isEditorIade` / `isEditorMar`,
 * `exchangeRole`, `souhaitsRole` et des contrôles de `requestCard`, `renderEchanges`, `canValidateSouhait`.
 * Ajout de la refonte : avec des comptes personnels, un lecteur ne dépose que pour lui-même (l'ancienne appli
 * laissait choisir n'importe quel nom) ; l'éditeur de la profession dépose pour toute son équipe.
 */
import type { Mode } from '../referentiels/equipes.js';
import type { TypePersonnel } from '../planning/types.js';

export function estEditeurIade(mode: Mode): boolean {
  return mode === 'editeur_iade1' || mode === 'editeur_iade2';
}

export function estEditeurMar(mode: Mode): boolean {
  return mode === 'editeur_mar';
}

/** Valide ou refuse les demandes, souhaits et échanges de cette profession. */
export function peutDecider(mode: Mode, role: TypePersonnel): boolean {
  return role === 'iade' ? estEditeurIade(mode) : estEditeurMar(mode);
}

/** Profession des demandes que le compte dépose et voit dans Échanges ; null pour les cadres de bloc. */
export function professionDuMode(mode: Mode): TypePersonnel | null {
  if (mode === 'lecteur_iade' || estEditeurIade(mode)) return 'iade';
  if (mode === 'lecteur_mar' || estEditeurMar(mode)) return 'mar';
  return null;
}

/**
 * Le compte peut-il déposer (ou retirer) une demande, un souhait ou un échange au nom de `pour` ?
 * `membres` : noms de l'équipe de la profession concernée.
 */
export function peutDeposerPour(
  compte: { readonly mode: Mode; readonly nom: string },
  role: TypePersonnel,
  pour: string,
  membres: readonly string[],
): boolean {
  if (!membres.includes(pour)) return false;
  if (peutDecider(compte.mode, role)) return true;
  return professionDuMode(compte.mode) === role && compte.nom === pour;
}
