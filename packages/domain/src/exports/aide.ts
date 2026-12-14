/**
 * Tutoriel et aide (js/14-aide.js, hors DOM) : visite d'accueil adaptée au mode (5 étapes au plus), mini-guides
 * thématiques relancés depuis « ? », astuce affichée une seule fois à la première ouverture de chaque écran.
 * Les cibles d'écran de l'ancienne appli (sélecteurs CSS) ne sont pas reprises : une étape ouvre son onglet.
 */
import type { Onglet } from '../ecrans/onglets.js';
import type { Mode } from '../referentiels/equipes.js';

export interface EtapeVisite {
  /** Onglet ouvert pendant l'étape ; l'étape est sautée si l'onglet n'est pas visible. */
  readonly tab?: Onglet;
  readonly title: string;
  readonly text: string;
}

export interface Visite {
  readonly id: string;
  readonly title: string;
  /** Visite de bienvenue de ces modes. */
  readonly welcomeFor?: readonly Mode[];
  /** Mini-guide proposé à ces modes. */
  readonly roles?: readonly Mode[];
  readonly steps: readonly EtapeVisite[];
}

const IADE_EDITEURS: readonly Mode[] = ['editeur_iade1', 'editeur_iade2'];

export const VISITES: readonly Visite[] = [
  {
    id: 'welcome_lecteur_iade',
    welcomeFor: ['lecteur_iade'],
    title: 'Bienvenue',
    steps: [
      {
        title: 'Bienvenue dans le planning du bloc',
        text: "Cette visite dure moins d'une minute : 5 étapes pour trouver votre planning, vos demandes et votre contrat. Vous pouvez la passer à tout moment.",
      },
      {
        tab: 'monplanning',
        title: 'Mon planning',
        text: "Votre semaine jour par jour (horaire, salle, chirurgien, spécialité), que vous pouvez exporter vers l'agenda de votre téléphone.",
      },
      {
        tab: 'bloc',
        title: 'Le planning du bloc',
        text: 'Choisissez une date avec ◀ ▶ : chaque salle est colorée selon sa spécialité. Les onglets Coro et Endoscopie fonctionnent de la même façon ; « Planning global » montre tout le bloc sur la journée ou la semaine.',
      },
      {
        tab: 'conges',
        title: 'Demandes et échanges',
        text: 'Congés, récupérations, formation : déposez-les dans « Mes absences ». Pour échanger un créneau avec un collègue, utilisez « Échanges ». Chaque demande est validée par un cadre IADE.',
      },
      {
        title: "Besoin d'aide ?",
        text: 'Le bouton « ? » rouvre cette visite et des guides courts sur chaque sujet. « Mon contrat » affiche vos compteurs : congés, récupérations, heures.',
      },
    ],
  },
  {
    id: 'welcome_lecteur_mar',
    welcomeFor: ['lecteur_mar'],
    title: 'Bienvenue',
    steps: [
      {
        title: 'Bienvenue dans le planning du bloc',
        text: "Visite en 5 étapes, moins d'une minute, pour trouver vos vacations, vos demandes et vos compteurs. Vous pouvez la passer à tout moment.",
      },
      {
        tab: 'monplanning',
        title: 'Mon planning',
        text: 'Vos salles, astreintes et consultations de la semaine, exportables vers votre agenda.',
      },
      {
        tab: 'marextra',
        title: 'Vacations MAR',
        text: "Astreintes op et 2, Coro / CS, CS après-midi, CS journée et OFF, jour par jour. Le lendemain d'une astreinte op est rappelé : ½ repos + ½ consultation.",
      },
      {
        tab: 'conges',
        title: 'Absences',
        text: "Jour off, « demande de ne pas travailler » (⛔), « souhaite ne pas travailler » (☆), remplacement ou échange. Le MAR référent les valide ; les signes apparaissent dans les menus d'affectation.",
      },
      {
        title: "Besoin d'aide ?",
        text: 'Le bouton « ? » rouvre cette visite et des guides courts. « Mon contrat » montre vos jours off du trimestre et vos jours travaillés du mois.',
      },
    ],
  },
  {
    id: 'welcome_editeur_iade',
    welcomeFor: IADE_EDITEURS,
    title: 'Bienvenue cadre IADE',
    steps: [
      {
        title: 'Bienvenue, cadre IADE',
        text: '5 étapes pour les gestes essentiels : affecter, compléter un poste vide, valider les demandes, suivre la paie. Vous pouvez passer à tout moment.',
      },
      {
        tab: 'bloc',
        title: 'Affecter en salle',
        text: 'Chaque salle a un menu déroulant : seuls les IADE habilités pour la spécialité sont proposés ; les absents sont grisés, les demandes signalées par un symbole (🏖, ⏱, ⇄…).',
      },
      {
        tab: 'conformite',
        title: 'Postes manquants',
        text: '« ⚠ IADE manquant » signale une salle ouverte sans personne. Le bouton « 💡 Proposer un remplaçant » liste les collègues compatibles (habilité, pas en congé, repos de 11 h respecté).',
      },
      {
        tab: 'conges',
        title: 'Valider les demandes',
        text: 'Absences, Échanges et Souhaits : validez ou refusez. Un échange validé s’applique tout seul aux plannings avec la mention « ⇄ échange validé ».',
      },
      {
        tab: 'compta',
        title: 'Paie du mois et aide',
        text: 'Paie du mois : résumé mensuel par IADE, relevé individuel (PDF) à faire viser, clôture qui verrouille le mois, export pour la paie. Le bouton « ? » rouvre les guides à tout moment.',
      },
    ],
  },
  {
    id: 'welcome_editeur_mar',
    welcomeFor: ['editeur_mar'],
    title: 'Bienvenue MAR référent',
    steps: [
      {
        title: 'Bienvenue, MAR référent',
        text: '5 étapes pour organiser les vacations MAR et valider les demandes. Vous pouvez passer à tout moment.',
      },
      {
        tab: 'marextra',
        title: 'Astreintes et consultations',
        text: 'Choisissez le médecin de chaque vacation. Le samedi se reporte automatiquement sur le dimanche en inversant astreinte op et astreinte 2.',
      },
      {
        tab: 'marextra',
        title: 'Règles vérifiées',
        text: "Un médecin Cœur par binôme d'astreinte, binôme complet le week-end, lendemain d'astreinte op, 1 à 3 CS journée par semaine. Le tableau « Équité » répartit les astreintes.",
      },
      {
        tab: 'conges',
        title: 'Demandes des MAR',
        text: 'Validez jours off, demandes et souhaits de ne pas travailler. Les jours off validés alimentent le compteur trimestriel (15 jours pour un temps plein).',
      },
      {
        title: "Besoin d'aide ?",
        text: 'Le bouton « ? » rouvre cette visite et les guides. La zone scolaire du Planning global se règle ici aussi.',
      },
    ],
  },
  {
    id: 'welcome_editeur_bloc',
    welcomeFor: ['editeur_bloc'],
    title: 'Bienvenue cadre de bloc',
    steps: [
      {
        title: 'Bienvenue, cadre de bloc',
        text: '4 étapes pour la programmation des salles et des chirurgiens. Vous pouvez passer à tout moment.',
      },
      {
        tab: 'vueglobale',
        title: 'Planning global',
        text: "Tout le bloc sur une journée ou une semaine. Vous pouvez y changer le chirurgien d'une salle ; les fériés et vacances scolaires sont signalés.",
      },
      {
        tab: 'chirurgiens',
        title: 'Équipe chirurgicale',
        text: "Spécialités et congés des chirurgiens : un congé ferme automatiquement leurs créneaux, en gardant la salle 11, une salle d'orthopédie et une de digestif ouvertes.",
      },
      {
        tab: 'programmation',
        title: 'Programme opératoire',
        text: 'Ouvrez ou modifiez une salle à partir d’une date, en semaine paire ou impaire. Le bouton « ? » rouvre les guides à tout moment.',
      },
    ],
  },
  // Mini-guides thématiques (à relancer depuis « ? »)
  {
    id: 'g_echange',
    title: 'Proposer un échange de créneau',
    roles: ['lecteur_iade', 'lecteur_mar', ...IADE_EDITEURS, 'editeur_mar'],
    steps: [
      {
        tab: 'echanges',
        title: 'Un créneau contre un autre',
        text: 'Indiquez votre créneau (date + horaire), le collègue et son créneau, le même jour ou un autre jour.',
      },
      {
        tab: 'echanges',
        title: 'Vérification immédiate',
        text: 'L’application vérifie que chacun a bien le créneau indiqué et qu’il est libre pour prendre l’autre. Le résumé « Après l’échange » dit qui fait quoi.',
      },
      {
        tab: 'echanges',
        title: 'Validation',
        text: 'Un cadre valide l’échange : il s’applique alors tout seul aux plannings, avec la mention « ⇄ échange validé ».',
      },
    ],
  },
  {
    id: 'g_demande',
    title: 'Déposer une demande',
    roles: ['lecteur_iade', 'lecteur_mar', ...IADE_EDITEURS],
    steps: [
      {
        tab: 'conges',
        title: 'Choisir le type',
        text: "Le menu s'adapte à votre profession. Pour un congé annuel, l'application calcule les jours décomptés et vérifie le congé d'été.",
      },
      {
        tab: 'conges',
        title: 'Calendrier',
        text: 'Le calendrier du mois montre les absences et les fériés (＋RF = droit à récupération de férié).',
      },
      {
        tab: 'conges',
        title: 'Suivi',
        text: "Votre demande apparaît « en attente » jusqu'à la décision du cadre ; un symbole la signale déjà dans les menus d'affectation.",
      },
    ],
  },
  {
    id: 'g_souhait',
    title: 'Exprimer un souhait',
    roles: ['lecteur_iade', 'lecteur_mar', ...IADE_EDITEURS, 'editeur_mar'],
    steps: [
      {
        tab: 'souhaits',
        title: 'Période de recueil',
        text: 'Les souhaits portent sur un mois donné et se déposent avant la date de clôture, dans la limite indiquée.',
      },
      {
        tab: 'souhaits',
        title: 'Déposer',
        text: 'Choisissez la date et le type de souhait. Un souhait accepté apparaît dans « Mon planning » (★).',
      },
    ],
  },
  {
    id: 'g_affecter',
    title: 'Affecter et remplacer',
    roles: [...IADE_EDITEURS, 'editeur_mar'],
    steps: [
      {
        tab: 'bloc',
        title: 'Menus par compétence',
        text: 'Les numéros IADE 1… / MAR 1… indiquent les postes ; choisissez ensuite une personne. Les non-habilités ne sont pas proposés.',
      },
      {
        tab: 'vueglobale',
        title: 'Vue jour ou semaine',
        text: 'Le Planning global permet les mêmes affectations sur toute la journée ou la semaine. Une modification vaut pour chaque semaine de même parité à partir de la date.',
      },
      {
        tab: 'planningtypes',
        title: 'Gabarit',
        text: '« Roulements » modifie le modèle des semaines paires et impaires : salle fermée, non attribué, chirurgien par défaut.',
      },
    ],
  },
  {
    id: 'g_chir',
    title: 'Chirurgiens et ouverture de salles',
    roles: ['editeur_bloc', ...IADE_EDITEURS],
    steps: [
      {
        tab: 'chirurgiens',
        title: 'Spécialités',
        text: 'Chaque chirurgien a une spécialité et une couleur, reprises dans tous les plannings.',
      },
      {
        tab: 'chirurgiens',
        title: "Congé d'un chirurgien",
        text: "Saisissez ses dates : ses créneaux se ferment automatiquement, en gardant la salle 11, une salle d'orthopédie et une de digestif ouvertes.",
      },
      {
        tab: 'programmation',
        title: 'Ouvrir ou modifier une salle',
        text: 'Choisissez la salle, le jour, le créneau, la semaine paire ou impaire et la date de début : le changement se répète ensuite automatiquement.',
      },
    ],
  },
  {
    id: 'g_compta',
    title: 'Suivi mensuel et heures',
    roles: IADE_EDITEURS,
    steps: [
      {
        tab: 'compta',
        title: 'Un mois à la fois',
        text: 'Choisissez le mois : heures à faire (mensualisées), travaillées, à payer, absences et arrêts pour chaque IADE.',
      },
      {
        tab: 'perso',
        title: 'Heures payées',
        text: 'Dans « Mon contrat » d’un IADE, enregistrez les heures payées par la comptabilité : elles sont déduites avec leur majoration.',
      },
    ],
  },
  {
    id: 'g_vacations',
    title: 'Astreintes et consultations MAR',
    roles: ['lecteur_mar', 'editeur_mar'],
    steps: [
      {
        tab: 'marextra',
        title: 'Jour par jour',
        text: 'Naviguez avec ◀ ▶. Les vacations du jour et les OFF s’affichent ; les règles non respectées sont signalées en haut.',
      },
      {
        tab: 'vueglobale',
        title: 'Vue semaine',
        text: 'Le Planning global en vue semaine montre les astreintes du lundi au dimanche, fériés compris.',
      },
    ],
  },
];

/** Astuce affichée une seule fois à la première ouverture de chaque écran (`TAB_TIPS`). */
export const ASTUCES: Readonly<Partial<Record<Onglet, string>>> = {
  reel2026:
    'Planning réellement tenu en 2026, repris du tableur. Changez de semaine avec ◀ ▶ ; le bilan des chirurgiens est en bas.',
  bloc: 'Changez de date avec ◀ ▶ et de demi-journée avec Matin / Après-midi. La couleur indique la spécialité.',
  crori: 'Salles de coronarographie, rythmologie et ETO.',
  endo: "Salles d'endoscopie.",
  marextra: "Les règles d'astreinte non respectées apparaissent en haut de l'écran.",
  vueglobale: 'Basculez entre vue jour et vue semaine ; les vacances scolaires et fériés sont signalés.',
  planningmois:
    "Une ligne par personne, une colonne par jour. Touchez un jour pour l'ouvrir ; les boutons du bas exportent le mois en PDF ou en tableur.",
  planningtypes: 'Ce gabarit sert de base à toutes les semaines paires ou impaires.',
  monplanning: 'Votre semaine jour par jour ; les boutons du bas exportent vers votre agenda.',
  dashboard: 'Présents du jour, indicateurs et prochains jours fériés avec les récupérations.',
  perso: 'Vos compteurs se calculent automatiquement à partir des demandes validées.',
  compta:
    'Un mois à la fois. « Fiche horaire » : arrivée, départ et total jour par jour, comme le tableau de suivi ; touchez une case pour la corriger. « Résumé de paie » : relevés à faire viser, clôture (🔒), export.',
  conges: 'Chaque demande validée met à jour les plannings et les compteurs.',
  echanges: "Un échange porte sur deux créneaux précis et s'applique tout seul une fois validé.",
  souhaits: 'Les souhaits aident les cadres mais ne sont pas garantis.',
  conformite: 'Postes vides et règles MAR de la semaine, à corriger en priorité.',
  alertes: 'La pastille rouge compte ce qui vous attend ; « Ouvrir » mène à l’écran où le traiter.',
  historique: 'Qui a modifié quoi, et quand.',
  legende: "Tous les codes couleurs et symboles de l'application.",
  equipe: 'Coordonnées, accès, date d’entrée et reprise d’ancienneté des IADE.',
  equipemar: 'Coordonnées et accès des MAR.',
  chirurgiens: 'Un congé de chirurgien ferme ses créneaux automatiquement.',
  competences: 'Habilitations IADE par secteur, utilisées par les menus et les propositions de remplaçants.',
  competencesmar: 'Habilitations MAR par secteur.',
  droits: 'Comptes de connexion des trois équipes : droits, coordonnées, mots de passe provisoires.',
  programmation:
    'Une modification vaut pour chaque semaine de même parité à partir de la date choisie. En 2026 et 2027, les salles suivent les tableurs (lecture seule) ; à partir du 03/01/2028, les IADE sont répartis automatiquement.',
};

/** Visite de bienvenue du mode, s'il en a une (`welcomeTourId`). */
export function visiteAccueil(mode: Mode): string | null {
  return VISITES.find((t) => t.welcomeFor?.includes(mode))?.id ?? null;
}

/** Visites proposées au mode : sa visite de bienvenue et ses mini-guides (`toursForRole`). */
export function visitesDuMode(mode: Mode): Visite[] {
  return VISITES.filter((t) => (t.welcomeFor ? t.welcomeFor.includes(mode) : (t.roles ?? []).includes(mode)));
}

/** Étapes d'une visite dont l'onglet est visible (`startTour`). */
export function etapesVisibles(v: Visite, visibles: readonly Onglet[]): EtapeVisite[] {
  return v.steps.filter((s) => !s.tab || visibles.includes(s.tab));
}

/** Visites terminées et astuces déjà lues d'une personne (`tutoMe`). */
export interface ProgressionAide {
  readonly done: readonly string[];
  readonly tips: readonly string[];
}

export const PROGRESSION_VIDE: ProgressionAide = { done: [], tips: [] };

/** Relit une progression enregistrée ; toute valeur illisible repart de zéro. */
export function lireProgression(v: unknown): ProgressionAide {
  if (!v || typeof v !== 'object') return PROGRESSION_VIDE;
  const o = v as { done?: unknown; tips?: unknown };
  const liste = (x: unknown) => (Array.isArray(x) ? x.filter((s): s is string => typeof s === 'string') : []);
  return { done: liste(o.done), tips: liste(o.tips) };
}

export function visiteTerminee(p: ProgressionAide, id: string): ProgressionAide {
  return p.done.includes(id) ? p : { ...p, done: [...p.done, id] };
}

export function astuceLue(p: ProgressionAide, onglet: Onglet): ProgressionAide {
  return p.tips.includes(onglet) ? p : { ...p, tips: [...p.tips, onglet] };
}

/** Astuce à montrer à l'ouverture d'un onglet : aucune pendant une visite ni si elle a déjà été lue (`showTabTip`). */
export function astuceAAfficher(p: ProgressionAide, onglet: Onglet, enVisite: boolean): string | null {
  const t = ASTUCES[onglet];
  return !enVisite && t && !p.tips.includes(onglet) ? t : null;
}

/** La visite de bienvenue démarre seule à la première connexion (`maybeStartWelcome`). */
export function visiteAuto(p: ProgressionAide, mode: Mode): string | null {
  const w = visiteAccueil(mode);
  return w && !p.done.includes(w) ? w : null;
}
