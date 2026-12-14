/**
 * Onglet « Légende » : codes, couleurs et symboles de l'application. Porté de la section `view-legende` de
 * index.html et de `renderReqSignLegend` / `renderHorairesLegend` (js/09). Les exemples reprennent les libellés que
 * la nouvelle appli affiche réellement (« IADE à attribuer », repères des éditeurs).
 */
import { reqSign } from '../planning/absences.js';
import type { Repere } from '../planning/moteur.js';
import { HORAIRES } from '../referentiels/horaires.js';

/** Échantillon dessiné à gauche de l'explication, avec les composants de l'écran. */
export type ExempleLegende =
  | { readonly kind: 'manquant'; readonly type: 'iade' | 'mar' | null }
  | { readonly kind: 'repere'; readonly repere: Repere }
  | { readonly kind: 'horaire'; readonly code: string }
  | { readonly kind: 'echange' }
  | { readonly kind: 'ferie' }
  | { readonly kind: 'signe'; readonly signe: string }
  | { readonly kind: 'code'; readonly code: string };

export interface EntreeLegende {
  readonly exemple?: ExempleLegende;
  readonly titre?: string;
  readonly texte?: string;
}

export interface GroupeLegende {
  /** Sous-titre (IADE, MAR, Tous) ; absent pour un groupe unique. */
  readonly titre?: string;
  readonly entrees: readonly EntreeLegende[];
}

export interface SectionLegende {
  readonly titre: string;
  readonly groupes: readonly GroupeLegende[];
  readonly note?: string;
}

const TYPES_IADE = [
  'Congé annuel',
  'Récupération heures supplémentaires',
  'Récupération jour férié',
  'Récupération heures en moins (journée)',
  'Capitalisation heures en plus',
  'Arrêt maladie',
  'Congé événement familial',
  'Formation',
];
const TYPES_MAR = [
  'Jour off',
  'Demande de ne pas travailler',
  'Souhaite ne pas travailler',
  'Remplacement',
  'Échange',
];
const signe = (t: string): EntreeLegende => ({ exemple: { kind: 'signe', signe: reqSign(t) }, titre: t });

export function legende(): SectionLegende[] {
  return [
    {
      titre: 'Secteurs',
      groupes: [
        {
          entrees: [
            { titre: 'Bloc général', texte: 'Salles 1 à 12' },
            { titre: 'Coro', texte: 'Coro 1, Coro 2, Coro 3 / Rythmo, Coro ETO' },
            { titre: 'Endoscopie', texte: 'Endos 1, Endos 2' },
          ],
        },
      ],
    },
    {
      titre: 'Rôles',
      groupes: [
        {
          entrees: [
            { titre: 'IADE', texte: 'Infirmier(ère) anesthésiste' },
            { titre: 'MAR', texte: 'Médecin anesthésiste réanimateur' },
            { titre: 'Repos', texte: 'Jour de repos hebdomadaire fixe' },
          ],
        },
      ],
    },
    {
      titre: 'Jours fériés',
      groupes: [
        {
          entrees: [
            {
              exemple: { kind: 'ferie' },
              texte:
                'Bloc fermé, seuls les médecins de garde travaillent. IADE : repos férié si le jour était travaillé ; une récupération de férié si c’était leur jour de repos habituel ou si le férié tombe un week-end (récupération systématique).',
            },
          ],
        },
      ],
    },
    {
      titre: 'Demandes dans les menus déroulants',
      groupes: [
        { titre: 'IADE', entrees: TYPES_IADE.map(signe) },
        { titre: 'MAR', entrees: TYPES_MAR.map(signe) },
        { titre: 'Tous', entrees: [signe('Souhait : repos')] },
      ],
      note: 'Absence validée (congé, off, arrêt, récupération, formation) : nom grisé, non sélectionnable. « (en attente) » : demande pas encore validée, nom sélectionnable mais proposé en dernier comme remplaçant. ⛔ : jamais proposé comme remplaçant. Remplacement, échange, capitalisation et souhaits : simple information.',
    },
    {
      titre: 'Échanges validés',
      groupes: [
        {
          entrees: [
            {
              exemple: { kind: 'echange' },
              texte:
                'Changement validé par un éditeur et appliqué automatiquement : la personne indiquée remplace celle d’origine sur ce créneau, ce jour-là uniquement.',
            },
          ],
        },
      ],
    },
    {
      titre: 'Poste non pourvu',
      groupes: [
        {
          entrees: [
            { exemple: { kind: 'manquant', type: 'iade' }, texte: 'Salle ouverte sans IADE' },
            { exemple: { kind: 'manquant', type: 'mar' }, texte: 'Salle ouverte sans MAR' },
            { exemple: { kind: 'manquant', type: null }, texte: 'Type de poste non précisé dans le gabarit' },
            {
              exemple: { kind: 'repere', repere: { kind: 'vide', text: 'IADE manquant' } },
              texte:
                'Éditeurs : salle ouverte sans personne, ou poste IADE que la répartition automatique n’a pas pu pourvoir',
            },
            {
              exemple: {
                kind: 'repere',
                repere: { kind: 'horaire', text: 'Heures supplémentaires : jour de repos au roulement' },
              },
              texte:
                'Éditeurs : l’horaire prévu au roulement ne couvre pas cette demi-journée, ou la personne est programmée un jour de repos (heures supplémentaires)',
            },
            {
              exemple: { kind: 'horaire', code: '18H' },
              texte:
                'Horaire de l’IADE ce jour-là, d’après son roulement (échanges compris) ; « h. sup. » s’il est programmé hors roulement',
            },
            {
              exemple: {
                kind: 'repere',
                repere: { kind: 'conf', text: 'Non habilité pour cette spécialité' },
              },
              texte: 'Éditeurs : non habilité, en congé, OFF, repos de 11 h, même chirurgien que la veille',
            },
          ],
        },
      ],
    },
    {
      titre: 'Codes horaires',
      groupes: [
        {
          entrees: HORAIRES.map((h) => ({
            exemple: { kind: 'code', code: h.code },
            titre: `${h.desc} · ${h.dur}`,
            texte: h.note,
          })),
        },
      ],
    },
  ];
}
