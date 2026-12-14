/**
 * Onglet « À traiter » (étape 7c) : ce qui attend une action de la personne connectée, avec la pastille du nombre.
 * Cadres : demandes d'absence et échanges à décider, postes sans IADE des prochains jours. Chacun : les échanges
 * qu'un collègue lui propose. Les alertes de paie (congé d'été, ancienneté) restent affichées par l'écran.
 */
import { formatDateFr, isoShift, type IsoDate } from '../calendrier/dates.js';
import { ferieName } from '../calendrier/feries.js';
import { conformiteJour } from '../edition/suivi.js';
import { exchangeTitle, slotLabel } from '../planning/echanges.js';
import type { Planning } from '../planning/moteur.js';
import type { Onglet } from '../ecrans/onglets.js';
import type { Mode } from '../referentiels/equipes.js';
import { peutDecider, professionDuMode } from './droits.js';

export type GenreATraiter = 'absence' | 'echange-accord' | 'echange-validation' | 'poste';

export interface ElementATraiter {
  readonly cle: string;
  readonly genre: GenreATraiter;
  /** Écran où l'on traite l'élément. */
  readonly onglet: Onglet;
  readonly titre: string;
  readonly detail: string;
  /** Date concernée, pour trier (la plus proche d'abord). */
  readonly date: IsoDate;
}

export const TITRES_A_TRAITER: Readonly<Record<GenreATraiter, string>> = {
  'echange-accord': 'Échanges qu’on vous propose',
  absence: 'Demandes d’absence à décider',
  'echange-validation': 'Échanges à valider',
  poste: 'Postes sans IADE',
};

/** Nombre de jours (à partir d'aujourd'hui) où l'on cherche les postes sans IADE. */
export const JOURS_POSTES_A_TRAITER = 7;

export function aTraiter(
  P: Planning,
  moi: { readonly mode: Mode; readonly nom: string },
  aujourdhui: IsoDate,
  jours = JOURS_POSTES_A_TRAITER,
): ElementATraiter[] {
  const out: ElementATraiter[] = [];
  const { leaveRequests, exchanges } = P.etat;
  const metier = professionDuMode(moi.mode);

  for (const x of exchanges) {
    if (x.status !== 'en attente') continue;
    if (x.accord === 'attendu' && x.to === moi.nom && x.role === metier)
      out.push({
        cle: `accord-${String(x.id)}`,
        genre: 'echange-accord',
        onglet: 'echanges',
        titre: `${x.from} vous propose un échange`,
        detail: `${x.from} : ${formatDateFr(x.dateFrom)}, ${slotLabel(x.role, x.codeFrom)} ⇄ vous : ${formatDateFr(x.dateTo)}, ${slotLabel(x.role, x.codeTo)}`,
        date: x.dateFrom ?? aujourdhui,
      });
    else if (x.accord !== 'attendu' && peutDecider(moi.mode, x.role))
      out.push({
        cle: `echange-${String(x.id)}`,
        genre: 'echange-validation',
        onglet: 'echanges',
        titre: exchangeTitle(x),
        detail: x.dateFrom
          ? `${formatDateFr(x.dateFrom)}, ${slotLabel(x.role, x.codeFrom)} ⇄ ${formatDateFr(x.dateTo)}, ${slotLabel(x.role, x.codeTo)}`
          : (x.detail ?? ''),
        date: x.dateFrom ?? aujourdhui,
      });
  }

  for (const r of leaveRequests)
    if (r.status === 'en attente' && peutDecider(moi.mode, r.role))
      out.push({
        cle: `absence-${String(r.id)}`,
        genre: 'absence',
        onglet: 'conges',
        titre: `${r.name} — ${r.type}`,
        detail:
          r.debut === r.fin
            ? `Le ${formatDateFr(r.debut)}`
            : `Du ${formatDateFr(r.debut)} au ${formatDateFr(r.fin)}`,
        date: r.debut,
      });

  if (peutDecider(moi.mode, 'iade'))
    for (let i = 0; i < jours; i++) {
      const iso = isoShift(aujourdhui, i);
      if (ferieName(iso)) continue;
      const c = conformiteJour(P, iso);
      if (c.kind !== 'jour') continue;
      c.manquants
        .filter((m) => m.type === 'iade')
        .forEach((m) =>
          out.push({
            cle: `poste-${iso}-${m.room}-${m.demi}`,
            genre: 'poste',
            onglet: 'conformite',
            titre: `Salle ${m.room}, ${m.demi === 'matin' ? 'matin' : 'après-midi'}`,
            detail: `Le ${formatDateFr(iso)} : chirurgien programmé, aucun IADE.`,
            date: iso,
          }),
        );
    }

  const ordre = Object.keys(TITRES_A_TRAITER);
  return out.sort(
    (a, b) =>
      ordre.indexOf(a.genre) - ordre.indexOf(b.genre) || (a.date < b.date ? -1 : a.date > b.date ? 1 : 0),
  );
}
