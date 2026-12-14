/**
 * Écrans de suivi des éditeurs : conformité du jour (salles ouvertes sans poste), vue d'ensemble (présence des IADE,
 * demandes en attente), tableaux d'équipe et de compétences. Porté de `renderConformite`, `renderDashboard`,
 * `renderTeamTable`, `renderSkillsTable(Mar)` (js/09-ecrans.js), sans l'affichage.
 * Hors périmètre ici : carte de la répartition automatique (`repartition.ts`, 7d), ajustement du roulement
 * (`roulement.ts`, 7e), règles MAR de la semaine, tableau d'ancienneté et heures dues par mois (js/04, js/06, js/08).
 */
import { dayKeyFromDate, parseIsoDate, type IsoDate } from '../calendrier/dates.js';
import { ferieName } from '../calendrier/feries.js';
import {
  SECTOR_SKILLS,
  SKILLS_MATRIX,
  MAR_SKILLS_MATRIX,
  type Habilitation,
} from '../referentiels/competences.js';
import { IADE_TEAM, MAR_TEAM, type Iade } from '../referentiels/equipes.js';
import type { Demi, Jour } from '../referentiels/gabarit.js';
import { ROOMS } from '../referentiels/salles.js';
import { isClosedLabel } from '../referentiels/specialites.js';
import { ferieStatusIade, type StatutFerieIade } from '../ecrans/mon-planning.js';
import { DEMIS, SECTEURS, type Planning } from '../planning/moteur.js';
import type { EtatPlanning, TypePersonnel } from '../planning/types.js';

export interface PosteManquant {
  readonly type: TypePersonnel | null;
  readonly room: string;
  readonly demi: Demi;
  readonly message: string;
}

export interface PostesAAttribuer {
  readonly type: TypePersonnel;
  readonly liste: { room: string; demi: Demi; label: string }[];
}

export type ConformiteJour =
  | { readonly kind: 'weekend' }
  | {
      readonly kind: 'jour';
      readonly besoins: ReturnType<Planning['dayNeeds']>;
      readonly aAttribuer: PostesAAttribuer[];
      readonly manquants: PosteManquant[];
    };

/** Salles ouvertes (chirurgien programmé) sans personnel, et postes génériques encore à attribuer. */
export function conformiteJour(P: Planning, iso: IsoDate): ConformiteJour {
  const key = dayKeyFromDate(parseIsoDate(iso));
  if (!key) return { kind: 'weekend' };
  const manquants: PosteManquant[] = [];
  SECTEURS.forEach((sector) =>
    DEMIS.forEach((demi) => {
      const data = P.getRoomDataForDate(iso, key, demi, sector);
      const demiLabel = demi === 'matin' ? 'matin' : 'après-midi';
      ROOMS.filter((r) => r.sector === sector).forEach((r) => {
        const cell = data[r.id];
        if (!cell) return;
        const chirOk = !!cell.chir && cell.chir.trim() !== '' && !isClosedLabel(cell.chir);
        if (!chirOk || (cell.staff && cell.staff !== '—')) return;
        const t = P.staffTypeOfCell(cell);
        const who = t === 'iade' ? 'un IADE' : t === 'mar' ? 'un MAR' : 'du personnel';
        manquants.push({
          type: t,
          room: r.label,
          demi,
          message: `Manque ${who} en salle ${r.label} sur le créneau ${demiLabel}.`,
        });
      });
    }),
  );
  const besoins = P.dayNeeds(iso);
  const aAttribuer = (['iade', 'mar'] as const)
    .map((t) => ({
      type: t,
      liste: besoins.aAttribuer
        .filter((a) => a.type === t)
        .map(({ room, demi, label }) => ({ room, demi, label })),
    }))
    .filter((g) => g.liste.length);
  return { kind: 'jour', besoins, aAttribuer, manquants };
}

export type PresenceIade =
  | { readonly kind: 'ferie'; readonly name: string; readonly statut: StatutFerieIade }
  | { readonly kind: 'jour'; readonly name: string; readonly off: boolean; readonly label: string };

/** Présence des IADE à une date (vue d'ensemble) : absence, échange, repos ou horaire. */
export function presenceIade(P: Planning, iso: IsoDate): PresenceIade[] {
  const key = dayKeyFromDate(parseIsoDate(iso));
  const ferie = ferieName(iso);
  return (P.etat.iadeTeam ?? IADE_TEAM)
    .filter((p) => !P.iadeHorsPeriode(p.name, iso))
    .map((p): PresenceIade => {
      if (ferie) return { kind: 'ferie', name: p.name, statut: ferieStatusIade(p, iso) };
      const onLeave = P.getOnLeaveAtDate(p.name, iso);
      const ex = P.exchangeOn(p.name, iso);
      const off = onLeave
        ? true
        : ex && ex.type === 'cede'
          ? true
          : ex && (ex.type === 'repris' || ex.type === 'swap')
            ? false
            : key
              ? p.repos.includes(key)
              : true;
      const horaire = key ? P.iadeCode(p.name, iso, key) : '';
      const label = onLeave
        ? onLeave
        : ex && ex.type === 'cede'
          ? `⇄ cédé à ${ex.with}`
          : off
            ? 'Repos'
            : (horaire === 'variable' ? 'Selon besoin' : horaire || '—') + (ex ? ' ⇄ échange' : '');
      return { kind: 'jour', name: p.name, off, label };
    });
}

/** Compteurs de la vue d'ensemble : demandes, échanges et souhaits en attente. */
export function enAttente(etat: EtatPlanning): { label: string; value: number }[] {
  return [
    {
      label: 'Demandes en attente',
      value: etat.leaveRequests.filter((r) => r.status === 'en attente').length,
    },
    { label: 'Échanges en attente', value: etat.exchanges.filter((r) => r.status === 'en attente').length },
    { label: 'Souhaits en attente', value: etat.souhaits.filter((r) => r.status === 'en attente').length },
  ];
}

export interface LigneEquipeIade {
  readonly name: string;
  readonly pct: number;
  readonly contrat: number;
  /** Jours de repos fixes ; null : repos variable (3 jours par semaine). */
  readonly repos: readonly Jour[] | null;
}

export function lignesEquipeIade(team: readonly Iade[] = IADE_TEAM): LigneEquipeIade[] {
  return team.map((p) => ({
    name: p.name,
    pct: p.pct,
    contrat: p.contrat,
    repos: p.flexRepos ? null : p.repos,
  }));
}

export interface TableauCompetences {
  readonly colonnes: { label: string; detail: string }[];
  readonly lignes: { name: string; valeurs: (Habilitation | null)[] }[];
}

/** Habilitations par secteur : 1 habilité, 0 non habilité, null non renseigné. */
export function tableauCompetences(type: TypePersonnel, etat: EtatPlanning): TableauCompetences {
  const matrice =
    type === 'iade' ? (etat.skillsMatrix ?? SKILLS_MATRIX) : (etat.marSkillsMatrix ?? MAR_SKILLS_MATRIX);
  const noms =
    type === 'iade'
      ? (etat.iadeTeam ?? IADE_TEAM).map((p) => p.name)
      : (etat.marTeam ?? MAR_TEAM).map((m) => m.name);
  return {
    colonnes: SECTOR_SKILLS.map((s) => ({ label: s.label, detail: s.detail })),
    lignes: noms.map((name) => {
      const row = matrice[name] ?? [];
      return { name, valeurs: SECTOR_SKILLS.map((_, i) => row[i] ?? null) };
    }),
  };
}
