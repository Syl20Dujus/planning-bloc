/**
 * Actions des cadres IADE sur la paie : écritures du compteur d'heures, soldes de départ, corrections de la fiche
 * horaire. Chaque action valide la saisie, rend de nouvelles données et les lignes du journal ; le serveur les rejoue.
 * Porté des gestionnaires de js/06-paie.js (`renderOtSection`) et js/05-reel2026.js (`ficheEdit`).
 */
import { formatDateFr, parseIsoDate, type IsoDate } from '../calendrier/dates.js';
import { paieYm } from '../ecrans/planning-mois.js';
import type { Planning } from '../planning/moteur.js';
import type { LigneJournal } from '../planning/modifications.js';
import { ficheDateLabel, ficheH, ficheHM, ficheParseInput } from '../planning/reel.js';
import type { CorrectionFiche } from '../planning/types.js';
import {
  OT_KIND_LABEL,
  lireSoldeDepart,
  type EcritureHeures,
  type GenreEcriture,
  type LigneCompteur,
} from './heures.js';
import { creerPaie, PaieImpossible, type DonneesPaie, type OptionsPaie, type PersonnePaie } from './paie.js';

export interface NouvelleEcriture {
  readonly name: string;
  readonly date: IsoDate;
  readonly kind: GenreEcriture;
  readonly heures: number;
  readonly note?: string | undefined;
}

const GENRES: readonly GenreEcriture[] = ['credit', 'paiement', 'recup'];

export function erreurEcriture(x: NouvelleEcriture, equipe: readonly { name: string }[]): string | null {
  if (!equipe.some((p) => p.name === x.name)) return 'IADE inconnu.';
  if (!GENRES.includes(x.kind)) return 'Type d’écriture inconnu.';
  if (!(x.heures > 0) || !x.date || Number.isNaN(parseIsoDate(x.date).getTime()))
    return "Indiquez une date et un nombre d'heures.";
  return null;
}

/** Identifiant suivant des écritures saisies (entiers croissants). */
function prochainIdEcriture(ecritures: readonly EcritureHeures[]): number {
  return ecritures.reduce((m, e) => (typeof e.id === 'number' && e.id > m ? e.id : m), 0) + 1;
}

export function ajouterEcriture(
  paie: DonneesPaie,
  x: NouvelleEcriture,
  equipe: readonly { name: string }[],
): { paie: DonneesPaie; ecriture: EcritureHeures; journal: LigneJournal[] } {
  const err = erreurEcriture(x, equipe);
  if (err) throw new PaieImpossible(err);
  const note = (x.note ?? '').trim();
  const ecriture: EcritureHeures = {
    id: prochainIdEcriture(paie.ecritures),
    name: x.name,
    date: x.date,
    kind: x.kind,
    heures: x.heures,
    note,
  };
  return {
    paie: { ...paie, ecritures: [...paie.ecritures, ecriture] },
    ecriture,
    journal: [
      {
        cat: 'iade',
        text: `${OT_KIND_LABEL[x.kind]} : ${x.name} — ${x.heures} h le ${formatDateFr(x.date)}${note ? ' (' + note + ')' : ''}`,
      },
    ],
  };
}

export function supprimerEcriture(
  paie: DonneesPaie,
  id: string | number,
): { paie: DonneesPaie; journal: LigneJournal[] } {
  const e = paie.ecritures.find((x) => String(x.id) === String(id));
  if (!e) throw new PaieImpossible('Écriture introuvable.');
  return {
    paie: { ...paie, ecritures: paie.ecritures.filter((x) => x !== e) },
    journal: [
      {
        cat: 'iade',
        text: `Écriture supprimée : ${OT_KIND_LABEL[e.kind]} — ${e.name}, ${e.heures} h le ${formatDateFr(e.date)}`,
      },
    ],
  };
}

/** « 12:30 », « +12:30 », « -0:45 » ; '' retire le solde. Le signe « + » est ajouté s'il manque. */
export function fixerSoldeDepart(
  paie: DonneesPaie,
  name: string,
  saisie: string,
  equipe: readonly { name: string }[],
): { paie: DonneesPaie; journal: LigneJournal[] } {
  if (!equipe.some((p) => p.name === name)) throw new PaieImpossible('IADE inconnu.');
  const s = saisie.trim().replace(/^−/, '-');
  const soldes = { ...paie.soldesDepart };
  if (!s) delete soldes[name];
  else {
    const v = /^[+-]/.test(s) ? s : '+' + s;
    if (lireSoldeDepart(v) === null)
      throw new PaieImpossible('Solde attendu au format h:mm, par exemple +12:30 ou -0:45.');
    soldes[name] = v;
  }
  return {
    paie: { ...paie, soldesDepart: soldes },
    journal: [{ cat: 'iade', text: `Solde de départ des heures : ${name} — ${s ? soldes[name] : 'retiré'}` }],
  };
}

/**
 * Correction d'une case de la fiche horaire : heures réelles (« 7:45-18:30 »), absence (« CA », « REC 10H »…),
 * « - » pour une case vide, rien pour revenir au planning. Refusée sur un mois clôturé.
 * Rend null quand il n'y a rien à changer.
 */
export function corrigerFiche(
  corrections: Readonly<Record<string, CorrectionFiche>>,
  paie: DonneesPaie,
  iso: IsoDate,
  name: string,
  saisie: string,
): { corrections: Record<string, CorrectionFiche>; journal: LigneJournal[] } | null {
  const d = parseIsoDate(iso);
  if (paie.clotures[paieYm(d.getFullYear(), d.getMonth())])
    throw new PaieImpossible('Mois clôturé : la fiche horaire ne se corrige plus.');
  const val = ficheParseInput(saisie);
  if (val === undefined)
    throw new PaieImpossible('Saisie non comprise. Exemples : 7:45-18:30, REPOS, CA, REC 10H, AM.');
  const k = iso + '|' + name;
  const f: Record<string, CorrectionFiche> = { ...corrections };
  if (val === null) {
    if (!f[k]) return null;
    delete f[k];
  } else f[k] = val;
  const quoi =
    val === null
      ? 'retour au planning'
      : val.t === 'W'
        ? ficheHM(val.a!) + ' à ' + ficheHM(val.d!)
        : val.t === 'X'
          ? 'case vide'
          : val.t + (val.h ? ' ' + ficheH(val.h) : '');
  return {
    corrections: f,
    journal: [{ cat: 'iade', text: `Fiche horaire — ${name}, ${formatDateFr(iso)} : ${quoi}` }],
  };
}

/** Texte proposé à la correction d'une case (`ficheEdit`). */
export function saisieFicheParDefaut(P: Pick<Planning, 'ficheDay'>, name: string, iso: IsoDate): string {
  const cur = P.ficheDay(name, iso);
  if (cur.t === 'W') return ficheHM(cur.a!) + '-' + ficheHM(cur.d!);
  if (!cur.t) return '';
  return cur.t === 'REC' && !cur.est && cur.h ? 'REC ' + ficheH(cur.h) : cur.t;
}

/** Titre de la correction d'une case : « Sylvain — Mar 03-Févr. ». */
export function titreCaseFiche(name: string, iso: IsoDate): string {
  return `${name} — ${ficheDateLabel(iso)}`;
}

/** Aperçu d'une écriture avant enregistrement : ligne calculée et nouveaux soldes (`renderOtSection`). */
export function apercuEcriture(
  P: Planning,
  paie: DonneesPaie,
  options: OptionsPaie,
  personne: PersonnePaie,
  x: Omit<NouvelleEcriture, 'name'>,
): { ligne: LigneCompteur; soldeReel: number; soldeValorise: number } | null {
  if (!(x.heures > 0) || !x.date) return null;
  const essai = creerPaie(
    P,
    { ...paie, ecritures: [...paie.ecritures, { ...x, id: 'zz-preview', name: personne.name }] },
    options,
  ).ot(personne);
  const ligne = essai.lines.find((l) => l.e.id === 'zz-preview');
  return ligne ? { ligne, soldeReel: essai.soldeReel, soldeValorise: essai.soldeValorise } : null;
}
