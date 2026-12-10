/** Lecture d'une case : créneau ouvert, poste non pourvu, type de personnel. Porté de js/03-salles.js et js/04. */
import { IADE_TEAM, type Iade } from '../referentiels/equipes.js';
import { isClosedLabel } from '../referentiels/specialites.js';
import type { Cellule, TypePersonnel } from './types.js';

type CaseLue = Pick<Cellule, 'chir' | 'staff'> & Partial<Cellule>;

/** Créneau programmé : un chirurgien (ou une activité) et pas une salle fermée. */
export function isOpenSlot(cell: Pick<Cellule, 'chir'> | null | undefined): boolean {
  return !!(cell && cell.chir && cell.chir.trim() !== '' && !isClosedLabel(cell.chir));
}

/** Créneau ouvert sans personnel (hors cases du réel où aucun type n'est attendu). */
export function isStaffMissing(cell: CaseLue): boolean {
  return isOpenSlot(cell) && (!cell.staff || cell.staff === '—') && !(cell.reel && !cell.staffType);
}

/** IADE ou MAR, d'après le nom (ou le type mémorisé quand le poste a été laissé « non attribué »). */
export function staffTypeOfCell(
  cell: Partial<Pick<Cellule, 'staff' | 'staffType' | 'reel'>>,
  iadeTeam: readonly Iade[] = IADE_TEAM,
): TypePersonnel | null {
  if (cell.reel) return cell.staffType || null;
  if (cell.staff && cell.staff !== '—') {
    const staff = cell.staff;
    return /^IADE/i.test(staff) || iadeTeam.some((p) => staff.includes(p.name)) ? 'iade' : 'mar';
  }
  return cell.staffType || null;
}

/** « IADE 1…9 » et « MAR 1…8 » ne sont pas des personnes : ils indiquent un poste à pourvoir. */
export function isGenericStaff(t: string | null | undefined): boolean {
  return !!t && /^(IADE|MAR)\s*\d+$/i.test(t.trim());
}

/** Repère « IADE n » du gabarit, attribué par la répartition automatique. */
export function isIadeGeneric(t: string | null | undefined): boolean {
  return !!t && /^IADE\s*\d+$/i.test(String(t).trim());
}

/** « iade  3 » → « IADE 3 ». */
export function autoLabelKey(t: string): string {
  return String(t).trim().toUpperCase().replace(/\s+/g, ' ');
}

/** La personne tient-elle la case (en titre ou en plus, hors arrêt maladie) ? */
export function cellHasStaff(c: Partial<Cellule> | null | undefined, name: string): boolean {
  return !!c && (c.staff === name || !!c.also?.some((a) => a.name === name && !a.abs));
}
