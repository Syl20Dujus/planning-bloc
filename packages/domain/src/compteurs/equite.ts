/**
 * Tableau d'équité (étape 7c, cadres IADE) : heures faites hors roulement (programmé un jour de repos) sur une
 * période glissante, rapportées à la quotité pour comparer temps pleins et temps partiels. Les écarts à la moyenne
 * au-delà du seuil sont signalés, pour répartir les prochains remplacements.
 */
import { isoShift, type IsoDate } from '../calendrier/dates.js';
import { otPlanningEntries } from '../paie/heures.js';
import { r2 } from '../planning/algorithmes.js';
import type { Planning } from '../planning/moteur.js';
import type { Iade } from '../referentiels/equipes.js';
import { PARAMETRES_COMPTEURS, type ParametresCompteurs } from './parametres.js';

export type PlanningEquite = Pick<
  Planning,
  'etat' | 'issueDayIndex' | 'getOnLeaveAtDate' | 'iadeCode' | 'iadeWeekUnplaced'
>;

export interface LigneEquiteHeures {
  readonly name: string;
  /** Contrat / 35. */
  readonly quotite: number;
  readonly jours: number;
  readonly heures: number;
  /** Heures ramenées à un temps plein (heures / quotité). */
  readonly heuresTempsPlein: number;
  /** Écart relatif à la moyenne de l'équipe (0,25 = 25 % au-dessus) ; null si personne n'en a fait. */
  readonly ecart: number | null;
  readonly signale: boolean;
}

export interface TableauEquite {
  readonly du: IsoDate;
  readonly au: IsoDate;
  readonly moyenne: number;
  readonly seuil: number;
  /** Du plus chargé au moins chargé (en équivalent temps plein). */
  readonly lignes: readonly LigneEquiteHeures[];
}

/** Même jour, `n` mois plus tôt (fin de mois ramenée au dernier jour). */
function moisAvant(iso: IsoDate, n: number): IsoDate {
  const [a, m, j] = iso.split('-').map(Number) as [number, number, number];
  const t = a * 12 + (m - 1) - n;
  const an = Math.floor(t / 12);
  const mois = (t % 12) + 1;
  const dernier = new Date(Date.UTC(an, mois, 0)).getUTCDate();
  return `${an}-${String(mois).padStart(2, '0')}-${String(Math.min(j, dernier)).padStart(2, '0')}`;
}

export function equiteHorsRoulement(
  P: PlanningEquite,
  equipe: readonly Iade[],
  au: IsoDate,
  prm: ParametresCompteurs = PARAMETRES_COMPTEURS,
): TableauEquite {
  const du = isoShift(moisAvant(au, prm.equiteMois), 1);
  const base = equipe
    .filter((p) => p.contrat > 0)
    .map((p) => {
      const e = otPlanningEntries(P, p).filter((x) => x.date >= du && x.date <= au);
      const heures = r2(e.reduce((s, x) => s + x.heures, 0));
      const quotite = r2(p.contrat / 35);
      return { name: p.name, quotite, jours: e.length, heures, heuresTempsPlein: r2(heures / quotite) };
    });
  const moyenne = base.length ? r2(base.reduce((s, l) => s + l.heuresTempsPlein, 0) / base.length) : 0;
  const lignes = base
    .map((l) => {
      const ecart = moyenne > 0 ? r2((l.heuresTempsPlein - moyenne) / moyenne) : null;
      return { ...l, ecart, signale: ecart !== null && Math.abs(ecart) > prm.seuilEquite };
    })
    .sort((a, b) => b.heuresTempsPlein - a.heuresTempsPlein || a.name.localeCompare(b.name, 'fr'));
  return { du, au, moyenne, seuil: prm.seuilEquite, lignes };
}
