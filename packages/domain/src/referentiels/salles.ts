/** Salles du bloc et secteurs. Porté de js/01-donnees.js. */

export type Secteur = 'bloc' | 'crori' | 'endo';

export interface Salle {
  readonly id: string;
  readonly label: string;
  readonly sector: Secteur;
}

/** Salles dans l'ordre d'affichage de l'appli (la salle 10 est placée entre 5 et 6, comme dans les tableurs). */
export const ROOMS = [
  { id: 's1', label: 'Salle 1', sector: 'bloc' },
  { id: 's2', label: 'Salle 2', sector: 'bloc' },
  { id: 's3', label: 'Salle 3', sector: 'bloc' },
  { id: 's4', label: 'Salle 4', sector: 'bloc' },
  { id: 's5', label: 'Salle 5', sector: 'bloc' },
  { id: 's10', label: 'Salle 10', sector: 'bloc' },
  { id: 's6', label: 'Salle 6', sector: 'bloc' },
  { id: 's7', label: 'Salle 7', sector: 'bloc' },
  { id: 's8', label: 'Salle 8', sector: 'bloc' },
  { id: 's9', label: 'Salle 9', sector: 'bloc' },
  { id: 's11', label: 'Salle 11', sector: 'bloc' },
  { id: 's12', label: 'Salle 12', sector: 'bloc' },
  { id: 'coro1', label: 'Coro 1', sector: 'crori' },
  { id: 'coro2', label: 'Coro 2', sector: 'crori' },
  { id: 'coro3', label: 'Coro 3 / Rythmo', sector: 'crori' },
  { id: 'coroeto', label: 'Coro ETO', sector: 'crori' },
  { id: 'endos1', label: 'Endos 1', sector: 'endo' },
  { id: 'endos2', label: 'Endos 2', sector: 'endo' },
] as const satisfies readonly Salle[];

export type RoomId = (typeof ROOMS)[number]['id'];

export const ORTHO_ROOM_IDS: readonly RoomId[] = ['s3', 's4', 's5'];
export const DIGESTIF_ROOM_IDS: readonly RoomId[] = ['s7', 's8'];
