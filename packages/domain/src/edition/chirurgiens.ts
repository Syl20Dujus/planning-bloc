/**
 * Onglet « Équipe chirurgicale » (`renderChirurgiens`, js/12, et le formulaire de congé de js/99) : chirurgiens par
 * spécialité, changement de spécialité, congés qui ferment leurs créneaux (`applyChirVacances`, en gardant la salle 11,
 * une salle d'orthopédie et une de digestif ouvertes). Fonctions pures : le serveur les rejoue et journalise.
 */
import { formatDateFr, type IsoDate } from '../calendrier/dates.js';
import type { LigneJournal } from '../planning/modifications.js';
import type { VacanceChirurgien } from '../planning/types.js';
import {
  CHIRURGIENS,
  SPECIALTIES,
  type Chirurgien,
  type Specialite,
  type SpecialiteId,
} from '../referentiels/specialites.js';

/** Congé d'un chirurgien enregistré (identifiant pour pouvoir l'annuler). */
export interface CongeChirurgien extends VacanceChirurgien {
  readonly id: string;
}

/** Spécialité choisie par les éditeurs, par nom de chirurgien (sinon celle de la liste initiale). */
export type SpecialitesChirurgiens = Readonly<Record<string, SpecialiteId | null>>;

/** Remplaçant : pas de congé ni de spécialité à lui. */
export const CHIRURGIEN_REMPLACANT = 'Chirurgien Remplaçant';

export class ChirurgienImpossible extends Error {}

/** Liste des chirurgiens avec les spécialités choisies. */
export function chirurgiensEffectifs(
  specialites: SpecialitesChirurgiens,
  base: readonly Chirurgien[] = CHIRURGIENS,
): readonly Chirurgien[] {
  if (!Object.keys(specialites).length) return base;
  return base.map((c) => (c.name in specialites ? { ...c, specialty: specialites[c.name]! } : c));
}

export interface GroupeChirurgiens {
  readonly specialite: Specialite;
  readonly chirurgiens: readonly Chirurgien[];
}

/** Chirurgiens rangés par spécialité, dans l'ordre des spécialités (en-tête affiché même vide, comme avant). */
export function groupesChirurgiens(chirurgiens: readonly Chirurgien[]): GroupeChirurgiens[] {
  return SPECIALTIES.map((specialite) => ({
    specialite,
    chirurgiens: chirurgiens.filter((c) => c.specialty === specialite.id),
  }));
}

/** Chirurgiens proposés pour un congé : tous sauf le remplaçant, par ordre alphabétique. */
export function chirurgiensPourConge(chirurgiens: readonly Chirurgien[] = CHIRURGIENS): string[] {
  return chirurgiens
    .map((c) => c.name)
    .filter((n) => n !== CHIRURGIEN_REMPLACANT)
    .sort((a, b) => a.localeCompare(b, 'fr'));
}

const connu = (name: string, chirurgiens: readonly Chirurgien[]) => {
  if (name === CHIRURGIEN_REMPLACANT || !chirurgiens.some((c) => c.name === name))
    throw new ChirurgienImpossible(`Chirurgien inconnu : ${name}.`);
};

/** Congés triés par date de début (les plus proches d'abord). */
export const congesTries = (conges: readonly CongeChirurgien[]) =>
  [...conges].sort((a, b) => a.debut.localeCompare(b.debut) || a.name.localeCompare(b.name, 'fr'));

export function ajouterCongeChirurgien(
  conges: readonly CongeChirurgien[],
  v: { readonly name: string; readonly debut: IsoDate; readonly fin: IsoDate },
  id: string,
  chirurgiens: readonly Chirurgien[] = CHIRURGIENS,
): { chirVacances: CongeChirurgien[]; journal: LigneJournal[] } {
  connu(v.name, chirurgiens);
  if (!v.debut || !v.fin) throw new ChirurgienImpossible('Merci de renseigner les deux dates.');
  if (v.fin < v.debut) throw new ChirurgienImpossible('La fin du congé précède son début.');
  return {
    chirVacances: [...conges, { id, name: v.name, debut: v.debut, fin: v.fin }],
    journal: [
      {
        cat: 'chir',
        text: `Congé chirurgien : Dr ${v.name} du ${formatDateFr(v.debut)} au ${formatDateFr(v.fin)} — créneaux fermés`,
      },
    ],
  };
}

export function annulerCongeChirurgien(
  conges: readonly CongeChirurgien[],
  id: string,
): { chirVacances: CongeChirurgien[]; journal: LigneJournal[] } {
  const v = conges.find((x) => x.id === id);
  if (!v) throw new ChirurgienImpossible('Congé introuvable.');
  return {
    chirVacances: conges.filter((x) => x !== v),
    journal: [{ cat: 'chir', text: `Congé chirurgien annulé : Dr ${v.name} — créneaux rouverts` }],
  };
}

/** Change la spécialité d'un chirurgien ; null si rien ne change. */
export function changerSpecialiteChirurgien(
  specialites: SpecialitesChirurgiens,
  name: string,
  specialite: SpecialiteId,
  base: readonly Chirurgien[] = CHIRURGIENS,
): { specialitesChir: SpecialitesChirurgiens; journal: LigneJournal[] } | null {
  connu(name, base);
  const avant = chirurgiensEffectifs(specialites, base).find((c) => c.name === name)!;
  if (avant.specialty === specialite) return null;
  const libelle = SPECIALTIES.find((s) => s.id === specialite)!.label;
  return {
    specialitesChir: { ...specialites, [name]: specialite },
    journal: [{ cat: 'chir', text: `Spécialité de Dr ${name} : ${libelle}` }],
  };
}
