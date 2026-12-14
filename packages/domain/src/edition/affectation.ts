/**
 * Affectation d'une case datée (menus des écrans de salles) et suppression d'une modification (« Programmation »).
 * Porté des gestionnaires `change` de `renderRooms` et du bouton de `renderProgrammation` (js/09-ecrans.js).
 * Le serveur rejoue ces fonctions : la case de départ (`seed`) est relue dans le planning, jamais reçue du navigateur.
 */
import {
  dayKeyFromDate,
  formatDateFr,
  parityFromDate,
  parseIsoDate,
  type IsoDate,
  type JourOuvre,
  type Parite,
} from '../calendrier/dates.js';
import { ferieName } from '../calendrier/feries.js';
import { JOUR_LABELS_FULL, type Demi } from '../referentiels/gabarit.js';
import { ROOMS } from '../referentiels/salles.js';
import { creerPlanning } from '../planning/moteur.js';
import { upsertOverride, type NouvelId, type ResultatModification } from '../planning/modifications.js';
import type { EtatPlanning, Modification } from '../planning/types.js';

export interface DemandeAffectation {
  readonly iso: IsoDate;
  readonly demi: Demi;
  readonly roomId: string;
  readonly champ: 'chir' | 'staff';
  readonly valeur: string;
}

export class AffectationImpossible extends Error {}

/** Identifiant suivant : un de plus que le plus grand identifiant numérique des modifications. */
export function prochainIdModification(overrides: readonly Modification[]): NouvelId {
  let n = overrides.reduce((m, o) => (typeof o.id === 'number' && o.id > m ? o.id : m), 0);
  return () => ++n;
}

/**
 * Modifie le chirurgien ou le personnel d'une case à une date. Refuse le week-end, les jours fériés et les cases
 * du planning réel (lecture seule). Un personnel vide sur un poste non pourvu ne change rien.
 */
export function affecterCase(
  etat: EtatPlanning,
  d: DemandeAffectation,
  nextId: NouvelId = prochainIdModification(etat.overrides),
): ResultatModification {
  const room = ROOMS.find((r) => r.id === d.roomId);
  if (!room) throw new AffectationImpossible('Salle inconnue');
  const date = parseIsoDate(d.iso);
  const weekday = dayKeyFromDate(date);
  if (!weekday) throw new AffectationImpossible('Pas de programmation le week-end');
  if (ferieName(d.iso)) throw new AffectationImpossible('Jour férié : salles fermées');
  const seed = creerPlanning(etat).getRoomDataForDate(d.iso, weekday, d.demi, room.sector)[d.roomId] ?? {
    chir: '',
    staff: '',
  };
  if (seed.reel) throw new AffectationImpossible('Case du planning réel : lecture seule');
  if (d.champ === 'staff' && !d.valeur && (!seed.staff || seed.staff === '—'))
    return { overrides: etat.overrides.slice(), journal: [] };
  return upsertOverride(
    etat,
    {
      roomId: d.roomId,
      weekday,
      demi: d.demi,
      parity: parityFromDate(date),
      effectiveFrom: d.iso,
      seed,
      patch: d.champ === 'chir' ? { chir: d.valeur } : { staff: d.valeur },
    },
    nextId,
  );
}

export interface NouvelleProgrammation {
  readonly roomId: string;
  readonly weekday: JourOuvre;
  readonly demi: Demi;
  readonly parity: Parite;
  readonly effectiveFrom: IsoDate;
  readonly chir: string;
  readonly staff: string;
}

/**
 * Formulaire « Programmation » (gestionnaire de `progSubmit`, js/99-demarrage.js) : modification récurrente chaque
 * semaine de la parité choisie, dès la date indiquée. Le chirurgien est obligatoire ; sans personnel : « — ».
 */
export function programmer(
  overrides: readonly Modification[],
  p: NouvelleProgrammation,
  nextId: NouvelId = prochainIdModification(overrides),
): ResultatModification {
  const chir = p.chir.trim();
  const staff = p.staff.trim();
  if (!chir) throw new AffectationImpossible('Merci de renseigner au minimum la date et le chirurgien.');
  const salle = ROOMS.find((r) => r.id === p.roomId)?.label ?? p.roomId;
  return {
    overrides: [
      ...overrides,
      {
        id: nextId(),
        sector: null,
        roomId: p.roomId,
        weekday: p.weekday,
        demi: p.demi,
        parity: p.parity,
        effectiveFrom: p.effectiveFrom,
        chir,
        staff: staff || '—',
        staffType: null,
      },
    ],
    journal: [
      {
        cat: 'chir',
        text: `Programmation : ${salle} · ${JOUR_LABELS_FULL[p.weekday]} ${p.demi === 'matin' ? 'matin' : 'après-midi'} (sem. ${p.parity}, dès le ${formatDateFr(p.effectiveFrom)}) — Dr ${chir}${staff ? ' / ' + staff : ''}`,
      },
    ],
  };
}

/** Retire une modification ; null si elle n'existe pas. */
export function supprimerModification(
  overrides: readonly Modification[],
  id: number | string,
): ResultatModification | null {
  const o = overrides.find((x) => String(x.id) === String(id));
  if (!o) return null;
  const salle = ROOMS.find((r) => r.id === o.roomId)?.label ?? o.roomId;
  return {
    overrides: overrides.filter((x) => x !== o),
    journal: [
      {
        cat: o.staffType === 'mar' ? 'mar' : o.staffType === 'iade' ? 'iade' : 'chir',
        text: `${salle} · modification du ${o.effectiveFrom}${o.once ? ' (ce jour uniquement)' : ''} supprimée`,
      },
    ],
  };
}

/** Modifications triées de la plus récente à la plus ancienne (écran « Programmation »). */
export function modificationsTriees(overrides: readonly Modification[]): Modification[] {
  return overrides.slice().sort((a, b) => (b.effectiveFrom < a.effectiveFrom ? -1 : 1));
}
