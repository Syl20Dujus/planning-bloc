/**
 * « Planning types » : modification du gabarit (planning type des salles par parité, jour et demi-journée).
 * Porté de `renderPlanningTypes` (js/09-ecrans.js) sans l'affichage. L'ancienne appli modifiait `PLANNING` en place ;
 * ici le gabarit modifié est rangé à part, case par case (`CasesGabarit`), puis fusionné avec le gabarit de référence.
 */
import type { JourOuvre, Parite } from '../calendrier/dates.js';
import { IADE_GENERIC, MAR_GENERIC } from '../referentiels/equipes.js';
import { JOUR_LABELS_FULL, PLANNING, type Demi, type Gabarit, type Slot } from '../referentiels/gabarit.js';
import { ROOMS, type RoomId } from '../referentiels/salles.js';
import { CLOSED_LABEL, isClosedLabel } from '../referentiels/specialites.js';
import type { LigneJournal } from '../planning/modifications.js';
import type { TypePersonnel } from '../planning/types.js';

/** Case du gabarit ; `staffType` mémorise le type attendu d'un poste laissé « non attribué ». */
export interface CaseGabarit extends Slot {
  readonly staffType?: TypePersonnel | undefined;
}

export interface PositionGabarit {
  readonly parity: Parite;
  readonly day: JourOuvre;
  readonly demi: Demi;
  readonly roomId: RoomId;
}

/** Cases modifiées, clé `parité|jour|demi|salle` (comme `flatPlanning` de la sauvegarde de l'ancienne appli). */
export type CasesGabarit = Readonly<Record<string, CaseGabarit>>;

export const cleGabarit = (p: PositionGabarit): string => [p.parity, p.day, p.demi, p.roomId].join('|');

const PARITES: readonly Parite[] = ['impaire', 'paire'];
const DEMIS: readonly Demi[] = ['matin', 'apresmidi'];

/** Gabarit de référence complété des cases modifiées. */
export function gabaritEffectif(cases: CasesGabarit, base: Gabarit = PLANNING): Gabarit {
  if (!Object.keys(cases).length) return base;
  const out: Record<string, Record<string, Record<string, Record<string, CaseGabarit>>>> = {};
  PARITES.forEach((par) => {
    out[par] = {};
    (Object.keys(base[par]) as JourOuvre[]).forEach((day) => {
      out[par]![day] = {};
      DEMIS.forEach((dm) => (out[par]![day]![dm] = { ...base[par][day][dm] }));
    });
  });
  Object.entries(cases).forEach(([k, c]) => {
    const [par, day, dm, rid] = k.split('|') as [string, string, string, string];
    const cible = out[par]?.[day]?.[dm];
    if (cible) cible[rid] = c;
  });
  return out as unknown as Gabarit;
}

/** Case du gabarit à une position (vide si la salle n'y figure pas). */
export function caseGabarit(gabarit: Gabarit, p: PositionGabarit): CaseGabarit {
  const c = (gabarit[p.parity][p.day][p.demi] as Readonly<Record<string, CaseGabarit>>)[p.roomId];
  return c ?? { chir: '', staff: '' };
}

/** Poste IADE (sinon MAR) : d'après le personnel, ou le type mémorisé quand il est vide. */
export function estPosteIade(c: CaseGabarit): boolean {
  return c.staff
    ? c.staff.toUpperCase().startsWith('IADE') || IADE_GENERIC.includes(c.staff)
    : c.staffType !== 'mar';
}

/** Valeur du menu « personnel » qui ferme la salle. */
export const VALEUR_SALLE_FERMEE = '__closed__';

export type ActionGabarit =
  | { readonly type: 'chir'; readonly valeur: string }
  | { readonly type: 'personnel'; readonly valeur: string }
  | { readonly type: 'basculer' };

export interface ResultatGabarit {
  readonly cases: Record<string, CaseGabarit>;
  readonly journal: LigneJournal[];
}

/** Applique une action de l'écran « Planning types » sur une case et renvoie les cases modifiées et le journal. */
export function modifierCaseGabarit(
  cases: CasesGabarit,
  p: PositionGabarit,
  action: ActionGabarit,
  base: Gabarit = PLANNING,
): ResultatGabarit {
  const cell = caseGabarit(gabaritEffectif(cases, base), p);
  const isIade = estPosteIade(cell);
  const lieu = `Gabarit sem. ${p.parity} · ${JOUR_LABELS_FULL[p.day]} ${p.demi === 'matin' ? 'matin' : 'après-midi'} · ${
    ROOMS.find((r) => r.id === p.roomId)?.label ?? p.roomId
  }`;
  const qui = isIade ? 'IADE' : 'MAR';
  let next: CaseGabarit;
  let ligne: LigneJournal;
  if (action.type === 'chir') {
    next = { ...cell, chir: action.valeur, ...(isClosedLabel(action.valeur) ? { staff: '' } : {}) };
    ligne = {
      cat: 'chir',
      text: `${lieu} — chirurgien : ${cell.chir || 'non attribué'} → ${action.valeur || 'non attribué'}`,
    };
  } else if (action.type === 'personnel') {
    const v = action.valeur;
    ligne = {
      cat: isIade ? 'iade' : 'mar',
      text: `${lieu} — ${qui} : ${cell.staff || 'non attribué'} → ${
        v === VALEUR_SALLE_FERMEE ? 'salle fermée' : v || 'non attribué'
      }`,
    };
    if (v === VALEUR_SALLE_FERMEE) next = { ...cell, chir: CLOSED_LABEL, staff: '' };
    else next = { ...cell, staff: v, staffType: isIade ? 'iade' : 'mar' };
    if (!next.staff) next = { ...next, staffType: isIade ? 'iade' : 'mar' };
  } else {
    next = {
      ...cell,
      staffType: isIade ? 'mar' : 'iade',
      ...(cell.staff ? { staff: isIade ? MAR_GENERIC[0]! : IADE_GENERIC[0]! } : {}),
    };
    ligne = { cat: isIade ? 'iade' : 'mar', text: `${lieu} — poste basculé en ${isIade ? 'MAR' : 'IADE'}` };
  }
  return { cases: { ...cases, [cleGabarit(p)]: next }, journal: [ligne] };
}
