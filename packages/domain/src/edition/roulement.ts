/**
 * Ajustement du roulement (cadres IADE, écran Conformité) : bilan de l'année avec les horaires souples et journées
 * partagées, comparé aux jours fixes du tableau sans partage, et besoin de volant de remplacement par mois. Porté de
 * `roulAdjCardHtml` et `volantCardHtml` (js/04-repartition.js), sans l'affichage. Le calcul lui-même est
 * `roulSimulate` (moteur), lancé à la demande : il répartit toute l'année deux fois.
 */
import type { IsoDate } from '../calendrier/dates.js';
import { r2 } from '../planning/algorithmes.js';
import { volantShort, type roulSimulate } from '../planning/moteur.js';
import { IADE_TEAM, ROUL_ADJ_START, type Iade } from '../referentiels/equipes.js';
import { fmtHours } from '../referentiels/horaires.js';

export const MOIS_COURTS = [
  'Janv.',
  'Févr.',
  'Mars',
  'Avr.',
  'Mai',
  'Juin',
  'Juil.',
  'Août',
  'Sept.',
  'Oct.',
  'Nov.',
  'Déc.',
] as const;

/** Heures annuelles d'un temps plein, pour convertir en équivalent temps plein. */
export const HEURES_ANNUELLES_TEMPS_PLEIN = 1607;

/** Année du bilan : celle de la date choisie, au plus tôt celle du début du roulement souple. */
export function anneeRoulement(iso: IsoDate): number {
  return Math.max(Number(ROUL_ADJ_START.slice(0, 4)), Number(iso.slice(0, 4)));
}

export interface LigneComparaison {
  readonly libelle: string;
  /** Horaires souples + journées partagées. */
  readonly souple: string;
  /** Jours fixes du tableau, sans partage. */
  readonly fixe: string;
}

export interface LigneVolant {
  readonly libelle: string;
  /** Une valeur par mois puis le total ; « — » quand c'est zéro. */
  readonly valeurs: readonly string[];
  /** Ligne à faire ressortir (postes sans IADE). */
  readonly alerte: boolean;
}

export interface BilanRoulement {
  readonly annee: number;
  readonly comparaison: readonly LigneComparaison[];
  readonly volant: readonly LigneVolant[];
  /** Dates à poser par priorité, groupées par mois (« lun 04/01 »). */
  readonly dates: readonly {
    readonly priorite: 1 | 2 | 3;
    readonly mois: readonly { readonly mois: string; readonly jours: readonly string[] }[];
  }[];
  /** Repère : 5 semaines de congés payés de l'équipe, en heures et en équivalent temps plein. */
  readonly congesHeures: number;
  readonly congesEtp: number;
}

export function bilanRoulement(
  sim: ReturnType<typeof roulSimulate>,
  equipe: readonly Pick<Iade, 'contrat'>[] = IADE_TEAM,
): BilanRoulement {
  const { cur: c, base: b, vol } = sim;
  const comparaison: LigneComparaison[] = [
    { libelle: 'Postes sans IADE', souple: String(c.vide), fixe: String(b.vide) },
    {
      libelle: "16H tenus jusqu'à 18 h (2 h sup.)",
      souple: `${c.sup} · ${fmtHours(c.sup * 2)}`,
      fixe: `${b.sup} · ${fmtHours(b.sup * 2)}`,
    },
    { libelle: 'Autres horaires à adapter', souple: String(c.adapt), fixe: String(b.adapt) },
    { libelle: 'Journées partagées (relève à 11 h 45)', souple: String(c.rel), fixe: '—' },
  ];
  type Cle = 'p1' | 'h1' | 'p2' | 'p3' | 'hors';
  const ligne = (libelle: string, k: Cle, heures = false, alerte = false): LigneVolant => {
    const fmt = (v: number) => (v ? (heures ? fmtHours(v) : String(v)) : '—');
    const total = vol.months.reduce((s, m) => s + m[k], 0);
    return { libelle, valeurs: [...vol.months.map((m) => fmt(m[k])), fmt(total)], alerte };
  };
  const volant = [
    ligne('Priorité 1 — poste sans IADE', 'p1', false, true),
    ligne('Heures de la priorité 1', 'h1', true),
    ligne('Priorité 2 — aucune marge', 'p2'),
    ligne('Priorité 3 — seul un horaire court libre', 'p3'),
    ligne('Hors volant (mer. à ven.) — postes sans IADE', 'hors', false, true),
  ];
  const parMois = (liste: readonly IsoDate[]) =>
    MOIS_COURTS.map((mois, i) => ({
      mois,
      jours: liste.filter((iso) => Number(iso.slice(5, 7)) - 1 === i).map(volantShort),
    })).filter((m) => m.jours.length);
  const dates = ([1, 2, 3] as const)
    .map((priorite) => ({ priorite, mois: parMois(vol[`p${priorite}`]) }))
    .filter((d) => d.mois.length);
  const congesHeures = r2(equipe.reduce((s, p) => s + (p.contrat || 35) * 5, 0));
  return {
    annee: sim.year,
    comparaison,
    volant,
    dates,
    congesHeures,
    congesEtp: r2(congesHeures / HEURES_ANNUELLES_TEMPS_PLEIN),
  };
}
