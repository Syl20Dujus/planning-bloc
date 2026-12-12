/**
 * Règles et compteurs des MAR, portés de js/08-mar.js (hors HTML) : habilitation Cœur, trimestre, jours off,
 * jours travaillés, astreintes, contrôles du jour et de la semaine, équité des astreintes, samedi ↔ dimanche.
 * Les vacations du jour (`marExtra`) et les demandes viennent de l'état du planning ; rien n'est modifié.
 */
import { dayKeyFromDate, formatDateFr, parseIsoDate, toIso, type IsoDate } from '../calendrier/dates.js';
import { ferieName } from '../calendrier/feries.js';
import { MAR_SKILLS_MATRIX, SECTOR_SKILLS, type MatriceCompetences } from '../referentiels/competences.js';
import { MAR_TEAM, type Membre } from '../referentiels/equipes.js';
import { MAR_VACATIONS, marStatut, type StatutMar } from '../referentiels/mar.js';
import type { Secteur } from '../referentiels/salles.js';
import { cellHasStaff } from '../planning/cellules.js';
import type { Planning } from '../planning/moteur.js';
import type { CleVacationMar, DemandeAbsence, VacationsMar } from '../planning/types.js';

/** Jours off sur un trimestre pour un MAR permanent à temps plein. */
export const OFF_QUOTA_TRIMESTRE = 15;

/** Statut et quotité d'un MAR, modifiables par le MAR référent (`marProfils` de l'état). */
export interface ProfilMar {
  readonly statut: StatutMar;
  readonly quotite: number;
}
export type ProfilsMar = Readonly<Record<string, ProfilMar>>;

/** Profil d'un MAR : celui saisi par le référent, sinon le statut de la structure et 100 % (Bianca : 70 %). */
export function profilMar(name: string, profils: ProfilsMar = {}): ProfilMar {
  return profils[name] ?? { statut: marStatut(name), quotite: name === 'Bianca' ? 70 : 100 };
}

const SECTEURS: readonly Secteur[] = ['bloc', 'crori', 'endo'];
const plus = (iso: IsoDate, n: number): IsoDate => {
  const d = parseIsoDate(iso);
  d.setDate(d.getDate() + n);
  return toIso(d);
};
const jourSemaine = (iso: IsoDate) => parseIsoDate(iso).getDay();

/** MAR habilité au secteur Cœur. */
export function isCoeurMar(
  name: string | undefined,
  matrice: MatriceCompetences = MAR_SKILLS_MATRIX,
): boolean {
  if (!name) return false;
  const row = matrice[name];
  const i = SECTOR_SKILLS.findIndex((s) => s.id === 'coeur');
  return !!(row && row[i] === 1);
}

/** Trimestre civil de la date `ref` : premier et dernier jour, libellé « T1 2027 ». */
export function quarterRange(ref: Date): { start: IsoDate; end: IsoDate; label: string } {
  const q = Math.floor(ref.getMonth() / 3);
  const y = ref.getFullYear();
  return {
    start: toIso(new Date(y, q * 3, 1)),
    end: toIso(new Date(y, q * 3 + 3, 0)),
    label: `T${q + 1} ${y}`,
  };
}

/** Jours off d'un MAR entre deux dates incluses : OFF du planning et demandes « Jour off » validées. */
export function marOffDays(
  marExtra: Readonly<Record<IsoDate, VacationsMar>>,
  demandes: readonly DemandeAbsence[],
  name: string,
  start: IsoDate,
  end: IsoDate,
): number {
  const set = new Set<IsoDate>();
  Object.entries(marExtra).forEach(([iso, e]) => {
    if (e.off && e.off.includes(name)) set.add(iso);
  });
  demandes
    .filter((r) => r.role === 'mar' && r.name === name && r.type === 'Jour off' && r.status === 'validé')
    .forEach((r) => {
      for (let iso = r.debut; iso <= r.fin; iso = plus(iso, 1)) set.add(iso);
    });
  return [...set].filter((iso) => iso >= start && iso <= end).length;
}

/** Le MAR est-il dans une salle (bloc, coro, endoscopie) cette demi-journée ? */
function enSalle(P: Planning, iso: IsoDate, name: string, demi: 'matin' | 'apresmidi'): boolean {
  const key = dayKeyFromDate(parseIsoDate(iso));
  if (!key) return false;
  return SECTEURS.some((sec) =>
    Object.values(P.getRoomDataForDate(iso, key, demi, sec)).some((c) => cellHasStaff(c, name)),
  );
}

/** Jours travaillés d'un MAR entre deux dates incluses : vacation (astreinte, consultation) ou salle un jour ouvré. */
export function marWorkedDays(P: Planning, name: string, start: IsoDate, end: IsoDate): number {
  let n = 0;
  for (let iso = start; iso <= end; iso = plus(iso, 1)) {
    const ex = P.etat.marExtra[iso];
    let worked = !!(ex && MAR_VACATIONS.some((v) => ex[v.key] === name));
    if (!worked && dayKeyFromDate(parseIsoDate(iso)) && !ferieName(iso))
      worked = enSalle(P, iso, name, 'matin') || enSalle(P, iso, name, 'apresmidi');
    if (worked) n++;
  }
  return n;
}

export interface CompteAstreintes {
  op: number;
  a2: number;
  /** Astreintes (op ou 2) un samedi ou un dimanche. */
  we: number;
  /** Consultations journée. */
  cs: number;
}

/** Astreintes et consultations journée de chaque MAR (hors « MAR Remplaçant ») entre deux dates incluses. */
export function marAstreinteCounts(
  marExtra: Readonly<Record<IsoDate, VacationsMar>>,
  start: IsoDate,
  end: IsoDate,
  equipe: readonly Membre[] = MAR_TEAM,
): Record<string, CompteAstreintes> {
  const counts: Record<string, CompteAstreintes> = {};
  equipe
    .filter((m) => m.name !== 'MAR Remplaçant')
    .forEach((m) => (counts[m.name] = { op: 0, a2: 0, we: 0, cs: 0 }));
  Object.entries(marExtra).forEach(([iso, ex]) => {
    if (iso < start || iso > end) return;
    const wd = jourSemaine(iso);
    const we = wd === 0 || wd === 6;
    const op = ex.astreinteOp && counts[ex.astreinteOp];
    if (op) {
      op.op++;
      if (we) op.we++;
    }
    const a2 = ex.astreinte2 && counts[ex.astreinte2];
    if (a2) {
      a2.a2++;
      if (we) a2.we++;
    }
    const cs = ex.csJournee && counts[ex.csJournee];
    if (cs) cs.cs++;
  });
  return counts;
}

export interface ControleMar {
  readonly level: 'warn' | 'info';
  readonly text: string;
}

/** Contrôles des règles MAR pour une date : binôme d'astreinte, Cœur, samedi ↔ dimanche, lendemain d'astreinte op. */
export function marDayChecks(
  P: Planning,
  iso: IsoDate,
  matrice: MatriceCompetences = MAR_SKILLS_MATRIX,
): ControleMar[] {
  const out: ControleMar[] = [];
  const M = P.etat.marExtra;
  const ex = M[iso];
  const wd = jourSemaine(iso);
  const date = formatDateFr(iso);
  if (ex && (ex.astreinteOp || ex.astreinte2)) {
    if (!isCoeurMar(ex.astreinteOp, matrice) && !isCoeurMar(ex.astreinte2, matrice))
      out.push({ level: 'warn', text: `${date} : aucun des deux d'astreinte (op / 2) n'est habilité Cœur.` });
    if (ex.astreinteOp && ex.astreinteOp === ex.astreinte2)
      out.push({ level: 'warn', text: `${date} : la même personne est en astreinte op et en astreinte 2.` });
  }
  if ((wd === 0 || wd === 6) && (!ex || !ex.astreinteOp || !ex.astreinte2))
    out.push({ level: 'warn', text: `${date} (week-end) : binôme astreinte op + astreinte 2 incomplet.` });
  if (wd === 0) {
    const sat = plus(iso, -1);
    const exs = M[sat];
    if (
      exs &&
      ex &&
      exs.astreinteOp &&
      exs.astreinte2 &&
      (ex.astreinte2 !== exs.astreinteOp || ex.astreinteOp !== exs.astreinte2)
    )
      out.push({
        level: 'info',
        text: `Week-end du ${formatDateFr(sat)} : l'astreinte op du samedi devrait passer en astreinte 2 le dimanche, et inversement.`,
      });
  }
  const who = lendemainAstreinteOp(M, iso);
  if (who && !ferieName(iso) && enSalle(P, iso, who, 'matin') && enSalle(P, iso, who, 'apresmidi'))
    out.push({
      level: 'warn',
      text: `${date} : ${who} sort d'astreinte op et est en salle toute la journée (attendu : ½ repos + ½ consultation).`,
    });
  return out;
}

/** MAR d'astreinte op la veille d'un jour ouvré (rappel : ½ journée de repos + ½ journée de consultation). */
export function lendemainAstreinteOp(
  marExtra: Readonly<Record<IsoDate, VacationsMar>>,
  iso: IsoDate,
): string | null {
  if (!dayKeyFromDate(parseIsoDate(iso))) return null;
  return marExtra[plus(iso, -1)]?.astreinteOp || null;
}

/** Contrôles de la semaine du lundi `mondayIso` : ceux de chaque jour, puis 1 à 3 consultations journée. */
export function marWeekChecks(
  P: Planning,
  mondayIso: IsoDate,
  matrice: MatriceCompetences = MAR_SKILLS_MATRIX,
): ControleMar[] {
  const out: ControleMar[] = [];
  let cs = 0;
  for (let i = 0; i < 7; i++) {
    const iso = plus(mondayIso, i);
    out.push(...marDayChecks(P, iso, matrice));
    if (i < 5 && P.etat.marExtra[iso]?.csJournee) cs++;
  }
  const lundi = formatDateFr(mondayIso);
  if (cs < 1)
    out.push({
      level: 'info',
      text: `Semaine du ${lundi} : aucune consultation journée prévue (1 à 3 par semaine si possible).`,
    });
  if (cs > 3)
    out.push({
      level: 'info',
      text: `Semaine du ${lundi} : ${cs} consultations journée (repère : 1 à 3 par semaine).`,
    });
  return out;
}

export interface LigneEquite extends CompteAstreintes {
  readonly name: string;
  readonly coeur: boolean;
}

/** Équité des astreintes sur le trimestre de `ref`, entre MAR permanents et assistant ; moyenne op + 2 par MAR. */
export function marEquite(
  marExtra: Readonly<Record<IsoDate, VacationsMar>>,
  ref: Date,
  options: {
    equipe?: readonly Membre[] | undefined;
    profils?: ProfilsMar | undefined;
    matrice?: MatriceCompetences | undefined;
  } = {},
): { label: string; lignes: LigneEquite[]; moyenne: number } {
  const equipe = options.equipe ?? MAR_TEAM;
  const q = quarterRange(ref);
  const counts = marAstreinteCounts(marExtra, q.start, q.end, equipe);
  const lignes = equipe
    .filter((m) => m.name !== 'MAR Remplaçant' && profilMar(m.name, options.profils).statut !== 'remplacant')
    .map((m) => ({ name: m.name, coeur: isCoeurMar(m.name, options.matrice), ...counts[m.name]! }));
  const tot = lignes.map((l) => l.op + l.a2);
  const avg = tot.length ? tot.reduce((a, b) => a + b, 0) / tot.length : 0;
  return { label: q.label, lignes, moyenne: Math.round(avg * 10) / 10 };
}

const VIDE: Required<Pick<VacationsMar, CleVacationMar>> & { off: readonly string[] } = {
  astreinteOp: '',
  astreinte2: '',
  coroCs: '',
  csCoro: '',
  csApresMidi: '',
  csJournee: '',
  off: [],
};

/** Vacations d'une date, cases vides comprises (`getMarExtra` sans création). */
export function vacationsDuJour(marExtra: Readonly<Record<IsoDate, VacationsMar>>, iso: IsoDate) {
  return { ...VIDE, ...marExtra[iso] };
}

/**
 * Samedi ↔ dimanche : l'astreinte op d'un jour du week-end pré-remplit l'astreinte 2 de l'autre jour, et
 * inversement, seulement si la case est vide. Renvoie les vacations modifiées (l'entrée n'est pas touchée).
 */
export function mirrorWeekend(
  marExtra: Readonly<Record<IsoDate, VacationsMar>>,
  iso: IsoDate,
): Record<IsoDate, VacationsMar> {
  const wd = jourSemaine(iso);
  const out: Record<IsoDate, VacationsMar> = { ...marExtra };
  if (wd !== 6 && wd !== 0) return out;
  const other = plus(iso, wd === 6 ? 1 : -1);
  const ex = vacationsDuJour(marExtra, iso);
  const eo = { ...vacationsDuJour(marExtra, other) };
  out[iso] = ex;
  if (ex.astreinteOp && !eo.astreinte2) eo.astreinte2 = ex.astreinteOp;
  if (ex.astreinte2 && !eo.astreinteOp) eo.astreinteOp = ex.astreinte2;
  out[other] = eo;
  return out;
}

/** Vacations d'un tableur « Planning MAR 2027 » converti par tools/import-tableur (`mar2027.json`). */
export interface FichierMar2027 {
  readonly src: string;
  readonly d: Readonly<
    Record<IsoDate, Partial<Record<CleVacationMar, string>> & { off?: readonly string[] }>
  >;
}

/**
 * Reprise du tableur MAR 2027 : ne remplit que les cases vides et ajoute les OFF manquants ; une date déjà reprise
 * de la même source (`_m27`) n'est plus touchée. Renvoie les vacations et le nombre de dates reprises.
 */
export function marAppliquer2027(
  marExtra: Readonly<Record<IsoDate, VacationsMar>>,
  fichier: FichierMar2027,
): { marExtra: Record<IsoDate, VacationsMar>; n: number } {
  const out: Record<IsoDate, VacationsMar> = { ...marExtra };
  let n = 0;
  Object.entries(fichier.d).forEach(([iso, s]) => {
    const e: Record<string, unknown> & VacationsMar = { ...vacationsDuJour(marExtra, iso) };
    if (e._m27 === fichier.src) return;
    MAR_VACATIONS.forEach((v) => {
      if (s[v.key] && !e[v.key]) (e as Record<string, unknown>)[v.key] = s[v.key];
    });
    const off = [...(e.off ?? [])];
    (s.off ?? []).forEach((p) => {
      if (!off.includes(p)) off.push(p);
    });
    out[iso] = { ...e, off, _m27: fichier.src };
    n++;
  });
  return { marExtra: out, n };
}
