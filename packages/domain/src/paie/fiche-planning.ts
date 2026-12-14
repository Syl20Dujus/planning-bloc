/**
 * Fiche horaire à partir du 3 janvier 2028 (après le planning réel) : chaque case se déduit du planning du mois.
 * Porté de la fin de `ficheAuto` (js/05-reel2026.js), qui lisait `pmIadeCell` (js/10-planning-mois.js).
 * Le moteur la reçoit par l'option `ficheApresReel` ; `creerPlanningComplet` fait le branchement.
 */
import { dayKeyFromDate, parseIsoDate, type IsoDate } from '../calendrier/dates.js';
import { ferieName } from '../calendrier/feries.js';
import { ferieStatusIade } from '../ecrans/mon-planning.js';
import { pmIadeCellPlanifie } from '../ecrans/planning-mois.js';
import { creerPlanning, type OptionsPlanning, type Planning } from '../planning/moteur.js';
import type { CaseFiche } from '../planning/reel.js';
import type { EtatPlanning } from '../planning/types.js';
import { IADE_TEAM } from '../referentiels/equipes.js';
import { HORAIRES } from '../referentiels/horaires.js';

/** Code d'absence du planning du mois → genre de case de la fiche (toute autre absence compte en congé). */
const FICHE_ABS: Readonly<Record<string, string>> = {
  CA: 'CA',
  RF: 'RECF',
  RH: 'REC',
  RM: 'REC',
  AM: 'AM',
  EF: 'EF',
  FO: 'FO',
};

/** Arrivée à 7 h 45 (en minutes) des heures en salle hors roulement. */
const ARRIVEE_HORS_ROULEMENT = 465;
/** 18 h : un 16H tenu jusqu'à 18 h. */
const DEPART_16H_PROLONGE = 1080;

export function ficheApresReel(P: Planning, name: string, iso: IsoDate): CaseFiche {
  const key = dayKeyFromDate(parseIsoDate(iso));
  const fer = ferieName(iso);
  const p = (P.etat.iadeTeam ?? IADE_TEAM).find((q) => q.name === name);
  if (!p) return { t: '' };
  const c = pmIadeCellPlanifie(P, p, { iso, key, we: !key, ferie: fer });
  if (c.k === 'we' || c.k === 'none') return { t: '' };
  if (c.k === 'repos') return { t: 'REPOS', h: 0 };
  if (c.k === 'ferie')
    return {
      t: 'FERIE',
      lab: fer ?? undefined,
      h: ferieStatusIade(p, iso).type === 'repos_ferie' ? P.codeHoursOn(p, iso, key) : 0,
    };
  if (c.k === 'abs')
    return {
      t: FICHE_ABS[c.t] ?? 'CA',
      h: p.flexRepos || !key || !p.repos.includes(key) ? P.codeHoursOn(p, iso, key) : 0,
      est: true,
    };
  if (c.k === 'hs') {
    const h = c.h ?? 0;
    return {
      t: 'W',
      a: ARRIVEE_HORS_ROULEMENT,
      d: ARRIVEE_HORS_ROULEMENT + Math.round(h * 60),
      h,
      sup: true,
    };
  }
  const info = HORAIRES.find((x) => x.code === c.k);
  const mm = info && /(\d+)h(\d+)\s*→\s*(\d+)h(\d+)/.exec(info.desc);
  if (!mm) return { t: '' };
  const a = Number(mm[1]) * 60 + Number(mm[2]);
  const prolonge = c.t.endsWith('+');
  const d = prolonge ? DEPART_16H_PROLONGE : Number(mm[3]) * 60 + Number(mm[4]);
  return { t: 'W', a, d, h: (d - a) / 60, sup: prolonge };
}

/** Planning dont la fiche horaire continue après le réel, d'après le planning du mois (comme l'ancienne appli). */
export function creerPlanningComplet(etat: EtatPlanning, options: OptionsPlanning = {}): Planning {
  const P: Planning = creerPlanning(etat, {
    ...options,
    ficheApresReel: (name, iso) => ficheApresReel(P, name, iso),
  });
  return P;
}
