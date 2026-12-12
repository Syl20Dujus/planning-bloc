/**
 * Modifications des vacations MAR et des profils MAR, portées des gestionnaires de js/08-mar.js (`renderMarExtra`,
 * `buildMarVacTable`) et de la fiche MAR de js/09-ecrans.js. Chaque fonction rend les nouvelles données et les
 * lignes du journal ; le serveur les applique.
 */
import { formatDateFr, type IsoDate } from '../calendrier/dates.js';
import { menuAffectation, type Menu } from '../edition/menus.js';
import { MAR_NAMES } from '../referentiels/equipes.js';
import { MAR_STATUT_LABEL, MAR_VACATIONS, type StatutMar } from '../referentiels/mar.js';
import type { LigneJournal } from '../planning/modifications.js';
import type { Planning } from '../planning/moteur.js';
import type { CleVacationMar, VacationsMar } from '../planning/types.js';
import { mirrorWeekend, profilMar, vacationsDuJour, type ProfilsMar } from './regles.js';

export class MarImpossible extends Error {}

type MarExtra = Readonly<Record<IsoDate, VacationsMar>>;

/** Menu d'une vacation MAR : MAR et repères génériques (situation du jour), « Non attribué » si la case est prise. */
export function menuVacationMar(P: Planning, valeur: string, iso: IsoDate): Menu {
  const m = menuAffectation(P, { valeur, isIade: false, iso, roomId: '', chir: '', demi: 'matin' });
  if (!valeur) return m;
  const [tete, ...reste] = m.groupes;
  return {
    valeur,
    groupes: [{ label: null, options: [{ value: '', label: 'Non attribué' }, ...tete!.options] }, ...reste],
  };
}

/**
 * Attribue une vacation (astreinte, consultation) d'une date ; '' la libère. Efface le repère d'échange de la case
 * et, pour une astreinte un samedi ou un dimanche, pré-remplit l'autre jour du week-end. null : rien ne change.
 */
export function affecterVacationMar(
  marExtra: MarExtra,
  iso: IsoDate,
  cle: CleVacationMar,
  valeur: string,
): { marExtra: Record<IsoDate, VacationsMar>; journal: LigneJournal[] } | null {
  const v = MAR_VACATIONS.find((x) => x.key === cle);
  if (!v) throw new MarImpossible('Vacation inconnue.');
  const avant = vacationsDuJour(marExtra, iso);
  if ((avant[cle] || '') === valeur) return null;
  const ex: VacationsMar = { ...avant, [cle]: valeur };
  if (avant._ex && avant._ex[cle] !== undefined) {
    const reste = { ...avant._ex };
    delete reste[cle];
    (ex as { _ex?: Record<string, string> })._ex = reste;
  }
  let out: Record<IsoDate, VacationsMar> = { ...marExtra, [iso]: ex };
  if (cle === 'astreinteOp' || cle === 'astreinte2') out = mirrorWeekend(out, iso);
  return {
    marExtra: out,
    journal: [
      {
        cat: 'mar',
        text: `${v.label} le ${formatDateFr(iso)} : ${avant[cle] || 'non attribué'} → ${valeur || 'non attribué'}`,
      },
    ],
  };
}

/** MAR proposés pour les jours OFF (sans « MAR Remplaçant »), dans l'ordre alphabétique. */
export function marProposesOff(noms: readonly string[] = MAR_NAMES): string[] {
  return noms
    .filter((n) => n !== 'MAR Remplaçant')
    .slice()
    .sort((a, b) => a.localeCompare(b, 'fr'));
}

/** Fixe la liste des MAR en OFF une date. null : rien ne change. */
export function fixerOffMar(
  marExtra: MarExtra,
  iso: IsoDate,
  off: readonly string[],
  noms: readonly string[] = MAR_NAMES,
): { marExtra: Record<IsoDate, VacationsMar>; journal: LigneJournal[] } | null {
  const inconnus = off.filter((n) => !noms.includes(n) || n === 'MAR Remplaçant');
  if (inconnus.length) throw new MarImpossible(`MAR inconnu : ${inconnus.join(', ')}.`);
  const liste = [...new Set(off)];
  const avant = vacationsDuJour(marExtra, iso);
  if (liste.length === avant.off.length && liste.every((n) => avant.off.includes(n))) return null;
  return {
    marExtra: { ...marExtra, [iso]: { ...avant, off: liste } },
    journal: [{ cat: 'mar', text: `OFF le ${formatDateFr(iso)} : ${liste.join(', ') || 'aucun'}` }],
  };
}

/** Statut et quotité d'un MAR (MAR référent). Quotité entière de 10 à 100 %. null : rien ne change. */
export function fixerProfilMar(
  profils: ProfilsMar,
  name: string,
  statut: StatutMar,
  quotite: number,
  noms: readonly string[] = MAR_NAMES,
): { marProfils: ProfilsMar; journal: LigneJournal[] } | null {
  if (!noms.includes(name) || name === 'MAR Remplaçant') throw new MarImpossible(`MAR inconnu : ${name}.`);
  if (!Number.isInteger(quotite) || quotite < 10 || quotite > 100)
    throw new MarImpossible('La quotité va de 10 à 100 %.');
  const avant = profilMar(name, profils);
  if (avant.statut === statut && avant.quotite === quotite) return null;
  const journal: LigneJournal[] = [];
  if (avant.statut !== statut)
    journal.push({ cat: 'mar', text: `Statut de Dr ${name} : ${MAR_STATUT_LABEL[statut]}` });
  if (avant.quotite !== quotite) journal.push({ cat: 'mar', text: `Quotité de Dr ${name} : ${quotite} %` });
  return { marProfils: { ...profils, [name]: { statut, quotite } }, journal };
}
