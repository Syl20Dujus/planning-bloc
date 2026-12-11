/**
 * Menus d'affectation des éditeurs : chirurgien, personnel d'une case datée, personnel du gabarit.
 * Porté de `buildChirSelectFull`, `buildAssignSelectFull` et `buildGenericStaffSelect` (js/09-ecrans.js) et de
 * `flagsText` (js/07-conges.js). Ces fonctions décrivent les options ; l'écran les affiche.
 */
import { dayKeyFromDate, parseIsoDate, type IsoDate } from '../calendrier/dates.js';
import { IADE_GROUP_LABELS } from '../referentiels/demandes.js';
import { IADE_GENERIC, IADE_TEAM, MAR_GENERIC, MAR_TEAM } from '../referentiels/equipes.js';
import type { Demi } from '../referentiels/gabarit.js';
import { CHIRURGIENS, CLOSED_LABEL, chirNamesLive, isClosedLabel } from '../referentiels/specialites.js';
import { requestFlags, type DrapeauDemande } from '../planning/absences.js';
import type { Planning } from '../planning/moteur.js';
import { VALEUR_SALLE_FERMEE } from './gabarit.js';

export interface OptionMenu {
  readonly value: string;
  readonly label: string;
  readonly disabled?: boolean;
}

/** Groupe d'options ; `label` null : options hors groupe (en tête du menu). */
export interface GroupeMenu {
  readonly label: string | null;
  readonly options: OptionMenu[];
}

export interface Menu {
  /** Valeur sélectionnée (toujours présente parmi les options). */
  readonly valeur: string;
  readonly groupes: GroupeMenu[];
}

/** Texte des demandes d'une personne pour une date (« ✈ congé annuel (en attente) · ⇄ … »). */
export function flagsText(flags: readonly Pick<DrapeauDemande, 'sign' | 'type' | 'status'>[]): string {
  return flags
    .map(
      (f) =>
        `${f.sign} ${f.sign === '⇄' ? f.type : f.type.toLowerCase()}${f.status === 'en attente' ? ' (en attente)' : ''}`,
    )
    .join(' · ');
}

/**
 * Menu du chirurgien. Sur une case datée (`avecNonAttribue` faux), la valeur en cours est rappelée en tête ;
 * dans le gabarit, on peut aussi laisser la case non attribuée ou fermer la salle.
 */
export function menuChirurgien(valeur: string, avecNonAttribue: boolean, chirurgiens = CHIRURGIENS): Menu {
  const noms = chirNamesLive(chirurgiens);
  const tete: OptionMenu[] = [];
  if (avecNonAttribue) {
    if (valeur && !isClosedLabel(valeur) && !noms.includes(valeur))
      tete.push({ value: valeur, label: valeur });
    tete.push({ value: '', label: 'Non attribué' }, { value: CLOSED_LABEL, label: CLOSED_LABEL });
  } else {
    tete.push({ value: valeur, label: valeur || '— non programmé —' });
  }
  const docteurs = noms
    .filter((n) => !(!avecNonAttribue && n === valeur))
    .map((n) => ({ value: n, label: 'Dr ' + n }));
  const v = avecNonAttribue && isClosedLabel(valeur) ? CLOSED_LABEL : valeur;
  return { valeur: v, groupes: [{ label: null, options: [...tete, ...docteurs] }] };
}

export interface ContexteAffectation {
  readonly valeur: string;
  readonly isIade: boolean;
  readonly iso: IsoDate;
  readonly roomId: string;
  readonly chir: string;
  readonly demi: Demi;
}

const ORDRE_GROUPES = ['dispo', 'salle', 'sup', 'absent'] as const;

/**
 * Menu du personnel d'une case datée : repères génériques puis personnes habilitées. Pour un IADE un jour de
 * semaine, les prénoms sont regroupés par situation (disponible, déjà en salle, heures sup., absent) avec
 * l'horaire du jour ; une personne en congé validé ou ayant cédé son créneau n'est pas sélectionnable.
 */
export function menuAffectation(P: Planning, c: ContexteAffectation): Menu {
  const { valeur, isIade, iso, roomId, chir, demi } = c;
  const iades = P.etat.iadeTeam ?? IADE_TEAM;
  const room = { roomId, chir };
  const generiques = isIade ? IADE_GENERIC : MAR_GENERIC;
  const noms = (
    isIade
      ? iades.map((p) => p.name).concat(['IADE Remplaçant'])
      : (P.etat.marTeam ?? MAR_TEAM).map((m) => m.name)
  )
    .slice()
    .sort((a, b) => a.localeCompare(b, 'fr'))
    .filter((n) => n === valeur || P.skillFor(n, isIade, room) !== 0);

  const tete: OptionMenu[] = [];
  if (!valeur) tete.push({ value: '', label: '— attribuer —' });
  if (valeur && !generiques.includes(valeur) && !noms.includes(valeur))
    tete.push({ value: valeur, label: valeur });
  generiques.forEach((g) => tete.push({ value: g, label: g }));

  const key = isIade ? dayKeyFromDate(parseIsoDate(iso)) : null;
  const groupes: Record<string, OptionMenu[]> = {};
  noms.forEach((n) => {
    const flags: { sign: string; type: string; status: string | undefined }[] = requestFlags(
      P.etat.leaveRequests,
      P.etat.souhaits,
      n,
      iso,
    );
    const exd = P.exchangeOn(n, iso, true);
    if (exd)
      flags.push({
        sign: '⇄',
        type:
          exd.type === 'cede'
            ? `créneau cédé à ${exd.with}`
            : exd.type === 'swap'
              ? `horaire échangé avec ${exd.with} (${exd.code})`
              : `créneau repris à ${exd.with} (${exd.code})`,
        status: exd.status,
      });
    const bloque = !!P.getOnLeaveAtDate(n, iso) || !!(exd && exd.type === 'cede' && exd.status === 'validé');
    const person = key ? iades.find((p) => p.name === n) : undefined;
    const stt = person && key ? P.iadeDayStatus(person, iso, key, demi) : null;
    const parts: string[] = [];
    if (P.skillFor(n, isIade, room) === 0) parts.push('non habilité');
    if (flags.length && !(stt && stt.group === 'absent')) parts.push(flagsText(flags));
    const base = stt ? (n === valeur ? `${n} · ${stt.code || 'absent'}` : stt.text) : n;
    const opt: OptionMenu = {
      value: n,
      label: parts.length ? `${base} — ${parts.join(' · ')}` : base,
      ...(bloque ? { disabled: true } : {}),
    };
    if (stt) (groupes[stt.group] ??= []).push(opt);
    else tete.push(opt);
  });
  return {
    valeur,
    groupes: [
      { label: null, options: tete },
      ...ORDRE_GROUPES.filter((g) => groupes[g]).map((g) => ({
        label: IADE_GROUP_LABELS[g],
        options: groupes[g]!,
      })),
    ],
  };
}

/** Menu du personnel dans le gabarit : repères génériques seulement, « Non attribué » ou salle fermée. */
export function menuPersonnelGabarit(valeur: string, isIade: boolean, salleFermee: boolean): Menu {
  const generiques = isIade ? IADE_GENERIC : MAR_GENERIC;
  const nonAttribue = !salleFermee && (!valeur || valeur === '—');
  const options: OptionMenu[] = [];
  if (!nonAttribue && !salleFermee && !generiques.includes(valeur))
    options.push({ value: valeur, label: valeur });
  generiques.forEach((g) => options.push({ value: g, label: g }));
  options.push({ value: '', label: 'Non attribué' }, { value: VALEUR_SALLE_FERMEE, label: CLOSED_LABEL });
  return {
    valeur: salleFermee ? VALEUR_SALLE_FERMEE : nonAttribue ? '' : valeur,
    groupes: [{ label: null, options }],
  };
}
