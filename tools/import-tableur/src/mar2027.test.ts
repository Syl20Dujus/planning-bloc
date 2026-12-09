import { describe, expect, it } from 'vitest';
import { classeurMemoire } from './classeur.js';
import { convertirMar2027, nom } from './mar2027.js';

describe('nom', () => {
  it.each([
    ['Wolter', 'Wolter'],
    ['wolter', 'Wolter'],
    ['Wolterr', 'Wolter'],
    ['Tartaglia (matin)', 'Tartaglia'],
    ['Tartaglia (matin', 'Tartaglia'],
    ['Dupont', 'Dupont'],
    ['Wolter / Landi', ''],
    ['iade', ''],
    ['', ''],
  ])('%s → %s', (v, attendu) => {
    expect(nom(v)).toBe(attendu);
  });
  it('ignore ce qui n’est pas du texte', () => {
    expect(nom(3)).toBe('');
    expect(nom(null)).toBe('');
  });
});

describe('convertirMar2027', () => {
  const vide = {
    astreinteOp: '',
    astreinte2: '',
    coroCs: '',
    csCoro: '',
    csApresMidi: '',
    csJournee: '',
    off: [],
  };
  const wb = classeurMemoire({
    'Janvier 2027': [
      ['PLANNING MAR'],
      ['Date', 'Astreinte', 'Astreinte II', 'coro-cs', 'OFF', 'OFF', 'Salle 3', null, 'cs-J'],
      ['4', 'Wolter', 'wolterr', 'Tartaglia (matin)', 'Bianca', 'bianca', 'IADE'],
      ['5/02', 'Dupont'],
      [null, 'Landi'],
      ['Total', 'Landi'],
      [6, null, null, null, null, null, null, null, 'Guinot'],
    ],
  });

  it('range les vacations par jour', () => {
    const { sortie, inconnus } = convertirMar2027(wb, 'Planning MAR 2027 (07/12/2026)');
    expect(sortie).toEqual({
      src: 'Planning MAR 2027 (07/12/2026)',
      d: {
        '2027-01-04': {
          ...vide,
          astreinteOp: 'Wolter',
          astreinte2: 'Wolter',
          coroCs: 'Tartaglia',
          off: ['Bianca'],
        },
        '2027-02-05': { ...vide, astreinteOp: 'Dupont' },
        '2027-01-06': { ...vide, csJournee: 'Guinot' },
      },
    });
    expect(inconnus).toEqual(['Dupont']);
  });
  it('source par défaut', () => {
    expect(convertirMar2027(wb).sortie.src).toBe('Planning MAR 2027');
  });
  it('refuse un onglet ou une date invalide', () => {
    expect(() => convertirMar2027(classeurMemoire({ Notes: [] }))).toThrow('Onglet inattendu');
    expect(() => convertirMar2027(classeurMemoire({ 'Février 2027': [[], [], ['30']] }))).toThrow(
      'Date invalide',
    );
    expect(() => convertirMar2027(classeurMemoire({ 'Bilan 2027': [[], [], ['3']] }))).toThrow(
      'Date invalide',
    );
  });
});
