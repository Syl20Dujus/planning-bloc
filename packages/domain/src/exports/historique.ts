/**
 * Historique des modifications (js/13-sauvegarde.js, `logChange`, `histVisibleCats`, `renderHistorique` hors HTML) :
 * catégories visibles selon le mode, filtres proposés, regroupement par jour. Le journal lui-même est tenu par
 * l'API (table `journal`), qui n'envoie que les catégories visibles.
 */
import { estEditeurIade, estEditeurMar } from '../demandes/droits.js';
import type { Mode } from '../referentiels/equipes.js';

export type CategorieHistorique = 'iade' | 'mar' | 'chir' | 'general';

export type FiltreHistorique = 'tout' | CategorieHistorique;

export interface EntreeHistorique {
  readonly id: number;
  /** Horodatage ISO (UTC). */
  readonly ts: string;
  /** Libellé du mode de l'auteur au moment de la modification. */
  readonly role: string;
  readonly cat: string;
  readonly text: string;
}

/** Nombre d'entrées affichées au plus (`slice(0, 200)`). */
export const LIMITE_HISTORIQUE = 200;

/** Catégories qu'un mode peut lire : chirurgiens et général pour tous, IADE et MAR pour leurs éditeurs. */
export function categoriesHistorique(mode: Mode): CategorieHistorique[] {
  const cats: CategorieHistorique[] = ['chir', 'general'];
  if (estEditeurIade(mode)) cats.push('iade');
  if (estEditeurMar(mode)) cats.push('mar');
  return cats;
}

/** Puces de filtre proposées, dans l'ordre de l'ancienne appli. */
export function filtresHistorique(mode: Mode): [FiltreHistorique, string][] {
  const opts: [FiltreHistorique, string][] = [['tout', 'Tout']];
  if (estEditeurIade(mode)) opts.push(['iade', 'IADE']);
  if (estEditeurMar(mode)) opts.push(['mar', 'MAR']);
  opts.push(['chir', 'Chirurgiens']);
  return opts;
}

/** Filtre valide pour le mode ; un filtre non proposé revient à « Tout ». */
export function filtreHistorique(mode: Mode, filtre: string | undefined): FiltreHistorique {
  return filtresHistorique(mode).find((o) => o[0] === filtre)?.[0] ?? 'tout';
}

/** Entrées visibles (plus récentes d'abord), filtrées par catégorie, `LIMITE_HISTORIQUE` au plus. */
export function historiqueVisible<E extends Pick<EntreeHistorique, 'cat' | 'ts'>>(
  entrees: readonly E[],
  mode: Mode,
  filtre: string | undefined,
): E[] {
  const cats: readonly string[] = categoriesHistorique(mode);
  const f = filtreHistorique(mode, filtre);
  return entrees
    .filter((h) => cats.includes(h.cat) && (f === 'tout' || h.cat === f))
    .sort((a, b) => (a.ts < b.ts ? 1 : a.ts > b.ts ? -1 : 0))
    .slice(0, LIMITE_HISTORIQUE);
}

/** « lundi 12 décembre » (jour local de l'horodatage). */
export function jourHistorique(ts: string): string {
  return new Date(ts).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
}

/** « 14:05 » (heure locale de l'horodatage). */
export function heureHistorique(ts: string): string {
  return new Date(ts).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}

/** Regroupe des entrées déjà triées par jour, en gardant l'ordre. */
export function regrouperParJour<E extends Pick<EntreeHistorique, 'ts'>>(
  entrees: readonly E[],
): { jour: string; entrees: E[] }[] {
  const out: { jour: string; entrees: E[] }[] = [];
  for (const e of entrees) {
    const jour = jourHistorique(e.ts);
    const dernier = out[out.length - 1];
    if (dernier && dernier.jour === jour) dernier.entrees.push(e);
    else out.push({ jour, entrees: [e] });
  }
  return out;
}

/** SQLite écrit `CURRENT_TIMESTAMP` en « 2026-12-12 16:33:50 » (UTC) : rendu en ISO. */
export function horodatageIso(sqlite: string): string {
  return /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(sqlite) ? sqlite.replace(' ', 'T') + 'Z' : sqlite;
}
