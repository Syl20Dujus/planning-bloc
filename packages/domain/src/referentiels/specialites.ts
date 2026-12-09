/** Spécialités chirurgicales, chirurgiens et rattachement d'une case à une spécialité. Porté de js/01-donnees.js. */
import type { RoomId } from './salles.js';

export type SpecialiteId =
  'gyneco' | 'ortho' | 'plastie' | 'orl' | 'ctv' | 'coeur' | 'hybride' | 'digestif' | 'coro' | 'endos';

export interface Specialite {
  readonly id: SpecialiteId;
  readonly label: string;
  readonly color: string;
  readonly bg: string;
}

export const SPECIALTIES: readonly Specialite[] = [
  { id: 'gyneco', label: 'Gynéco', color: '#B0245C', bg: '#FBE3EC' },
  { id: 'ortho', label: 'Orthopédie', color: '#1D5FA5', bg: '#E1EEF7' },
  { id: 'plastie', label: 'Esthétique', color: '#7A4E9E', bg: '#F1E6F5' },
  { id: 'orl', label: 'ORL', color: '#A85A1D', bg: '#F7E9DC' },
  { id: 'ctv', label: 'CTV', color: '#2F8F6F', bg: '#DFF2EA' },
  { id: 'coeur', label: 'Cœur', color: '#B3202A', bg: '#FBE1E1' },
  { id: 'hybride', label: 'Hybride', color: '#5C6E30', bg: '#EDF2DF' },
  { id: 'digestif', label: 'Digestif', color: '#A07B00', bg: '#FAF1D6' },
  { id: 'coro', label: 'Bloc Coro', color: '#6E5539', bg: '#F1E7DC' },
  { id: 'endos', label: 'Bloc Endos', color: '#2E7A6E', bg: '#DEEFEC' },
];

export function specialtyById(id: string): Specialite | undefined {
  return SPECIALTIES.find((s) => s.id === id);
}

export interface Chirurgien {
  readonly name: string;
  readonly specialty: SpecialiteId | null;
}

/**
 * Liste initiale des chirurgiens (modifiable par les éditeurs dans l'appli : les fonctions ci-dessous
 * acceptent la liste courante en paramètre). Beaufigeau et Flagiello opèrent aussi en Cœur salle 11.
 */
export const CHIRURGIENS: readonly Chirurgien[] = [
  { name: 'Bassil', specialty: 'gyneco' },
  { name: 'Tourné', specialty: 'gyneco' },
  { name: 'Baissas', specialty: 'gyneco' },
  { name: 'Martinez C', specialty: 'gyneco' },
  { name: 'Berges', specialty: 'ortho' },
  { name: 'Rizk', specialty: 'ortho' },
  { name: 'Muneton', specialty: 'ortho' },
  { name: 'Nicolau', specialty: 'ortho' },
  { name: 'Pelissier', specialty: 'ortho' },
  { name: 'Lanfrey', specialty: 'plastie' },
  { name: 'Condrea', specialty: 'plastie' },
  { name: 'Maurice', specialty: 'orl' },
  { name: 'Lassave', specialty: 'orl' },
  { name: 'Martinez Q', specialty: 'orl' },
  { name: 'Beaufigeau', specialty: 'ctv' },
  { name: 'Peret', specialty: 'ctv' },
  { name: 'Flagiello', specialty: 'ctv' },
  { name: 'Monassier', specialty: 'coeur' },
  { name: 'Cabrol', specialty: 'hybride' },
  { name: 'Benkemoun', specialty: 'hybride' },
  { name: 'Belardi', specialty: 'hybride' },
  { name: 'Targosz', specialty: 'hybride' },
  { name: 'Khouiery', specialty: 'hybride' },
  { name: 'Bardou', specialty: 'digestif' },
  { name: 'Dugue', specialty: 'digestif' },
  { name: 'Benbrahem', specialty: 'digestif' },
  { name: 'Peru', specialty: 'digestif' },
  { name: 'Bonnet', specialty: 'digestif' },
  { name: 'Diaz', specialty: 'endos' },
  { name: 'Kouaouci', specialty: 'endos' },
  { name: 'Ponsoda', specialty: 'endos' },
  { name: 'Billes', specialty: 'endos' },
  { name: 'Bougnol', specialty: 'endos' },
  { name: 'Chirurgien Remplaçant', specialty: null },
];

export const CLOSED_LABEL = 'Salle fermée';

/** « Fermée », « Salle fermée — X (absent) »… (insensible à la casse et aux espaces autour). */
export function isClosedLabel(t: string | null | undefined): boolean {
  return !!t && /^(salle )?ferm/i.test(t.trim());
}

/** Noms des chirurgiens triés à la française. */
export function chirNamesLive(chirurgiens: readonly Chirurgien[] = CHIRURGIENS): string[] {
  return chirurgiens.map((c) => c.name).sort((a, b) => a.localeCompare(b, 'fr'));
}

/**
 * Premier chirurgien (dans l'ordre de la liste) dont le nom apparaît dans le texte, sans tenir compte de la casse.
 * ⚠️ Correspondance par sous-chaîne : « Munetone » est rattaché à « Muneton », et pour « Berges / Pelissier »
 * seul le premier de la liste est retenu.
 */
export function findChirBySubstring(
  chirText: string | null | undefined,
  chirurgiens: readonly Chirurgien[] = CHIRURGIENS,
): Chirurgien | null {
  if (!chirText) return null;
  const lower = chirText.toLowerCase();
  return chirurgiens.find((c) => lower.includes(c.name.toLowerCase())) ?? null;
}

const CORO_ROOMS: readonly string[] = ['coro1', 'coro2', 'coro3', 'coroeto'];
const ENDOS_ROOMS: readonly string[] = ['endos1', 'endos2'];

/** Spécialité d'une case : imposée par la salle (11, 12, coro, endos), sinon FIV → gynéco, sinon celle du chirurgien. */
export function specialtyOfCell(
  roomId: RoomId | string,
  chirText: string | null | undefined,
  chirurgiens: readonly Chirurgien[] = CHIRURGIENS,
): SpecialiteId | null {
  if (roomId === 's11') return 'coeur';
  if (roomId === 's12') return 'hybride';
  if (CORO_ROOMS.includes(roomId)) return 'coro';
  if (ENDOS_ROOMS.includes(roomId)) return 'endos';
  if (/^FIV/i.test((chirText ?? '').trim())) return 'gyneco'; // vacations FIV (fécondation in vitro) : secteur gynéco
  return findChirBySubstring(chirText, chirurgiens)?.specialty ?? null;
}
