/**
 * Carte de la répartition automatique des IADE (cadres IADE, écran Conformité). Porté de `autoIadeCardHtml` et
 * `volantWeekHtml` (js/04-repartition.js), sans l'affichage : bilan de la semaine (postes sans IADE, horaires à
 * adapter, même chirurgien deux jours de suite), volant de remplacement du lundi et du mardi, jours par spécialité sur
 * le trimestre. Les calculs eux-mêmes sont ceux du moteur (`autoIadeWeekIssues`, `volantDay`, `autoIadeStats`).
 */
import { mondayIsoOf, parseIsoDate, isoShift, type IsoDate } from '../calendrier/dates.js';
import { quarterRange } from '../mar/regles.js';
import { AUTO_IADE_START } from '../planning/algorithmes.js';
import { volantShort, type Planning } from '../planning/moteur.js';
import { IADE_TEAM } from '../referentiels/equipes.js';
import { SPECIALTIES, type Specialite } from '../referentiels/specialites.js';

export interface JourVolant {
  readonly iso: IsoDate;
  readonly priorite: 1 | 2 | 3;
  /** « lun 04/01 (poste sans IADE) ». */
  readonly texte: string;
}

export interface RepartitionTrimestre {
  readonly label: string;
  /** Spécialités où au moins un IADE a travaillé sur le trimestre, dans l'ordre du référentiel. */
  readonly colonnes: readonly Specialite[];
  readonly lignes: readonly { readonly name: string; readonly jours: Readonly<Record<string, number>> }[];
}

export type CarteRepartition =
  | { readonly kind: 'avant'; readonly debut: IsoDate }
  | {
      readonly kind: 'semaine';
      readonly lundi: IsoDate;
      readonly alertes: readonly string[];
      readonly volant: readonly JourVolant[];
      readonly trimestre: RepartitionTrimestre | null;
    };

const RAISON_VOLANT: Readonly<Record<1 | 2 | 3, string>> = {
  1: 'poste sans IADE',
  2: 'aucune marge',
  3: 'seul un horaire court est libre',
};

export function carteRepartition(
  P: Pick<Planning, 'autoIadeWeekIssues' | 'autoIadeStats' | 'volantDay'>,
  iso: IsoDate,
): CarteRepartition {
  if (iso < AUTO_IADE_START) return { kind: 'avant', debut: AUTO_IADE_START };
  const lundi = mondayIsoOf(iso);
  const volant: JourVolant[] = [];
  for (const j of [lundi, isoShift(lundi, 1)]) {
    const v = P.volantDay(j);
    if (v && v.prio) {
      const priorite = v.prio as 1 | 2 | 3;
      volant.push({ iso: j, priorite, texte: `${volantShort(j)} (${RAISON_VOLANT[priorite]})` });
    }
  }
  const q = quarterRange(parseIsoDate(iso));
  const stats = P.autoIadeStats(q.start, q.end);
  const colonnes = SPECIALTIES.filter((sp) => IADE_TEAM.some((p) => stats[p.name]?.[sp.id]));
  const trimestre = colonnes.length
    ? {
        label: q.label,
        colonnes,
        lignes: IADE_TEAM.map((p) => ({ name: p.name, jours: { ...stats[p.name] } })),
      }
    : null;
  return { kind: 'semaine', lundi, alertes: P.autoIadeWeekIssues(lundi), volant, trimestre };
}
