import { describe, expect, it } from 'vitest';
import { isSchoolHoliday } from './vacances-scolaires.js';

describe('isSchoolHoliday', () => {
  it('détecte les vacances selon la zone (Perpignan = zone C)', () => {
    expect(isSchoolHoliday('2027-02-10', 'C')).toBe('Hiver');
    expect(isSchoolHoliday('2027-02-10', 'A')).toBeNull();
  });
  it('inclut les bornes', () => {
    expect(isSchoolHoliday('2026-12-19', 'C')).toBe('Noël');
    expect(isSchoolHoliday('2027-01-04', 'C')).toBe('Noël');
    expect(isSchoolHoliday('2027-01-05', 'C')).toBeNull();
  });
});
