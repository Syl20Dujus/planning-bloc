/**
 * Types du planning daté (salles, répartition automatique, réel). Porté de js/03-salles.js, js/04-repartition.js
 * et js/05-reel2026.js : les globaux de l'ancienne appli (OVERRIDES, EXCHANGES, LEAVE_REQUESTS…) deviennent
 * un `EtatPlanning` passé explicitement.
 */
import type { IsoDate, Parite } from '../calendrier/dates.js';
import type { MatriceCompetences } from '../referentiels/competences.js';
import type { Iade, Membre } from '../referentiels/equipes.js';
import type { Demi, Gabarit, Jour } from '../referentiels/gabarit.js';
import type { Chirurgien } from '../referentiels/specialites.js';

export type TypePersonnel = 'iade' | 'mar';

/** Autre personne notée dans une case du planning réel (« + Nom 14H »). */
export interface AutrePersonne {
  readonly name: string;
  readonly hor: string | undefined;
  /** Notée « AM » (arrêt maladie) dans le tableur. */
  readonly abs: boolean;
}

/** Une case (salle + demi-journée) à une date, telle que l'affichent les plannings. */
export interface Cellule {
  readonly chir: string;
  readonly staff: string;
  /** Type de poste attendu (mémorisé quand le poste est laissé « non attribué »). */
  readonly staffType?: TypePersonnel | null | undefined;
  /** Repère horaire de l'IADE (« 18H », « h. sup. »). */
  readonly hor?: string | undefined;
  readonly also?: readonly AutrePersonne[] | null | undefined;
  /** Case lue dans le planning réel (tableur), en lecture seule. */
  readonly reel?: boolean | undefined;
  readonly ferie?: boolean | undefined;
  /** Personnel du gabarit / de la modification, avant répartition automatique ou correction ponctuelle. */
  readonly baseStaff?: string | undefined;
  readonly once?: boolean | undefined;
  readonly auto?: boolean | undefined;
  readonly autoLabel?: string | undefined;
  readonly autoWarn?: string | undefined;
  readonly autoShare?: { readonly matin: string | undefined; readonly rel: string } | null | undefined;
  readonly exchangedFrom?: string | undefined;
  readonly exchangeId?: number | string | undefined;
}

export type CellulesSecteur = Record<string, Cellule>;

/** Modification d'une case : récurrente (chaque semaine de même parité, dès `effectiveFrom`) ou ponctuelle (`once`). */
export interface Modification {
  readonly id: number | string;
  readonly once?: boolean | undefined;
  readonly manual?: boolean | undefined;
  readonly sector: null;
  readonly roomId: string;
  readonly weekday: Jour;
  readonly demi: Demi;
  readonly parity: Parite;
  readonly effectiveFrom: IsoDate;
  readonly chir: string;
  readonly staff: string;
  readonly staffType: TypePersonnel | null;
}

export type StatutDemande = 'validé' | 'en attente' | 'refusé';

/**
 * Échange entre deux créneaux (A cède le sien à B et inversement). Les anciens échanges sans créneau
 * (`dateFrom` absent) n'ont qu'un titre et un détail.
 */
export interface Echange {
  readonly id: number | string;
  readonly role: TypePersonnel;
  readonly status: StatutDemande;
  readonly from?: string | undefined;
  readonly to?: string | undefined;
  readonly dateFrom?: IsoDate | undefined;
  readonly codeFrom?: string | undefined;
  readonly dateTo?: IsoDate | undefined;
  readonly codeTo?: string | undefined;
  readonly motif?: string | undefined;
  readonly title?: string | undefined;
  readonly detail?: string | undefined;
  /**
   * Offre ouverte à toute l'équipe (étape 7c) : déposée sans collègue ; `to`, `dateTo` et `codeTo` sont remplis
   * par celui qui la reprend en donnant un de ses créneaux.
   */
  readonly ouvert?: boolean | undefined;
  /**
   * Accord du collègue avant la décision du cadre (étape 7c) : « attendu » tant que le collègue désigné n'a pas
   * répondu ou qu'une offre ouverte n'a pas été reprise. Absent : échange déposé par un cadre (ou avant 7c).
   */
  readonly accord?: 'attendu' | 'accepté' | 'refusé' | undefined;
}

export interface DemandeAbsence {
  readonly id?: number | string | undefined;
  readonly role: TypePersonnel;
  readonly name?: string | undefined;
  readonly type: string;
  readonly debut: IsoDate;
  readonly fin: IsoDate;
  readonly status?: StatutDemande | undefined;
  /** Heures à récupérer ou capitalisées (types « Récupération heures supplémentaires », « Capitalisation… »). */
  readonly heures?: number | undefined;
}

export interface Souhait {
  readonly id?: number | string | undefined;
  readonly role?: TypePersonnel | undefined;
  readonly name: string;
  readonly date: IsoDate;
  readonly type: string;
  readonly status: 'accepté' | 'en attente' | 'refusé';
  readonly comment?: string | undefined;
}

export interface VacanceChirurgien {
  readonly name: string;
  readonly debut: IsoDate;
  readonly fin: IsoDate;
}

export type CleVacationMar = 'astreinteOp' | 'astreinte2' | 'coroCs' | 'csCoro' | 'csApresMidi' | 'csJournee';

/** Vacations MAR d'un jour (astreintes, consultations), MAR en OFF, et personnes remplacées par échange. */
export type VacationsMar = { readonly [K in CleVacationMar]?: string } & {
  readonly off?: readonly string[];
  readonly _ex?: Readonly<Record<string, string>>;
  /** Source du tableur « Planning MAR 2027 » déjà reprise pour cette date. */
  readonly _m27?: string;
};

/**
 * Planning réel par salle (tableurs 2026 et 2027), chaînes mutualisées dans `s`.
 * Case = [chirurgien, personnel, horaire, type (0 —, 1 IADE, 2 MAR), autres personnes [[nom, horaire]…]].
 */
export type CaseReel =
  | readonly [number, number, number, number]
  | readonly [number, number, number, number, readonly (readonly [number, number])[]];
export interface PlanningReel {
  readonly s: readonly string[];
  readonly d: Readonly<Record<IsoDate, Readonly<Record<string, CaseReel | 0>>>>;
  /** Après-midi quand il diffère du matin (0 = case vide l'après-midi). */
  readonly pm: Readonly<Record<IsoDate, Readonly<Record<string, CaseReel | 0>>>>;
}

/** Une journée du tableur (fiche horaire) : lignes par salle et colonnes d'absences (OFF, CA, REC, AM, SS, RF). */
export interface JourTableur {
  readonly p?: number;
  readonly r?: readonly (readonly [number, string, number, string])[];
  readonly x?: Readonly<Record<string, readonly string[]>>;
}

/** Correction d'une case de la fiche horaire par un cadre (`PAIE.fiche`), clé `date|nom`. */
export interface CorrectionFiche {
  readonly t: string;
  readonly a?: number;
  readonly d?: number;
  readonly h?: number | null;
}

export interface EtatPlanning {
  readonly overrides: readonly Modification[];
  readonly exchanges: readonly Echange[];
  readonly leaveRequests: readonly DemandeAbsence[];
  readonly souhaits: readonly Souhait[];
  readonly chirVacances: readonly VacanceChirurgien[];
  readonly marExtra: Readonly<Record<IsoDate, VacationsMar>>;
  readonly reel: PlanningReel;
  readonly reelJours: Readonly<Record<IsoDate, JourTableur>>;
  readonly ficheCorrections: Readonly<Record<string, CorrectionFiche>>;
  /** Gabarit modifié dans « Planning types » : par défaut celui des référentiels (`PLANNING`). */
  readonly gabarit?: Gabarit;
  /** Listes modifiables par les éditeurs : par défaut celles des référentiels. */
  readonly iadeTeam?: readonly Iade[];
  readonly marTeam?: readonly Membre[];
  readonly chirurgiens?: readonly Chirurgien[];
  readonly skillsMatrix?: MatriceCompetences;
  readonly marSkillsMatrix?: MatriceCompetences;
}

export const ETAT_VIDE: EtatPlanning = {
  overrides: [],
  exchanges: [],
  leaveRequests: [],
  souhaits: [],
  chirVacances: [],
  marExtra: {},
  reel: { s: [''], d: {}, pm: {} },
  reelJours: {},
  ficheCorrections: {},
};
