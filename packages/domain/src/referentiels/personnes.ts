/** Couleur individuelle et reconnaissance d'un nom de personne dans une étiquette. Porté de js/01-donnees.js. */
import { IADE_TEAM, MAR_TEAM } from './equipes.js';

/** Teintes vives, distinctes de celles des spécialités, lisibles sur fond clair ou teinté. */
export const PERSON_COLOR_PALETTE: readonly string[] = [
  '#C0392B', '#2471A3', '#7D3C98', '#117864', '#B9770E', '#1F618D', '#A93226', '#229954',
  '#6C3483', '#B03A2E', '#148F77', '#8E44AD', '#D68910', '#2E86C1', '#CB4335', '#28B463',
  '#7B241C', '#2980B9', '#9B59B6', '#138D75', '#D35400', '#1ABC9C', '#884EA0', '#E67E22',
]; // prettier-ignore

/** Couleur stable d'une personne (hachage du nom) ; gris pour un nom vide. */
export function personColor(name: string | null | undefined): string {
  if (!name) return '#5C6E6C';
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  return PERSON_COLOR_PALETTE[hash % PERSON_COLOR_PALETTE.length] as string;
}

const NOMS_CONNUS: readonly string[] = IADE_TEAM.map((p) => p.name).concat(MAR_TEAM.map((m) => m.name));

/**
 * Premier nom connu (IADE puis MAR) contenu dans une étiquette de créneau (« Dr Wolter », « NADIA 18H »…).
 * ⚠️ Correspondance par sous-chaîne : « alexandre » est reconnu comme « Alex ».
 */
export function knownPersonName(
  staffText: string | null | undefined,
  noms: readonly string[] = NOMS_CONNUS,
): string | null {
  if (!staffText) return null;
  const lower = staffText.toLowerCase();
  return noms.find((n) => lower.includes(n.toLowerCase())) ?? null;
}
