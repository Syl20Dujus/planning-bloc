/**
 * Onglets de l'application et règles d'affichage selon le mode (droits) de la personne connectée.
 * Porté de js/09-ecrans.js (`updateTabVisibility`, `BLOC_ALLOWED_TABS`) et js/06-paie.js (onglet Alertes).
 * L'affichage n'est qu'un confort : l'API contrôle elle-même les droits.
 */
import { estEditeur } from '../comptes/droits.js';
import type { Mode } from '../referentiels/equipes.js';

export type GroupeOnglets = 'moi' | 'plannings' | 'suivi' | 'equipes';

export const GROUPES_ONGLETS: Readonly<Record<GroupeOnglets, string>> = {
  moi: 'Moi',
  plannings: 'Plannings',
  suivi: 'Suivi',
  equipes: 'Équipes & réglages',
};

/**
 * Onglets dans l'ordre de la barre, groupés par usage : « Moi » (ce que chacun consulte pour soi), les plannings,
 * le suivi, les équipes. Les identifiants restent ceux de l'ancienne appli ; `libelleOnglet` donne le nom affiché.
 */
export const ONGLETS = [
  { id: 'monplanning', label: 'Mon planning', groupe: 'moi' },
  { id: 'conges', label: 'Absences', groupe: 'moi' },
  { id: 'echanges', label: 'Échanges', groupe: 'moi' },
  { id: 'souhaits', label: 'Souhaits', groupe: 'moi' },
  { id: 'perso', label: 'Mon contrat', groupe: 'moi' },
  { id: 'bloc', label: 'Bloc général', groupe: 'plannings' },
  { id: 'crori', label: 'Coro', groupe: 'plannings' },
  { id: 'endo', label: 'Endoscopie', groupe: 'plannings' },
  { id: 'marextra', label: 'Vacations MAR', groupe: 'plannings' },
  { id: 'vueglobale', label: 'Planning global', groupe: 'plannings' },
  { id: 'planningmois', label: 'Planning du mois', groupe: 'plannings' },
  { id: 'reel2026', label: 'Réalisé', groupe: 'plannings' },
  { id: 'planningtypes', label: 'Roulements', groupe: 'plannings' },
  { id: 'programmation', label: 'Programme opératoire', groupe: 'plannings' },
  { id: 'dashboard', label: 'Tableau de bord', groupe: 'plannings' },
  // « À traiter » (étape 7c) remplace l'onglet Alertes : il en garde l'identifiant (progression de l'aide).
  { id: 'alertes', label: 'À traiter', groupe: 'suivi' },
  { id: 'compta', label: 'Paie du mois', groupe: 'suivi' },
  { id: 'conformite', label: 'Conformité', groupe: 'suivi' },
  { id: 'historique', label: 'Journal des modifications', groupe: 'suivi' },
  { id: 'legende', label: 'Légende', groupe: 'suivi' },
  { id: 'equipe', label: 'Équipe IADE', groupe: 'equipes' },
  { id: 'equipemar', label: 'Équipe MAR', groupe: 'equipes' },
  { id: 'chirurgiens', label: 'Équipe chirurgicale', groupe: 'equipes' },
  { id: 'competences', label: 'Compétences IADE', groupe: 'equipes' },
  { id: 'competencesmar', label: 'Compétences MAR', groupe: 'equipes' },
  { id: 'droits', label: 'Comptes et droits', groupe: 'equipes' },
] as const satisfies readonly { id: string; label: string; groupe: GroupeOnglets }[];

export type Onglet = (typeof ONGLETS)[number]['id'];

/** Onglets du cadre de bloc : tout le groupe Plannings ; Conformité, À traiter, Historique, Légende ; chirurgiens, programmation. */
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
  // À traiter : chacun (un lecteur y voit les échanges qu'on lui propose), sauf le lecteur bloc sans profession
  alertes: (m) => m !== 'lecteur_bloc',
};

/**
 * Nom affiché d'un onglet. Pour un lecteur, les onglets « pour soi » sont à la première personne (« Mes absences »,
 * « Mes souhaits ») ; un cadre y gère toute l'équipe : ils gardent le nom collectif.
 */
export function libelleOnglet(onglet: Onglet, mode: Mode): string {
  if (!estEditeur(mode)) {
    if (onglet === 'conges') return 'Mes absences';
    if (onglet === 'souhaits') return 'Mes souhaits';
  }
  return ONGLETS.find((o) => o.id === onglet)!.label;
}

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
