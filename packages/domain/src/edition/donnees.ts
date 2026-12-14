/**
 * Données du planning enregistrées côté serveur : modifications des cases datées et cases modifiées du gabarit
 * (étape 5b), demandes, échanges, souhaits et vacations MAR (étape 6a), corrections de la fiche horaire (étape 6b).
 * Le planning réel (tableurs importés) est servi à part : trop gros pour repartir à chaque écriture.
 */
import type { ConfigSouhaits } from '../demandes/souhaits.js';
import type { ProfilsMar } from '../mar/regles.js';
import { CONFIG_SOUHAITS_DEFAUT } from '../demandes/souhaits.js';
import type { IsoDate } from '../calendrier/dates.js';
import { reelFusion2027 } from '../planning/reel.js';
import type {
  CorrectionFiche,
  DemandeAbsence,
  JourTableur,
  PlanningReel,
  Echange,
  EtatPlanning,
  Modification,
  Souhait,
  VacationsMar,
} from '../planning/types.js';
import { ETAT_VIDE } from '../planning/types.js';
import { gabaritEffectif, type CasesGabarit } from './gabarit.js';
import { chirurgiensEffectifs, type CongeChirurgien, type SpecialitesChirurgiens } from './chirurgiens.js';

export interface DonneesPlanning {
  readonly overrides: readonly Modification[];
  readonly casesGabarit: CasesGabarit;
  readonly leaveRequests: readonly DemandeAbsence[];
  readonly exchanges: readonly Echange[];
  readonly souhaits: readonly Souhait[];
  readonly souhaitsCfg: ConfigSouhaits;
  readonly marExtra: Readonly<Record<IsoDate, VacationsMar>>;
  /** Corrections des cadres IADE sur la fiche horaire (`PAIE.fiche`), clé `date|nom`. */
  readonly ficheCorrections: Readonly<Record<string, CorrectionFiche>>;
  /** Statut et quotité des MAR saisis par le MAR référent (sinon ceux de la structure). */
  readonly marProfils: ProfilsMar;
  /** Congés des chirurgiens : leurs créneaux se ferment (étape 8b). */
  readonly chirVacances: readonly CongeChirurgien[];
  /** Spécialités changées par les éditeurs, par nom de chirurgien. */
  readonly specialitesChir: SpecialitesChirurgiens;
}

export const DONNEES_VIDES: DonneesPlanning = {
  overrides: [],
  casesGabarit: {},
  leaveRequests: [],
  exchanges: [],
  souhaits: [],
  souhaitsCfg: CONFIG_SOUHAITS_DEFAUT,
  marExtra: {},
  ficheCorrections: {},
  marProfils: {},
  chirVacances: [],
  specialitesChir: {},
};

/** État du planning à partir des données enregistrées (le reste vient des référentiels). */
export function etatDepuisDonnees(d: DonneesPlanning, base: EtatPlanning = ETAT_VIDE): EtatPlanning {
  const n = Object.keys(d.casesGabarit).length;
  return {
    ...base,
    overrides: d.overrides,
    leaveRequests: d.leaveRequests,
    exchanges: d.exchanges,
    souhaits: d.souhaits,
    marExtra: d.marExtra,
    ficheCorrections: d.ficheCorrections,
    chirVacances: d.chirVacances,
    ...(Object.keys(d.specialitesChir).length
      ? { chirurgiens: chirurgiensEffectifs(d.specialitesChir) }
      : {}),
    ...(n ? { gabarit: gabaritEffectif(d.casesGabarit) } : {}),
  };
}

/** Planning réel importé des tableurs (2026 et 2027 fusionnés). */
export interface DonneesReel {
  readonly reel: PlanningReel;
  readonly reelJours: Readonly<Record<IsoDate, JourTableur>>;
  /** En-têtes des colonnes du tableur 2026, par numéro de tableau (`REEL26.cols`) : écran « Réalisé » (étape 8d). */
  readonly colonnes?: Readonly<Record<string, readonly string[]>>;
  /** Créneaux non tenus par chirurgien en 2026 : [nom, jours prévus, non tenus, dont barrés] (`REEL26.leave`). */
  readonly bilanChirurgiens?: readonly (readonly [string, number, number, number])[];
}

export const REEL_VIDE: DonneesReel = { reel: ETAT_VIDE.reel, reelJours: {} };

/** Fichier `data/reel2026.json` de l'ancienne appli. */
export interface FichierReel2026 {
  readonly R26R: PlanningReel;
  readonly REEL26: {
    readonly days: Readonly<Record<IsoDate, JourTableur>>;
    readonly cols?: DonneesReel['colonnes'];
    readonly leave?: DonneesReel['bilanChirurgiens'];
  };
}

/** Fichier `data/reel2027.json` (sortie de l'import des tableurs). */
export interface FichierReel2027 {
  readonly R27: PlanningReel;
  readonly REEL27: { readonly days: Readonly<Record<IsoDate, JourTableur>> };
}

/** Fusionne les fichiers du planning réel comme l'ancienne appli à l'ouverture (`reelCharger`). */
export function reelDepuisFichiers(j6: FichierReel2026, j7?: FichierReel2027): DonneesReel {
  const r26 = { ...j6.R26R, pm: j6.R26R.pm ?? {} };
  const ecran = {
    ...(j6.REEL26.cols ? { colonnes: j6.REEL26.cols } : {}),
    ...(j6.REEL26.leave ? { bilanChirurgiens: j6.REEL26.leave } : {}),
  };
  if (!j7) return { reel: r26, reelJours: j6.REEL26.days, ...ecran };
  const f = reelFusion2027(r26, j6.REEL26.days, j7);
  return { reel: f.reel, reelJours: f.jours, ...ecran };
}

/** État complet : données enregistrées et planning réel. */
export function etatComplet(d: DonneesPlanning, r: DonneesReel = REEL_VIDE): EtatPlanning {
  return etatDepuisDonnees(d, { ...ETAT_VIDE, reel: r.reel, reelJours: r.reelJours });
}
