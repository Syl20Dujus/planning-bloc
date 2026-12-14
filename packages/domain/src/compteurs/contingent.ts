/**
 * Contingent annuel d'heures supplémentaires (temps plein seulement : le temps partiel a ses heures complémentaires,
 * limitées au tiers du contrat). Compte les heures en plus réelles de l'année civile, avant majoration. Au-delà du
 * contingent, chaque heure ouvre un repos obligatoire (contrepartie en repos).
 */
import { isoShift, type IsoDate } from '../calendrier/dates.js';
import { OT_DEPART_DATE, type CompteurHeures } from '../paie/heures.js';
import { r2 } from '../planning/algorithmes.js';
import { PARAMETRES_COMPTEURS, type ParametresCompteurs } from './parametres.js';

export interface ContingentHeures {
  readonly annee: number;
  readonly faites: number;
  readonly contingent: number;
  readonly depassement: number;
  /** Repos obligatoire dû pour le dépassement, en heures. */
  readonly reposObligatoire: number;
  /** Part du contingent consommée atteint le seuil d'alerte. */
  readonly alerte: boolean;
  /** Début du comptage quand l'année commence avant les soldes de départ (les heures d'avant n'y sont pas). */
  readonly depuis: IsoDate | null;
}

export function contingentHeures(
  ot: Pick<CompteurHeures, 'lines' | 'partTime'>,
  annee: number,
  prm: ParametresCompteurs = PARAMETRES_COMPTEURS,
): ContingentHeures | null {
  if (ot.partTime) return null;
  const an = String(annee);
  const faites = r2(
    ot.lines
      .filter((l) => l.e.kind === 'credit' && l.e.date.slice(0, 4) === an)
      .reduce((s, l) => s + l.e.heures, 0),
  );
  const depassement = r2(Math.max(0, faites - prm.contingentHeures));
  return {
    annee,
    faites,
    contingent: prm.contingentHeures,
    depassement,
    reposObligatoire: r2(depassement * prm.tauxReposContingent),
    alerte: faites >= prm.contingentHeures * prm.seuilAlerteContingent,
    depuis: `${an}-01-01` <= OT_DEPART_DATE ? isoShift(OT_DEPART_DATE, 1) : null,
  };
}
