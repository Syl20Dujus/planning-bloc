/**
 * Dépôt et décision des demandes (congés, absences) et des échanges. Porté du bouton « Envoyer » de l'onglet Demandes
 * (js/99-demarrage.js), de `requestCard` (js/07-conges.js), de `submitExchange` et des boutons de `renderEchanges`
 * (js/03-salles.js), sans l'affichage. Chaque fonction rend le nouvel état et les lignes du journal ; le serveur les
 * rejoue, le navigateur n'envoie que l'intention.
 */
import { formatDateFr, type IsoDate } from '../calendrier/dates.js';
import { IADE_REQ_TYPES, MAR_REQ_TYPES } from '../referentiels/demandes.js';
import type { LigneJournal } from '../planning/modifications.js';
import { leaveImpact, type Planning } from '../planning/moteur.js';
import { applyMarExchange, exchangeTitle, slotLabel } from '../planning/echanges.js';
import type {
  DemandeAbsence,
  Echange,
  EtatPlanning,
  StatutDemande,
  TypePersonnel,
  VacationsMar,
} from '../planning/types.js';

/** Types pour lesquels un IADE indique un nombre d'heures. */
export const TYPES_AVEC_HEURES: readonly string[] = [
  'Capitalisation heures en plus',
  'Récupération heures supplémentaires',
];

export function typesDemande(role: TypePersonnel): readonly string[] {
  return role === 'mar' ? MAR_REQ_TYPES : IADE_REQ_TYPES;
}

export function demandeHeures(role: TypePersonnel, type: string): boolean {
  return role === 'iade' && TYPES_AVEC_HEURES.includes(type);
}

/** Aide affichée sous le choix du type (null : rien à afficher). « Congé événement familial » : voir FAMILIAL_DURATIONS. */
export function aideTypeDemande(type: string): string | null {
  if (type === 'Échange')
    return "Un échange se fait un jour contre un autre : il se dépose dans l'onglet Échanges.";
  if (type === 'Récupération heures en moins (journée)')
    return "Pour récupérer quelques heures dues (dues à un déficit d'heures) en posant une journée entière plutôt qu'un simple ajustement de compteur.";
  if (type === 'Capitalisation heures en plus')
    return "À utiliser le jour où la personne a réalisé des heures en plus sur ses créneaux, pour les capitaliser sur son compteur d'heures supplémentaires/récupération.";
  return null;
}

/** Identifiant suivant : un de plus que le plus grand identifiant numérique de la liste. */
export function prochainId(liste: readonly { readonly id?: number | string | undefined }[]): number {
  return liste.reduce((m, o) => (typeof o.id === 'number' && o.id > m ? o.id : m), 0) + 1;
}

export interface NouvelleDemande {
  readonly role: TypePersonnel;
  readonly name: string;
  readonly type: string;
  readonly debut: IsoDate;
  readonly fin: IsoDate;
  readonly heures?: number | undefined;
}

/** Message d'erreur d'un dépôt de demande, ou null. */
export function erreurDemande(d: NouvelleDemande): string | null {
  if (!d.debut || !d.fin) return 'Merci de renseigner les deux dates.';
  if (d.type === 'Échange') return "Un échange se dépose dans l'onglet Échanges.";
  if (!typesDemande(d.role).includes(d.type)) return 'Type de demande inconnu.';
  if (d.fin < d.debut) return 'La date de fin précède la date de début.';
  if (demandeHeures(d.role, d.type) && !(d.heures! > 0)) return "Indiquez le nombre d'heures.";
  return null;
}

export class DemandeImpossible extends Error {}

const periode = (r: { debut: IsoDate; fin: IsoDate }) =>
  `du ${formatDateFr(r.debut)} au ${formatDateFr(r.fin)}`;

export function deposerDemande(
  demandes: readonly DemandeAbsence[],
  d: NouvelleDemande,
): { leaveRequests: DemandeAbsence[]; journal: LigneJournal[]; demande: DemandeAbsence } {
  const err = erreurDemande(d);
  if (err) throw new DemandeImpossible(err);
  const demande: DemandeAbsence = {
    id: prochainId(demandes),
    name: d.name,
    role: d.role,
    type: d.type,
    debut: d.debut,
    fin: d.fin,
    status: 'en attente',
    ...(demandeHeures(d.role, d.type) ? { heures: d.heures } : {}),
  };
  return {
    demande,
    leaveRequests: [...demandes, demande],
    journal: [{ cat: d.role, text: `Demande déposée : ${d.name} — ${d.type} ${periode(d)}` }],
  };
}

export type ImpactConge = NonNullable<ReturnType<typeof leaveImpact>>;

/** La validation laisserait des postes sans IADE : l'éditeur doit confirmer (`forcer`). */
export class ConfirmationRequise extends Error {
  constructor(readonly impact: ImpactConge) {
    const n = impact.list.length;
    super(`Cette absence laisserait ${n} poste${n > 1 ? 's' : ''} sans IADE.`);
  }
}

/**
 * Valide ou refuse une demande en attente. Avant de valider un congé IADE, contrôle les postes qui resteraient sans
 * IADE : sans `forcer`, lève ConfirmationRequise ; avec, le journal le mentionne. null : demande absente ou déjà traitée.
 */
export function deciderDemande(
  etat: EtatPlanning,
  id: number | string,
  decision: Exclude<StatutDemande, 'en attente'>,
  forcer = false,
): { leaveRequests: DemandeAbsence[]; journal: LigneJournal[] } | null {
  const req = etat.leaveRequests.find((r) => r.id === id);
  if (!req || req.status !== 'en attente') return null;
  let texte: string;
  if (decision === 'validé') {
    const imp = leaveImpact(etat, req);
    const nVide = imp ? imp.list.length : 0;
    if (nVide && !forcer) throw new ConfirmationRequise(imp!);
    const malgre = nVide
      ? ` — validée malgré ${nVide} poste(s) sans IADE (${imp!.list
          .slice(0, 4)
          .map((x) => x.text)
          .join(' ; ')}${nVide > 4 ? ' …' : ''})`
      : '';
    texte = `Demande validée : ${req.name} — ${req.type} ${periode(req)}${malgre}`;
  } else texte = `Demande refusée : ${req.name} — ${req.type} ${periode(req)}`;
  return {
    leaveRequests: etat.leaveRequests.map((r) => (r === req ? { ...r, status: decision } : r)),
    journal: [{ cat: req.role, text: texte }],
  };
}

/** Une personne retire sa demande tant qu'elle est en attente (l'ancienne appli ne le permettait pas). */
export function retirerDemande(
  demandes: readonly DemandeAbsence[],
  id: number | string,
): { leaveRequests: DemandeAbsence[]; journal: LigneJournal[]; demande: DemandeAbsence } | null {
  const req = demandes.find((r) => r.id === id);
  if (!req || req.status !== 'en attente') return null;
  return {
    demande: req,
    leaveRequests: demandes.filter((r) => r !== req),
    journal: [{ cat: req.role, text: `Demande retirée : ${req.name} — ${req.type} ${periode(req)}` }],
  };
}

export interface NouvelEchange {
  readonly role: TypePersonnel;
  readonly from: string;
  readonly dateFrom: IsoDate;
  readonly codeFrom: string;
  readonly to: string;
  readonly dateTo: IsoDate;
  readonly codeTo: string;
  readonly motif?: string | undefined;
}

export const creneau = (role: string, d: IsoDate | undefined, c: string | undefined) =>
  ` (${formatDateFr(d)}, ${slotLabel(role, c)})`;

/**
 * Dépôt d'un échange nominatif. `accordRequis` (dépôt par la personne elle-même, pas par un cadre) : le collègue
 * désigné doit accepter avant que le cadre puisse valider (étape 7c).
 */
export function deposerEchange(
  P: Pick<Planning, 'exchangeError'>,
  echanges: readonly Echange[],
  x: NouvelEchange,
  accordRequis = false,
): { exchanges: Echange[]; journal: LigneJournal[] } {
  const err = P.exchangeError(x.role, x.from, x.dateFrom, x.codeFrom, x.to, x.dateTo, x.codeTo);
  if (err) throw new DemandeImpossible(err);
  const e: Echange = {
    id: prochainId(echanges),
    role: x.role,
    motif: (x.motif ?? '').trim(),
    status: 'en attente',
    from: x.from,
    dateFrom: x.dateFrom,
    codeFrom: x.codeFrom,
    to: x.to,
    dateTo: x.dateTo,
    codeTo: x.codeTo,
    ...(accordRequis ? { accord: 'attendu' as const } : {}),
  };
  return {
    exchanges: [...echanges, e],
    journal: [
      {
        cat: x.role,
        text: `Échange déposé : ${x.from}${creneau(x.role, x.dateFrom, x.codeFrom)} ⇄ ${x.to}${creneau(x.role, x.dateTo, x.codeTo)}`,
      },
    ],
  };
}

/** Valide (en intervertissant les vacations MAR) ou refuse un échange en attente ; null s'il n'y en a pas. */
export function deciderEchange(
  etat: Pick<EtatPlanning, 'exchanges' | 'marExtra'>,
  id: number | string,
  decision: Exclude<StatutDemande, 'en attente'>,
): { exchanges: Echange[]; marExtra: Record<IsoDate, VacationsMar>; journal: LigneJournal[] } | null {
  const x = etat.exchanges.find((e) => e.id === id);
  if (!x || x.status !== 'en attente') return null;
  if (decision === 'validé' && x.accord === 'attendu')
    throw new DemandeImpossible(
      x.to ? `En attente de l'accord de ${x.to}.` : "Offre ouverte : personne ne l'a encore reprise.",
    );
  const maj: Echange = { ...x, status: decision };
  const texte =
    decision === 'validé'
      ? `Échange validé : ${x.from}${x.dateFrom ? creneau(x.role, x.dateFrom, x.codeFrom) : ''} ⇄ ${x.to}${x.dateTo ? creneau(x.role, x.dateTo, x.codeTo) : ''}`
      : `Échange refusé : ${exchangeTitle(x)}`;
  return {
    exchanges: etat.exchanges.map((e) => (e === x ? maj : e)),
    marExtra: decision === 'validé' ? applyMarExchange(etat.marExtra, maj) : { ...etat.marExtra },
    journal: [{ cat: x.role, text: texte }],
  };
}
