/** Types de demandes (congés, absences, échanges) et libellés associés. Porté de js/01-donnees.js. */

export const IADE_REQ_TYPES: readonly string[] = [
  'Congé annuel',
  'Récupération heures supplémentaires',
  'Récupération jour férié',
  'Récupération heures en moins (journée)',
  'Capitalisation heures en plus',
  'Arrêt maladie',
  'Congé événement familial',
  'Formation',
];

export const MAR_REQ_TYPES: readonly string[] = [
  'Jour off',
  'Demande de ne pas travailler',
  'Souhaite ne pas travailler',
  'Remplacement',
  'Échange',
];

/** Demandes qui ne sont pas des absences : elles ne grisent pas la personne dans les menus. */
export const NON_ABSENCE_TYPES: readonly string[] = [
  'Remplacement',
  'Échange',
  'Demande de ne pas travailler',
  'Souhaite ne pas travailler',
  'Capitalisation heures en plus',
];

/** Groupes du menu de choix d'un IADE pour un créneau. */
export const IADE_GROUP_LABELS = {
  dispo: 'Disponibles — horaire prévu, sans salle',
  salle: 'Déjà en salle sur ce créneau',
  sup: 'Hors roulement — heures supplémentaires',
  absent: 'Absents',
} as const;

/** Rappel des durées de congé pour événement familial (CCN 1147, art. 9, et Code du travail). */
export const FAMILIAL_DURATIONS =
  "Durée la plus favorable entre la convention (CCN 1147, art. 9) et le Code du travail : mariage/PACS du salarié 5 j · mariage d'un enfant 2 j · mariage d'un frère/sœur 1 j · naissance/adoption 3 j · décès du conjoint/partenaire de PACS 5 j · décès d'un enfant 12 j ouvrables (14 si moins de 25 ans, + 8 j de congé de deuil) · décès père/mère 3 j · décès beau-parent, frère, sœur 3 j · décès autre ascendant/descendant en ligne directe 2 j · annonce handicap/maladie chronique/cancer d'un enfant 5 j · déménagement 1 j. À prendre dans les 15 jours entourant l'événement ; +1 j en cas de déplacement (sur justificatif). Parent malade (conjoint, enfant, parent) : jusqu'à 3 mois non payés sur justificatif médical.";
