/**
 * Bourse aux échanges (étape 7c) : offres ouvertes à toute l'équipe, accord du collègue désigné avant la décision du
 * cadre, retrait d'une proposition. Une offre se reprend en donnant un de ses créneaux en retour : le planning ne
 * sait appliquer que des échanges entre deux créneaux (une cession sans contrepartie changerait heures et repos).
 */
import { dayKeyFromDate, formatDateFr, parseIsoDate, type IsoDate } from '../calendrier/dates.js';
import { ferieName } from '../calendrier/feries.js';
import { exchangeTitle, slotLabel } from '../planning/echanges.js';
import type { LigneJournal } from '../planning/modifications.js';
import type { Planning } from '../planning/moteur.js';
import type { Echange, TypePersonnel } from '../planning/types.js';
import { DemandeImpossible, creneau, prochainId } from './actions.js';

export interface NouvelleOffre {
  readonly role: TypePersonnel;
  readonly from: string;
  readonly dateFrom: IsoDate;
  readonly codeFrom: string;
  readonly motif?: string | undefined;
}

type PlanningOffre = Pick<Planning, 'getOnLeaveAtDate' | 'exchangeOn' | 'iadeScheduledCode' | 'etat'>;

/** Contrôles d'une offre : la personne tient bien ce créneau ce jour-là et n'a pas déjà un échange. */
export function erreurOffre(P: PlanningOffre, x: NouvelleOffre): string | null {
  const { from, dateFrom: d, codeFrom: c } = x;
  if (!from || !d || !c) return 'Renseignez la date et le créneau proposés.';
  const abs = P.getOnLeaveAtDate(from, d);
  if (abs) return `${from} est absent(e) le ${formatDateFr(d)} (${abs}).`;
  if (P.exchangeOn(from, d, true)) return `${from} a déjà un échange le ${formatDateFr(d)}.`;
  if (x.role === 'iade') {
    if (!dayKeyFromDate(parseIsoDate(d)))
      return `Le ${formatDateFr(d)} est un week-end : pas de planning IADE.`;
    if (ferieName(d)) return `Le ${formatDateFr(d)} est férié : pas de programme au bloc.`;
    const a = P.iadeScheduledCode(from, d);
    if (!a) return `${from} ne travaille pas le ${formatDateFr(d)}.`;
    if (a !== c) return `Le ${formatDateFr(d)}, ${from} est prévu(e) en ${a}, pas en ${c}.`;
  } else if (c !== 'salle' && (P.etat.marExtra[d] as Record<string, unknown> | undefined)?.[c] !== from)
    return `${from} n'est pas affecté(e) en ${slotLabel('mar', c)} le ${formatDateFr(d)}.`;
  return null;
}

/** Propose un créneau à toute l'équipe. */
export function deposerOffre(
  P: PlanningOffre,
  echanges: readonly Echange[],
  x: NouvelleOffre,
): { exchanges: Echange[]; journal: LigneJournal[] } {
  const err = erreurOffre(P, x);
  if (err) throw new DemandeImpossible(err);
  const e: Echange = {
    id: prochainId(echanges),
    role: x.role,
    motif: (x.motif ?? '').trim(),
    status: 'en attente',
    ouvert: true,
    accord: 'attendu',
    from: x.from,
    dateFrom: x.dateFrom,
    codeFrom: x.codeFrom,
  };
  return {
    exchanges: [...echanges, e],
    journal: [
      { cat: x.role, text: `Offre d'échange ouverte : ${x.from}${creneau(x.role, x.dateFrom, x.codeFrom)}` },
    ],
  };
}

/**
 * Un collègue reprend une offre ouverte en donnant un de ses créneaux : contrôlée comme un échange nominatif, elle
 * attend ensuite la décision du cadre (les deux personnes sont d'accord).
 */
export function reprendreOffre(
  P: Pick<Planning, 'exchangeError'>,
  echanges: readonly Echange[],
  id: number | string,
  reprise: { readonly to: string; readonly dateTo: IsoDate; readonly codeTo: string },
): { exchanges: Echange[]; journal: LigneJournal[] } {
  const x = echanges.find((e) => e.id === id);
  if (!x || !x.ouvert || x.to || x.status !== 'en attente')
    throw new DemandeImpossible("Cette offre n'est plus disponible.");
  const err = P.exchangeError(
    x.role,
    x.from ?? '',
    x.dateFrom ?? '',
    x.codeFrom ?? '',
    reprise.to,
    reprise.dateTo,
    reprise.codeTo,
  );
  if (err) throw new DemandeImpossible(err);
  const maj: Echange = { ...x, ...reprise, accord: 'accepté' };
  return {
    exchanges: echanges.map((e) => (e === x ? maj : e)),
    journal: [
      {
        cat: x.role,
        text: `Offre reprise : ${x.from}${creneau(x.role, x.dateFrom, x.codeFrom)} ⇄ ${reprise.to}${creneau(x.role, reprise.dateTo, reprise.codeTo)}`,
      },
    ],
  };
}

/** Le collègue désigné accepte ou refuse ; un refus clôt l'échange. null s'il n'y a rien à répondre. */
export function repondreEchange(
  echanges: readonly Echange[],
  id: number | string,
  qui: string,
  accepte: boolean,
): { exchanges: Echange[]; journal: LigneJournal[] } | null {
  const x = echanges.find((e) => e.id === id);
  if (!x || x.status !== 'en attente' || x.accord !== 'attendu' || !x.to || x.to !== qui) return null;
  const maj: Echange = accepte ? { ...x, accord: 'accepté' } : { ...x, accord: 'refusé', status: 'refusé' };
  return {
    exchanges: echanges.map((e) => (e === x ? maj : e)),
    journal: [
      { cat: x.role, text: `Échange ${accepte ? 'accepté' : 'refusé'} par ${qui} : ${exchangeTitle(x)}` },
    ],
  };
}

/** La personne retire sa proposition ou son offre tant que le cadre n'a pas décidé. null s'il n'y a rien à retirer. */
export function retirerEchange(
  echanges: readonly Echange[],
  id: number | string,
): { exchanges: Echange[]; journal: LigneJournal[]; echange: Echange } | null {
  const x = echanges.find((e) => e.id === id);
  if (!x || x.status !== 'en attente') return null;
  return {
    echange: x,
    exchanges: echanges.filter((e) => e !== x),
    journal: [{ cat: x.role, text: `Échange retiré : ${exchangeTitle(x)}` }],
  };
}
