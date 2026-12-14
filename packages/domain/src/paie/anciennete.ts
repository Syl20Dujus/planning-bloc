/**
 * Ancienneté (CCN 1147) : années, prochain anniversaire, paliers de prime et de congés, reprise de la moitié de
 * l'ancienneté acquise ailleurs, alertes de palier. Porté de js/06-paie.js (`ancienneteAnnees`, `nextAnniversary`,
 * `congesAnciennete`, `primeAnciennete`, `upcomingAnciennetéAlerts`, `repriseMois`, `effectiveEntree`).
 * La date de référence est toujours passée en paramètre : aucune fonction ne lit l'horloge.
 */
import { parseIsoDate, toIso, type IsoDate } from '../calendrier/dates.js';
import {
  ANCIENNETE_THRESHOLDS_CONGE,
  ANCIENNETE_THRESHOLDS_PRIME,
  IADE_ENTREE_EXEMPLE,
  type Iade,
} from '../referentiels/equipes.js';

/** Personne vue par la paie : la reprise d'ancienneté (années acquises ailleurs) vient de sa fiche en base. */
export type PersonneAnciennete = Pick<Iade, 'name'> &
  Partial<Pick<Iade, 'dateEntree'>> & { readonly anciennetePrecedente?: number | string | undefined };

export function ancienneteAnnees(dateEntreeIso: IsoDate, ref: Date): number {
  const d = parseIsoDate(dateEntreeIso);
  let years = ref.getFullYear() - d.getFullYear();
  const anniversaire = new Date(ref.getFullYear(), d.getMonth(), d.getDate());
  if (ref < anniversaire) years--;
  return years;
}

export function nextAnniversary(dateEntreeIso: IsoDate, ref: Date): Date {
  const d = parseIsoDate(dateEntreeIso);
  let next = new Date(ref.getFullYear(), d.getMonth(), d.getDate());
  if (next < ref) next = new Date(ref.getFullYear() + 1, d.getMonth(), d.getDate());
  return next;
}

/** Jours de congé annuel supplémentaires. */
export function congesAnciennete(annees: number): number {
  if (annees >= 30) return 3;
  if (annees >= 20) return 2;
  if (annees >= 10) return 1;
  return 0;
}

/** Prime d'ancienneté en %. */
export function primeAnciennete(annees: number): number {
  if (annees >= 20) return 20;
  if (annees >= 18) return 18;
  if (annees >= 15) return 16;
  if (annees >= 12) return 13;
  if (annees >= 9) return 10;
  if (annees >= 6) return 7;
  if (annees >= 3) return 4;
  return 0;
}

/** Mois repris : la moitié de l'ancienneté acquise dans le cabinet précédent. */
export function repriseMois(p: PersonneAnciennete | null | undefined): number {
  const a = parseFloat(String(p?.anciennetePrecedente ?? ''));
  return a > 0 ? Math.round((a * 12) / 2) : 0;
}

/** Date d'entrée avancée de la reprise ; '' quand elle n'est pas connue. */
export function effectiveEntree(p: PersonneAnciennete): IsoDate | '' {
  const base = p.dateEntree || IADE_ENTREE_EXEMPLE[p.name];
  if (!base) return '';
  const m = repriseMois(p);
  if (!m) return base;
  const d = parseIsoDate(base);
  d.setMonth(d.getMonth() - m);
  return toIso(d);
}

/** Ancienneté à une date, 0 sans date d'entrée. */
export function ancienneteDe(p: PersonneAnciennete, ref: Date): number {
  const e = effectiveEntree(p);
  return e ? ancienneteAnnees(e, ref) : 0;
}

export interface AlerteAnciennete {
  readonly name: string;
  readonly years: number;
  readonly date: IsoDate;
  readonly daysUntil: number;
  readonly label: string;
}

/** IADE dont le prochain anniversaire, dans les `jours` qui viennent, fait franchir un palier de prime ou de congés. */
export function alertesAnciennete(
  equipe: readonly PersonneAnciennete[],
  jours: number,
  maintenant: Date,
): AlerteAnciennete[] {
  const out: AlerteAnciennete[] = [];
  for (const p of equipe) {
    const entree = effectiveEntree(p);
    if (!entree) continue;
    const actuel = ancienneteAnnees(entree, maintenant);
    const next = nextAnniversary(entree, maintenant);
    const daysUntil = Math.round((next.getTime() - maintenant.getTime()) / 86400000);
    if (daysUntil > jours) continue;
    const futur = actuel + 1;
    const prime = ANCIENNETE_THRESHOLDS_PRIME.includes(futur);
    const conge = ANCIENNETE_THRESHOLDS_CONGE.includes(futur);
    if (!prime && !conge) continue;
    const parts: string[] = [];
    if (prime) parts.push(`prime à ${primeAnciennete(futur)}%`);
    if (conge) parts.push(`+${congesAnciennete(futur) - congesAnciennete(actuel)} jour(s) de congé annuel`);
    out.push({ name: p.name, years: futur, date: toIso(next), daysUntil, label: parts.join(' et ') });
  }
  return out.sort((a, b) => a.daysUntil - b.daysUntil);
}
