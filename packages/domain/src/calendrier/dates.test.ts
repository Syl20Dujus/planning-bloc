import { describe, expect, it } from 'vitest';
import {
  calDays,
  dayKeyFromDate,
  formatDateFr,
  isoShift,
  isoWeekKey,
  isoWeekNumber,
  mondayIsoOf,
  monthBounds,
  parityFromDate,
  parseIsoDate,
  toIso,
} from './dates.js';

describe('parseIsoDate / toIso', () => {
  it('fait un aller-retour sans perte', () => {
    for (const iso of ['2026-01-01', '2026-02-28', '2028-02-29', '2027-12-31']) {
      expect(toIso(parseIsoDate(iso))).toBe(iso);
    }
  });
  it('rejette un format invalide', () => {
    expect(() => parseIsoDate('01/02/2026')).toThrow(/invalide/);
  });
});

describe('isoWeekNumber / parityFromDate', () => {
  it.each([
    ['2026-01-01', 1],
    ['2026-12-28', 53],
    ['2027-01-01', 53],
    ['2027-01-04', 1],
    ['2026-06-15', 25],
  ])('%s → semaine %i', (iso, n) => {
    expect(isoWeekNumber(parseIsoDate(iso))).toBe(n);
  });
  it('alterne paire / impaire chaque semaine', () => {
    expect(parityFromDate(parseIsoDate('2026-06-15'))).toBe('impaire');
    expect(parityFromDate(parseIsoDate('2026-06-22'))).toBe('paire');
  });
});

describe('dayKeyFromDate', () => {
  it('renvoie le jour ouvré, null le week-end', () => {
    expect(dayKeyFromDate(parseIsoDate('2026-12-07'))).toBe('lundi');
    expect(dayKeyFromDate(parseIsoDate('2026-12-11'))).toBe('vendredi');
    expect(dayKeyFromDate(parseIsoDate('2026-12-12'))).toBeNull();
    expect(dayKeyFromDate(parseIsoDate('2026-12-13'))).toBeNull();
  });
});

describe('opérations sur dates', () => {
  it('isoShift traverse les mois et années', () => {
    expect(isoShift('2026-12-31', 1)).toBe('2027-01-01');
    expect(isoShift('2027-03-01', -1)).toBe('2027-02-28');
  });
  it('mondayIsoOf', () => {
    expect(mondayIsoOf('2026-12-09')).toBe('2026-12-07');
    expect(mondayIsoOf('2026-12-13')).toBe('2026-12-07');
    expect(mondayIsoOf('2026-12-07')).toBe('2026-12-07');
  });
  it('calDays inclut les deux bornes, y compris au changement d’heure', () => {
    expect(calDays('2026-12-07', '2026-12-07')).toBe(1);
    expect(calDays('2027-03-27', '2027-04-02')).toBe(7);
  });
  it('monthBounds', () => {
    expect(monthBounds(2028, 1)).toMatchObject({ si: '2028-02-01', ei: '2028-02-29' });
  });
  it('isoWeekKey conserve le comportement historique (année civile)', () => {
    expect(isoWeekKey('2027-01-01')).toBe('2027-S53');
  });
  it('formatDateFr', () => {
    expect(formatDateFr('2026-12-09')).toBe('09/12/2026');
    expect(formatDateFr(null)).toBe('');
  });
});
