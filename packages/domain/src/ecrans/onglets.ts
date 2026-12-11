/**
 * Onglets de l'application et règles d'affichage selon le mode (droits) de la personne connectée.
 * Porté de js/09-ecrans.js (`updateTabVisibility`, `BLOC_ALLOWED_TABS`) et js/06-paie.js (onglet Alertes).
 * L'affichage n'est qu'un confort : l'API contrôle elle-même les droits.
 */
import { estEditeur } from '../comptes/droits.js';
import type { Mode } from '../referentiels/equipes.js';

export type GroupeOnglets = 'plannings' | 'contrat' | 'suivi' | 'equipes';

export const GROUPES_ONGLETS: Readonly<Record<GroupeOnglets, string>> = {
  plannings: 'Plannings',
  contrat: 'Contrat',
  suivi: 'Suivi',
  equipes: 'Équipes & réglages',
};

export const ONGLETS = [
  { id: 'bloc', label: 'Bloc général', groupe: 'plannings' },
  { id: 'crori', label: 'Coro', groupe: 'plannings' },
  { id: 'endo', label: 'Endoscopie', groupe: 'plannings' },
  { id: 'marextra', label: 'Vacations MAR', groupe: 'plannings' },
  { id: 'vueglobale', label: 'Planning global', groupe: 'plannings' },
  { id: 'planningmois', label: 'Planning du mois', groupe: 'plannings' },
  { id: 'reel2026', label: 'Réel 2026', groupe: 'plannings' },
  { id: 'planningtypes', label: 'Planning types', groupe: 'plannings' },
  { id: 'monplanning', label: 'Mon planning', groupe: 'plannings' },
  { id: 'dashboard', label: 'Vue d’ensemble', groupe: 'plannings' },
  { id: 'perso', label: 'Mon contrat', groupe: 'contrat' },
  { id: 'compta', label: 'Compta', groupe: 'contrat' },
  { id: 'conges', label: 'Demandes', groupe: 'suivi' },
  { id: 'echanges', label: 'Échanges', groupe: 'suivi' },
  { id: 'souhaits', label: 'Souhaits', groupe: 'suivi' },
  { id: 'conformite', label: 'Conformité', groupe: 'suivi' },
  { id: 'alertes', label: 'Alertes', groupe: 'suivi' },
  { id: 'historique', label: 'Historique', groupe: 'suivi' },
  { id: 'legende', label: 'Légende', groupe: 'suivi' },
  { id: 'equipe', label: 'Équipe IADE', groupe: 'equipes' },
  { id: 'equipemar', label: 'Équipe MAR', groupe: 'equipes' },
  { id: 'chirurgiens', label: 'Équipe chirurgicale', groupe: 'equipes' },
  { id: 'competences', label: 'Compétences IADE', groupe: 'equipes' },
  { id: 'competencesmar', label: 'Compétences MAR', groupe: 'equipes' },
  { id: 'droits', label: 'Droits d’accès', groupe: 'equipes' },
  { id: 'programmation', label: 'Programmation', groupe: 'equipes' },
] as const satisfies readonly { id: string; label: string; groupe: GroupeOnglets }[];

export type Onglet = (typeof ONGLETS)[number]['id'];

/** Onglets du cadre de bloc : tout le groupe Plannings ; Conformité, Alertes, Historique, Légende ; chirurgiens, programmation. */
export const BLOC_ALLOWED_TABS: readonly Onglet[] = [
  'bloc',
  'crori',
  'endo',
  'marextra',
  'vueglobale',
  'planningmois',
  'reel2026',
  'planningtypes',
  'monplanning',
  'dashboard',
  'conformite',
  'alertes',
  'historique',
  'legende',
  'chirurgiens',
  'programmation',
];

const estEditeurIade = (m: Mode) => m === 'editeur_iade1' || m === 'editeur_iade2';
const estRoleMar = (m: Mode) => m === 'lecteur_mar' || m === 'editeur_mar';

/** Règles des onglets réservés ; les autres onglets sont visibles de tous. */
const REGLES: Partial<Record<Onglet, (m: Mode) => boolean>> = {
  marextra: estRoleMar,
  programmation: estEditeur,
  planningtypes: estEditeur,
  reel2026: estEditeur,
  historique: (m) => estEditeurIade(m) || m === 'editeur_mar',
  compta: estEditeurIade,
  souhaits: (m) => m !== 'editeur_bloc',
  equipe: estEditeurIade,
  dashboard: estEditeurIade,
  conformite: estEditeur,
  competences: estEditeurIade,
  competencesmar: (m) => estEditeurIade(m) || m === 'editeur_mar',
  conges: (m) => m !== 'editeur_bloc' && m !== 'editeur_mar',
  droits: estEditeurIade,
  equipemar: estEditeur,
  chirurgiens: estEditeur,
  alertes: estEditeur,
};

export function ongletVisible(mode: Mode, onglet: Onglet): boolean {
  if (mode === 'editeur_bloc') return BLOC_ALLOWED_TABS.includes(onglet);
  return REGLES[onglet]?.(mode) ?? true;
}

/** Onglets visibles, dans l'ordre de la barre d'onglets. */
export function ongletsVisibles(mode: Mode): Onglet[] {
  return ONGLETS.map((o) => o.id).filter((id) => ongletVisible(mode, id));
}

/**
 * Onglet ouvert à la connexion : un éditeur arrive sur le bloc qu'il construit, un lecteur sur son propre planning
 * (l'usage principal sur téléphone). Repli sur le premier onglet visible.
 */
export function ongletInitial(mode: Mode): Onglet {
  const visibles = ongletsVisibles(mode);
  const prefere: Onglet = estEditeur(mode) ? 'bloc' : 'monplanning';
  return visibles.includes(prefere) ? prefere : (visibles[0] ?? 'bloc');
}

/**
 * Trois onglets de la barre basse sur téléphone (le reste passe par « Plus ») : les écrans les plus consultés
 * selon le mode, parmi ceux qui sont visibles.
 */
export function ongletsPrincipaux(mode: Mode): Onglet[] {
  const ordre: Onglet[] = estEditeur(mode)
    ? ['bloc', 'planningmois', 'monplanning', 'dashboard']
    : ['monplanning', 'planningmois', 'conges', 'bloc'];
  const visibles = ongletsVisibles(mode);
  return ordre.filter((o) => visibles.includes(o)).slice(0, 3);
}

/** Secteur de salles affiché par un onglet (`sectorOfTab`). */
export function secteurDeOnglet(onglet: Onglet): 'bloc' | 'crori' | 'endo' | null {
  return onglet === 'bloc' || onglet === 'crori' || onglet === 'endo' ? onglet : null;
}
