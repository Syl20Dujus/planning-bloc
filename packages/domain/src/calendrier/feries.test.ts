import { describe, expect, it } from 'vitest';
import { easterDate, ferieName, feriesOfYear } from './feries.js';
import { toIso } from './dates.js';

describe('easterDate', () => {
  it.each([
    [2026, '2026-04-05'],
    [2027, '2027-03-28'],
    [2028, '2028-04-16'],
  ])('Pâques %i = %s', (y, iso) => {
    expect(toIso(easterDate(y))).toBe(iso);
  });
});

describe('feriesOfYear', () => {
  it('contient les 11 fériés métropolitains', () => {
    const f = feriesOfYear(2027);
    expect(Object.keys(f)).toHaveLength(11);
    expect(f['2027-03-29']).toBe('Lundi de Pâques');
    expect(f['2027-05-06']).toBe('Ascension');
    expect(f['2027-05-17']).toBe('Lundi de Pentecôte');
  });
  it('est mis en cache et non modifiable', () => {
    const f = feriesOfYear(2026);
    expect(feriesOfYear(2026)).toBe(f);
    expect(Object.isFrozen(f)).toBe(true);
  });
});

describe('ferieName', () => {
  it('renvoie le nom ou null', () => {
    expect(ferieName('2026-12-25')).toBe('Noël');
    expect(ferieName('2026-12-24')).toBeNull();
  });
});
