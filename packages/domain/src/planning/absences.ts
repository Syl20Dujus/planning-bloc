/**
 * Absences, souhaits, vacances des chirurgiens et habilitations. Porté de js/03-salles.js
 * (et de requestFlags / marNoWork de js/07-conges.js, nécessaires aux remplaçants).
 */
import type { IsoDate } from '../calendrier/dates.js';
import {
  MAR_SKILLS_MATRIX,
  SECTOR_SKILLS,
  SKILLS_MATRIX,
  type Habilitation,
  type MatriceCompetences,
} from '../referentiels/competences.js';
import { NON_ABSENCE_TYPES } from '../referentiels/demandes.js';
import { DIGESTIF_ROOM_IDS, ORTHO_ROOM_IDS, type Salle } from '../referentiels/salles.js';
import {
  CHIRURGIENS,
  findChirBySubstring,
  specialtyOfCell,
  type Chirurgien,
} from '../referentiels/specialites.js';
import type { Cellule, CellulesSecteur, DemandeAbsence, Souhait, VacanceChirurgien } from './types.js';

/** Type du congé validé (hors demandes qui ne sont pas des absences), quelle que soit la date. */
export function getOnLeave(demandes: readonly DemandeAbsence[], name: string): string | null {
  const req = demandes.find(
    (r) => r.name === name && r.status === 'validé' && !NON_ABSENCE_TYPES.includes(r.type),
  );
  return req ? req.type : null;
}

/** Type du congé validé couvrant la date, sinon null. */
export function getOnLeaveAtDate(
  demandes: readonly DemandeAbsence[],
  name: string,
  iso: IsoDate,
): string | null {
  const req = demandes.find(
    (r) =>
      r.name === name &&
      r.status === 'validé' &&
      !NON_ABSENCE_TYPES.includes(r.type) &&
      iso >= r.debut &&
      iso <= r.fin,
  );
  return req ? req.type : null;
}

export function isChirOnVacanceAtDate(
  vacances: readonly VacanceChirurgien[],
  name: string,
  iso: IsoDate,
): boolean {
  return vacances.some((v) => v.name === name && iso >= v.debut && iso <= v.fin);
}

/**
 * Ferme les créneaux des chirurgiens en congé (sauf la salle 11), en gardant au moins une salle ouverte
 * en orthopédie (3, 4, 5) et en digestif (7, 8).
 */
export function applyChirVacances(
  rawResult: Readonly<Record<string, Cellule | undefined>>,
  roomsInSector: readonly Salle[],
  iso: IsoDate,
  vacances: readonly VacanceChirurgien[],
  chirurgiens: readonly Chirurgien[] = CHIRURGIENS,
): CellulesSecteur {
  const closed: Record<string, { open: boolean; cell: Cellule | undefined }> = {};
  roomsInSector.forEach((r) => {
    const cell = rawResult[r.id];
    if (!cell || !cell.chir) {
      closed[r.id] = { open: true, cell };
      return;
    }
    const c = findChirBySubstring(cell.chir, chirurgiens);
    if (c && isChirOnVacanceAtDate(vacances, c.name, iso) && r.id !== 's11') {
      closed[r.id] = { open: false, cell: { chir: `Fermé — Dr ${c.name} en congé`, staff: '—' } };
    } else {
      closed[r.id] = { open: true, cell };
    }
  });
  [ORTHO_ROOM_IDS, DIGESTIF_ROOM_IDS].forEach((group) => {
    const inSector = group.filter((id) => closed[id]);
    const premier = inSector[0];
    if (premier && inSector.every((id) => !closed[id]!.open)) {
      closed[premier] = { open: true, cell: rawResult[premier] };
    }
  });
  const result: CellulesSecteur = {};
  roomsInSector.forEach((r) => {
    // Comme l'ancienne appli : une salle absente du résultat brut reste `undefined`.
    result[r.id] = closed[r.id] ? closed[r.id]!.cell! : { chir: '', staff: '' };
  });
  return result;
}

const SKILL_OF_SPECIALTY: Readonly<Record<string, string>> = {
  gyneco: 'gyneco',
  ortho: 'ortho',
  ctv: 'ctv',
  digestif: 'digestif',
  orl: 'orl',
  plastie: 'esthetique',
  coeur: 'coeur',
  hybride: 'hybride',
  coro: 'coro',
  endos: 'endos',
};

/** Colonne de la matrice des compétences pour la spécialité de la case, -1 si aucune. */
export function skillIndexForCell(
  roomId: string,
  chir: string | null | undefined,
  chirurgiens: readonly Chirurgien[] = CHIRURGIENS,
): number {
  const sp = specialtyOfCell(roomId, chir, chirurgiens);
  const sid = sp ? SKILL_OF_SPECIALTY[sp] : undefined;
  return SECTOR_SKILLS.findIndex((s) => s.id === sid);
}

/** Habilitation d'une personne pour la spécialité d'une salle : 1 = oui, 0 = non, null = non renseigné / sans objet. */
export function skillFor(
  name: string,
  isIade: boolean,
  room: { roomId: string; chir: string } | null | undefined,
  matrices: { iade?: MatriceCompetences; mar?: MatriceCompetences; chirurgiens?: readonly Chirurgien[] } = {},
): Habilitation {
  if (!room) return null;
  const idx = skillIndexForCell(room.roomId, room.chir, matrices.chirurgiens);
  if (idx < 0) return null;
  const row = (isIade ? (matrices.iade ?? SKILLS_MATRIX) : (matrices.mar ?? MAR_SKILLS_MATRIX))[name];
  return row ? (row[idx] === undefined ? null : row[idx]!) : null;
}

/** Chirurgiens (avec spécialité) cités dans le texte d'une case. */
export function chirNamesInText(
  t: string | null | undefined,
  chirurgiens: readonly Chirurgien[] = CHIRURGIENS,
): string[] {
  const l = (t || '').toLowerCase();
  return chirurgiens.filter((c) => c.specialty && l.includes(c.name.toLowerCase())).map((c) => c.name);
}

export const REQ_SIGNS: Readonly<Record<string, string>> = {
  'Congé annuel': '🏖',
  'Récupération heures supplémentaires': '⏱',
  'Récupération jour férié': '🗓',
  'Récupération heures en moins (journée)': '⏳',
  'Capitalisation heures en plus': '➕',
  'Arrêt maladie': '🩺',
  'Congé événement familial': '👪',
  Formation: '🎓',
  'Jour off': '💤',
  'Demande de ne pas travailler': '⛔',
  'Souhaite ne pas travailler': '☆',
  Remplacement: '🔄',
  Échange: '⇄',
  'Souhait : repos': '★',
};

export function reqSign(type: string): string {
  return REQ_SIGNS[type] || '•';
}

export interface DrapeauDemande {
  readonly type: string;
  readonly sign: string;
  readonly status: string | undefined;
  readonly absence: boolean;
}

/** Toutes les demandes (et souhaits de repos) d'une personne couvrant une date, hors refusées. */
export function requestFlags(
  demandes: readonly DemandeAbsence[],
  souhaits: readonly Souhait[],
  name: string,
  iso: IsoDate | null | undefined,
): DrapeauDemande[] {
  if (!iso) return [];
  const out: DrapeauDemande[] = demandes
    .filter((r) => r.name === name && r.status !== 'refusé' && iso >= r.debut && iso <= r.fin)
    .map((r) => ({
      type: r.type,
      sign: reqSign(r.type),
      status: r.status,
      absence: !NON_ABSENCE_TYPES.includes(r.type),
    }));
  souhaits
    .filter((x) => x.name === name && x.date === iso && x.status !== 'refusé' && x.type === 'Repos souhaité')
    .forEach((x) =>
      out.push({
        type: 'Souhait : repos',
        sign: reqSign('Souhait : repos'),
        status: x.status === 'accepté' ? 'validé' : 'en attente',
        absence: false,
      }),
    );
  return out;
}

const NO_WORK_SIGN = { demande: '⛔', souhait: '☆' } as const;

/** MAR : demande / souhait de ne pas travailler ce jour-là (déposé ou validé, non refusé). */
export function marNoWork(
  demandes: readonly DemandeAbsence[],
  name: string,
  iso: IsoDate | null | undefined,
): { kind: 'demande' | 'souhait'; status: string | undefined; label: string } | null {
  if (!iso) return null;
  const rs = demandes.filter(
    (r) => r.role === 'mar' && r.name === name && r.status !== 'refusé' && iso >= r.debut && iso <= r.fin,
  );
  const enAttente = (s: string | undefined) => (s === 'en attente' ? ' (en attente)' : '');
  const d = rs.find((r) => r.type === 'Demande de ne pas travailler');
  if (d)
    return {
      kind: 'demande',
      status: d.status,
      label: `${NO_WORK_SIGN.demande} demande de ne pas travailler${enAttente(d.status)}`,
    };
  const w = rs.find((r) => r.type === 'Souhaite ne pas travailler');
  if (w)
    return {
      kind: 'souhait',
      status: w.status,
      label: `${NO_WORK_SIGN.souhait} souhaite ne pas travailler${enAttente(w.status)}`,
    };
  return null;
}
