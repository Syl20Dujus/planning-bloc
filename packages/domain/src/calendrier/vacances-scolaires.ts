/**
 * Vacances scolaires 2026-2027 et 2027-2028 (source : Éducation nationale / Service-Public.fr).
 * Porté de js/02-calendrier.js. À compléter chaque année (voir docs/metier.md).
 */
import type { IsoDate } from './dates.js';

export type Zone = 'A' | 'B' | 'C';
type Periode = readonly [IsoDate, IsoDate];
export interface Vacances {
  readonly name: string;
  readonly A: Periode;
  readonly B: Periode;
  readonly C: Periode;
}

export const SCHOOL_HOLIDAYS: readonly Vacances[] = [
  {
    name: 'Toussaint',
    A: ['2026-10-17', '2026-11-02'],
    B: ['2026-10-17', '2026-11-02'],
    C: ['2026-10-17', '2026-11-02'],
  },
  {
    name: 'Noël',
    A: ['2026-12-19', '2027-01-04'],
    B: ['2026-12-19', '2027-01-04'],
    C: ['2026-12-19', '2027-01-04'],
  },
  {
    name: 'Hiver',
    A: ['2027-02-13', '2027-03-01'],
    B: ['2027-02-20', '2027-03-08'],
    C: ['2027-02-06', '2027-02-22'],
  },
  {
    name: 'Printemps',
    A: ['2027-04-10', '2027-04-26'],
    B: ['2027-04-17', '2027-05-03'],
    C: ['2027-04-03', '2027-04-19'],
  },
  {
    name: 'Été',
    A: ['2027-07-03', '2027-09-01'],
    B: ['2027-07-03', '2027-09-01'],
    C: ['2027-07-03', '2027-09-01'],
  },
  {
    name: 'Toussaint',
    A: ['2027-10-23', '2027-11-08'],
    B: ['2027-10-23', '2027-11-08'],
    C: ['2027-10-23', '2027-11-08'],
  },
  {
    name: 'Noël',
    A: ['2027-12-18', '2028-01-03'],
    B: ['2027-12-18', '2028-01-03'],
    C: ['2027-12-18', '2028-01-03'],
  },
  {
    name: 'Hiver',
    A: ['2028-02-19', '2028-03-06'],
    B: ['2028-02-05', '2028-02-21'],
    C: ['2028-02-12', '2028-02-28'],
  },
  {
    name: 'Printemps',
    A: ['2028-04-22', '2028-05-09'],
    B: ['2028-04-08', '2028-04-24'],
    C: ['2028-04-15', '2028-05-02'],
  },
];

/** Nom de la période de vacances couvrant la date pour la zone, ou `null`. */
export function isSchoolHoliday(iso: IsoDate, zone: Zone): string | null {
  return SCHOOL_HOLIDAYS.find((h) => iso >= h[zone][0] && iso <= h[zone][1])?.name ?? null;
}
