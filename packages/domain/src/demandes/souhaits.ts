/**
 * Souhaits encadrés : recueil d'un mois, date de clôture, nombre maximum par personne. Porté de js/07-conges.js
 * (`souhaitsOpen`, `submitSouhait`, boutons Accepter / Refuser et paramètres de `renderSouhaits`), sans l'affichage.
 */
import { dayKeyFromDate, formatDateFr, parseIsoDate, type IsoDate } from '../calendrier/dates.js';
import { moisLabel } from '../ecrans/planning-mois.js';
import type { Iade } from '../referentiels/equipes.js';
import type { LigneJournal } from '../planning/modifications.js';
import type { Souhait, TypePersonnel } from '../planning/types.js';

export interface ConfigSouhaits {
  /** Mois concerné, « AAAA-MM ». */
  readonly mois: string;
  /** Dernier jour de dépôt (inclus). */
  readonly deadline: IsoDate;
  readonly max: number;
}

export const CONFIG_SOUHAITS_DEFAUT: ConfigSouhaits = { mois: '2026-11', deadline: '2026-10-15', max: 3 };

/** Les consultations ne concernent que les MAR. */
export const SOUHAIT_TYPES_IADE: readonly string[] = [
  'Repos souhaité',
  'Éviter un horaire long (18H / 20H)',
  'Échange envisagé',
];
export const SOUHAIT_TYPES_MAR: readonly string[] = [
  'Repos souhaité',
  'Privilégier consultation matin',
  'Privilégier consultation après-midi',
  'Échange envisagé',
];

export function souhaitTypes(role: TypePersonnel): readonly string[] {
  return role === 'mar' ? SOUHAIT_TYPES_MAR : SOUHAIT_TYPES_IADE;
}

export function souhaitsOuverts(cfg: ConfigSouhaits, aujourdhui: IsoDate): boolean {
  return aujourdhui <= cfg.deadline;
}

/** Jours restants avant la clôture (négatif une fois clôturé). */
export function joursAvantCloture(cfg: ConfigSouhaits, aujourdhui: IsoDate): number {
  return Math.ceil((parseIsoDate(cfg.deadline).getTime() - parseIsoDate(aujourdhui).getTime()) / 86400000);
}

/** Bornes du sélecteur de date : premier et dernier jour du mois du recueil. */
export function bornesMoisSouhaits(cfg: ConfigSouhaits): { min: IsoDate; max: IsoDate } {
  const last = new Date(+cfg.mois.slice(0, 4), +cfg.mois.slice(5, 7), 0).getDate();
  return { min: cfg.mois + '-01', max: cfg.mois + '-' + String(last).padStart(2, '0') };
}

/** Souhaits non refusés de la personne (tous mois confondus, comme l'ancienne appli). */
export function souhaitsUtilises(souhaits: readonly Souhait[], name: string): number {
  return souhaits.filter((x) => x.name === name && x.status !== 'refusé').length;
}

export interface NouveauSouhait {
  readonly role: TypePersonnel;
  readonly name: string;
  readonly date: IsoDate;
  readonly type: string;
  readonly comment?: string | undefined;
}

/**
 * Message d'erreur d'un dépôt de souhait, ou null. L'éditeur de la profession peut déposer après la clôture.
 * `iade` : fiche de la personne pour vérifier qu'elle n'est pas déjà en repos fixe ce jour-là.
 */
export function erreurSouhait(
  souhaits: readonly Souhait[],
  cfg: ConfigSouhaits,
  s: NouveauSouhait,
  ctx: { editeur: boolean; aujourdhui: IsoDate; iade?: Pick<Iade, 'repos' | 'flexRepos'> | undefined },
): string | null {
  if (!ctx.editeur && !souhaitsOuverts(cfg, ctx.aujourdhui)) return 'Le recueil est clôturé.';
  if (!s.date) return 'Choisissez une date.';
  if (s.date.slice(0, 7) !== cfg.mois) return `Les souhaits portent sur ${moisLabel(cfg.mois)} uniquement.`;
  if (souhaits.some((x) => x.name === s.name && x.date === s.date && x.status !== 'refusé'))
    return 'Vous avez déjà un souhait ce jour-là.';
  if (souhaitsUtilises(souhaits, s.name) >= cfg.max)
    return `Maximum atteint : ${cfg.max} souhaits par personne.`;
  if (s.role === 'iade' && s.type === 'Repos souhaité') {
    const key = dayKeyFromDate(parseIsoDate(s.date));
    if (!key) return 'Ce jour est un week-end : pas de planning IADE.';
    if (ctx.iade && !ctx.iade.flexRepos && ctx.iade.repos.includes(key))
      return 'Vous êtes déjà en repos ce jour-là.';
  }
  return null;
}

export class SouhaitImpossible extends Error {}

export function deposerSouhait(
  souhaits: readonly Souhait[],
  cfg: ConfigSouhaits,
  s: NouveauSouhait,
  ctx: Parameters<typeof erreurSouhait>[3] & { id: number },
): { souhaits: Souhait[]; journal: LigneJournal[] } {
  const err = erreurSouhait(souhaits, cfg, s, ctx);
  if (err) throw new SouhaitImpossible(err);
  const nouveau: Souhait = {
    id: ctx.id,
    role: s.role,
    name: s.name,
    date: s.date,
    type: s.type,
    comment: s.comment ?? '',
    status: 'en attente',
  };
  return {
    souhaits: [...souhaits, nouveau],
    journal: [{ cat: s.role, text: `Souhait déposé : ${s.name} — ${s.type} le ${formatDateFr(s.date)}` }],
  };
}

/** Accepte ou refuse un souhait en attente ; null s'il n'existe pas ou n'est plus en attente. */
export function deciderSouhait(
  souhaits: readonly Souhait[],
  id: number | string,
  decision: 'accepté' | 'refusé',
): { souhaits: Souhait[]; journal: LigneJournal[]; souhait: Souhait } | null {
  const sh = souhaits.find((x) => x.id === id);
  if (!sh || sh.status !== 'en attente') return null;
  const maj: Souhait = { ...sh, status: decision };
  return {
    souhait: maj,
    souhaits: souhaits.map((x) => (x === sh ? maj : x)),
    journal: [
      {
        cat: sh.role ?? 'iade',
        text: `Souhait ${decision} : ${sh.name} — ${sh.type} le ${formatDateFr(sh.date)}`,
      },
    ],
  };
}

/** Paramètres du recueil : seules les valeurs renseignées (et un maximum positif) remplacent les anciennes. */
export function configurerSouhaits(
  cfg: ConfigSouhaits,
  patch: { readonly [K in keyof ConfigSouhaits]?: ConfigSouhaits[K] | undefined },
): { cfg: ConfigSouhaits; journal: LigneJournal[] } {
  const n: ConfigSouhaits = {
    mois: patch.mois || cfg.mois,
    deadline: patch.deadline || cfg.deadline,
    max: patch.max && patch.max > 0 ? patch.max : cfg.max,
  };
  return {
    cfg: n,
    journal: [
      {
        cat: 'general',
        text: `Souhaits : recueil ${moisLabel(n.mois)}, clôture le ${formatDateFr(n.deadline)}, ${n.max} max`,
      },
    ],
  };
}
