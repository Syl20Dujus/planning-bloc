/**
 * Données des écrans de salles : cartes d'un secteur pour une demi-journée (`renderRooms`) et planning global
 * du jour ou de la semaine (`renderVueGlobale`). Porté de js/09-ecrans.js en lecture seule ; les menus
 * d'affectation (édition) viendront à l'étape 5b.
 */
import {
  dayKeyFromDate,
  parityFromDate,
  parseIsoDate,
  type IsoDate,
  type Parite,
} from '../calendrier/dates.js';
import { ferieName } from '../calendrier/feries.js';
import { isSchoolHoliday, type Zone } from '../calendrier/vacances-scolaires.js';
import { JOURS, type Demi, type Jour } from '../referentiels/gabarit.js';
import { knownPersonName } from '../referentiels/personnes.js';
import { ROOMS, type Salle, type Secteur } from '../referentiels/salles.js';
import { CHIRURGIENS, specialtyById, specialtyOfCell, type Specialite } from '../referentiels/specialites.js';
import { isStaffMissing } from '../planning/cellules.js';
import { SECTEURS, type Planning } from '../planning/moteur.js';
import type { Cellule, TypePersonnel } from '../planning/types.js';
import { mpWeekDates, type JourSemaine } from './mon-planning.js';

const VIDE: Cellule = { chir: '', staff: '' };

/** Case d'une salle prête à afficher. */
export interface CaseSalle {
  readonly cell: Cellule;
  readonly staffType: TypePersonnel | null;
  /** Poste à pourvoir (IADE, MAR ou type inconnu). */
  readonly manquant: boolean;
  /** Personne connue dont le nom figure dans la case (couleur individuelle). */
  readonly personne: string | null;
}

export interface CarteSalle extends CaseSalle {
  readonly room: Salle;
  /** Spécialité affichée sur la carte (secteur bloc, chirurgien programmé). */
  readonly specialite: Specialite | null;
}

export type JourSalles =
  | { readonly kind: 'ferie'; readonly ferie: string }
  | { readonly kind: 'weekend' }
  | { readonly kind: 'jour'; readonly cartes: CarteSalle[] };

function caseSalle(P: Planning, cell: Cellule | undefined): CaseSalle {
  const c = cell ?? VIDE;
  return {
    cell: c,
    staffType: P.staffTypeOfCell(c),
    manquant: isStaffMissing(c),
    personne: c.staff && c.staff !== '—' ? knownPersonName(c.staff) : null,
  };
}

function specialite(P: Planning, roomId: string, chir: string | undefined): Specialite | null {
  const id = specialtyOfCell(roomId, chir, P.etat.chirurgiens ?? CHIRURGIENS);
  return id ? (specialtyById(id) ?? null) : null;
}

export function sallesDuSecteur(secteur: Secteur): Salle[] {
  return ROOMS.filter((r) => r.sector === secteur);
}

/** Semaine (paire / impaire) et date longue (« lundi 4 janvier »). */
export function libelleSemaine(iso: IsoDate): string {
  const d = parseIsoDate(iso);
  return `Semaine ${parityFromDate(d)} · ${d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}`;
}

/** Cartes des salles d'un secteur pour une demi-journée. */
export function jourSalles(P: Planning, iso: IsoDate, demi: Demi, secteur: Secteur): JourSalles {
  const fN = ferieName(iso);
  if (fN) return { kind: 'ferie', ferie: fN };
  const key = dayKeyFromDate(parseIsoDate(iso));
  if (!key) return { kind: 'weekend' };
  const data = P.getRoomDataForDate(iso, key, demi, secteur);
  return {
    kind: 'jour',
    cartes: sallesDuSecteur(secteur).map((room) => {
      const cs = caseSalle(P, data[room.id]);
      return {
        ...cs,
        room,
        specialite: secteur === 'bloc' && cs.cell.chir ? specialite(P, room.id, cs.cell.chir) : null,
      };
    }),
  };
}

export interface LigneVueJour {
  readonly room: Salle;
  readonly specialite: Specialite | null;
  readonly matin: CaseSalle;
  readonly apresmidi: CaseSalle;
}

export type VueGlobaleJour =
  | { readonly kind: 'ferie'; readonly ferie: string; readonly vacances: string | null }
  | { readonly kind: 'weekend'; readonly vacances: string | null }
  | {
      readonly kind: 'jour';
      readonly parite: Parite;
      readonly vacances: string | null;
      readonly lignes: LigneVueJour[];
    };

/** Planning global d'un jour : toutes les salles, matin et après-midi. */
export function vueGlobaleJour(P: Planning, iso: IsoDate, zone: Zone): VueGlobaleJour {
  const vacances = isSchoolHoliday(iso, zone);
  const fN = ferieName(iso);
  if (fN) return { kind: 'ferie', ferie: fN, vacances };
  const d = parseIsoDate(iso);
  const key = dayKeyFromDate(d);
  if (!key) return { kind: 'weekend', vacances };
  const lignes = SECTEURS.flatMap((sector) => {
    const matin = P.getRoomDataForDate(iso, key, 'matin', sector);
    const aprem = P.getRoomDataForDate(iso, key, 'apresmidi', sector);
    return sallesDuSecteur(sector).map((room) => {
      const m = matin[room.id] ?? VIDE;
      const a = aprem[room.id] ?? VIDE;
      return {
        room,
        specialite: specialite(P, room.id, m.chir || a.chir),
        matin: caseSalle(P, m),
        apresmidi: caseSalle(P, a),
      };
    });
  });
  return { kind: 'jour', parite: parityFromDate(d), vacances, lignes };
}

export interface JourVueSemaine extends JourSemaine {
  readonly ferie: string | null;
  readonly vacances: string | null;
}

export type CaseVueSemaine =
  | { readonly kind: 'ferie' }
  | { readonly kind: 'weekend' }
  | ({ readonly kind: 'jour'; readonly vacances: boolean } & CaseSalle);

export interface LigneVueSemaine {
  readonly room: Salle;
  readonly specialite: Specialite | null;
  readonly cases: CaseVueSemaine[];
}

export interface VueGlobaleSemaine {
  readonly jours: JourVueSemaine[];
  /** Vacances scolaires d'au moins un jour de la semaine. */
  readonly vacances: string | null;
  readonly lignes: LigneVueSemaine[];
}

/** Planning global de la semaine de `iso` (lundi → dimanche), créneaux du matin. */
export function vueGlobaleSemaine(P: Planning, iso: IsoDate, zone: Zone): VueGlobaleSemaine {
  const jours = mpWeekDates(iso).map((w) => ({
    ...w,
    ferie: ferieName(w.iso),
    vacances: isSchoolHoliday(w.iso, zone),
  }));
  const ouvre = (w: JourSemaine) => (JOURS as readonly Jour[]).includes(w.key);
  const lignes = SECTEURS.flatMap((sector) =>
    sallesDuSecteur(sector).map((room) => {
      const refW = jours.find((x) => ouvre(x) && !x.ferie) ?? jours[0]!;
      const refCell = P.getRoomDataForDate(refW.iso, refW.key, 'matin', sector)[room.id];
      return {
        room,
        specialite: specialite(P, room.id, refCell?.chir ?? ''),
        cases: jours.map((w, i): CaseVueSemaine => {
          if (w.ferie) return { kind: 'ferie' };
          if (i >= 5) return { kind: 'weekend' };
          const cell = P.getRoomDataForDate(w.iso, w.key, 'matin', sector)[room.id];
          return { kind: 'jour', vacances: !!w.vacances, ...caseSalle(P, cell) };
        }),
      };
    }),
  );
  return { jours, vacances: jours.find((j) => j.vacances)?.vacances ?? null, lignes };
}
