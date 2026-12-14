/**
 * Échanges ponctuels entre deux créneaux. Porté de js/03-salles.js.
 * Même jour : A et B intervertissent leurs horaires. Jours différents : chacun fait le créneau de l'autre.
 */
import type { IsoDate } from '../calendrier/dates.js';
import { HORAIRES } from '../referentiels/horaires.js';
import type { Echange, StatutDemande, VacationsMar } from './types.js';

export const MAR_EX_SLOTS: readonly (readonly [string, string])[] = [
  ['astreinteOp', 'Astreinte op'],
  ['astreinte2', 'Astreinte 2'],
  ['coroCs', 'Coro / CS'],
  ['csCoro', 'CS / Coro'],
  ['csApresMidi', 'CS après-midi'],
  ['csJournee', 'CS journée'],
  ['salle', 'Journée en salle'],
];

/** « 18H (7h45–18h00) » pour un IADE, « Astreinte op » pour un MAR. */
export function slotLabel(role: string, code: string | null | undefined): string {
  if (role === 'mar') {
    const s = MAR_EX_SLOTS.find((x) => x[0] === code);
    return s ? s[1] : code || '—';
  }
  const info = HORAIRES.find((h) => h.code === code);
  return info ? `${code} (${info.desc.replace(' → ', '–')})` : code || '—';
}

/**
 * Échange décrit par ses deux créneaux (les anciens échanges libres n'en ont pas, une offre ouverte pas encore
 * reprise non plus : elle ne bloque ni ne modifie aucun planning).
 */
function aDesCreneaux(
  x: Echange,
): x is Echange & { from: string; to: string; dateFrom: IsoDate; dateTo: IsoDate } {
  return !!x.dateFrom && x.codeFrom !== undefined && !(x.ouvert && !x.to);
}

/** Remplacements à appliquer un jour donné d'après les échanges validés : {nomInitial: {to, id}}. */
export function exchangeStaffMap(
  echanges: readonly Echange[],
  iso: IsoDate,
): Record<string, { to: string; id: number | string }> {
  const map: Record<string, { to: string; id: number | string }> = {};
  echanges.forEach((x) => {
    if (x.status !== 'validé' || !aDesCreneaux(x)) return;
    // IADE : l'horaire emporte la salle ; MAR : seules les « journées en salle » changent de salle
    const roomA = x.role === 'iade' || x.codeFrom === 'salle';
    const roomB = x.role === 'iade' || x.codeTo === 'salle';
    if (x.dateFrom === x.dateTo) {
      if (iso === x.dateFrom) {
        if (roomA) map[x.from] = { to: x.to, id: x.id };
        if (roomB) map[x.to] = { to: x.from, id: x.id };
      }
    } else {
      if (iso === x.dateFrom && roomA) map[x.from] = { to: x.to, id: x.id };
      if (iso === x.dateTo && roomB) map[x.to] = { to: x.from, id: x.id };
    }
  });
  return map;
}

export function validatedExchangesOn(echanges: readonly Echange[], iso: IsoDate): Echange[] {
  return echanges.filter(
    (x) => x.status === 'validé' && aDesCreneaux(x) && (x.dateFrom === iso || x.dateTo === iso),
  );
}

export interface EchangeDuJour {
  /** swap : même jour, horaires intervertis ; cede : créneau donné ; repris : créneau du collègue. */
  readonly type: 'swap' | 'cede' | 'repris';
  readonly with: string;
  readonly code: string | undefined;
  readonly status: StatutDemande;
}

/** Échange (validé, ou aussi en attente) qui concerne la personne ce jour-là. */
export function exchangeOn(
  echanges: readonly Echange[],
  name: string,
  iso: IsoDate,
  includePending = false,
): EchangeDuJour | null {
  for (const x of echanges) {
    if (!aDesCreneaux(x) || !(x.status === 'validé' || (includePending && x.status === 'en attente')))
      continue;
    const st = x.status;
    if (x.dateFrom === x.dateTo) {
      if (iso === x.dateFrom && (x.from === name || x.to === name))
        return {
          type: 'swap',
          with: x.from === name ? x.to : x.from,
          code: x.from === name ? x.codeTo : x.codeFrom,
          status: st,
        };
    } else {
      if (x.from === name && x.dateFrom === iso)
        return { type: 'cede', with: x.to, code: x.codeFrom, status: st };
      if (x.to === name && x.dateTo === iso)
        return { type: 'cede', with: x.from, code: x.codeTo, status: st };
      if (x.to === name && x.dateFrom === iso)
        return { type: 'repris', with: x.from, code: x.codeFrom, status: st };
      if (x.from === name && x.dateTo === iso)
        return { type: 'repris', with: x.to, code: x.codeTo, status: st };
    }
  }
  return null;
}

export function exchangeTitle(x: Echange): string {
  if (x.ouvert && !x.to) return `${x.from} → offre ouverte`;
  return x.dateFrom ? `${x.from} ⇄ ${x.to}` : x.title || '';
}

const VACATION_VIDE: VacationsMar = {
  astreinteOp: '',
  astreinte2: '',
  coroCs: '',
  csCoro: '',
  csApresMidi: '',
  csJournee: '',
  off: [],
};

/**
 * MAR : à la validation, les vacations échangées sont interverties dans le planning des vacations.
 * Renvoie un nouvel objet (les jours touchés sont créés s'ils manquent, comme dans l'ancienne appli).
 */
export function applyMarExchange(
  marExtra: Readonly<Record<IsoDate, VacationsMar>>,
  x: Echange,
): Record<IsoDate, VacationsMar> {
  const out: Record<IsoDate, VacationsMar> = { ...marExtra };
  if (x.role !== 'mar' || !x.codeFrom) return out;
  const intervertit = (
    date: IsoDate | undefined,
    code: string | undefined,
    qui: string | undefined,
    par: string | undefined,
  ) => {
    if (code === 'salle' || !date || !code) return;
    const e = (out[date] = { ...(out[date] ?? VACATION_VIDE) }) as Record<string, unknown>;
    if (e[code] === qui) {
      e[code] = par;
      e._ex = { ...((e._ex as Record<string, string> | undefined) ?? {}), [code]: qui };
    }
  };
  intervertit(x.dateFrom, x.codeFrom, x.from, x.to);
  intervertit(x.dateTo, x.codeTo, x.to, x.from);
  return out;
}
