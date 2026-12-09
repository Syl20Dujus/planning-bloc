import { describe, expect, it } from 'vitest';
import { getCloseMatches, ratio } from './difflib.js';
import { capitalize, isUpper, plain, pyEscape, pyG, pyStr, sp, truthy } from './texte.js';

describe('équivalents Python', () => {
  it('str()', () => {
    expect(pyStr(null)).toBe('None');
    expect(pyStr(true)).toBe('True');
    expect(pyStr(false)).toBe('False');
    expect(pyStr(5)).toBe('5');
    expect(pyStr(new Date(Date.UTC(2027, 0, 4, 7, 5)))).toBe('2027-01-04 07:05:00');
  });
  it('valeur vraie', () => {
    expect([null, '', 0, false, 'x', 1].map(truthy)).toEqual([false, false, false, false, true, true]);
  });
  it('plain / sp', () => {
    expect(plain('Raphaël · Sébastien')).toBe('RAPHAEL  SEBASTIEN');
    expect(plain(null)).toBe('NONE');
    const insecable = String.fromCharCode(0xa0);
    expect(sp(`  a \n b${insecable} `)).toBe('a b');
    expect(sp(0)).toBe('');
  });
  it('capitalize / isupper', () => {
    expect(capitalize('bERGES')).toBe('Berges');
    expect([isUpper('ABC'), isUpper('Abc'), isUpper('12'), isUpper('A1')]).toEqual([
      true,
      false,
      false,
      true,
    ]);
  });
  it('re.escape et %g', () => {
    expect(pyEscape('JEAN-YVES DR.')).toBe('JEAN\\-YVES\\ DR\\.');
    expect([pyG(2), pyG(1.5), pyG(0.25)]).toEqual(['2', '1.5', '0.25']);
  });
});

describe('difflib', () => {
  it('ratio (exemple de la documentation Python)', () => {
    expect(ratio('abcd', 'bcde')).toBe(0.75);
    expect(ratio('', '')).toBe(1);
  });
  it('get_close_matches (exemple de la documentation Python)', () => {
    expect(getCloseMatches('appel', ['ape', 'apple', 'peach', 'puppy'])).toEqual(['apple', 'ape']);
  });
  it('à score égal, garde la chaîne la plus grande (heapq.nlargest sur des tuples)', () => {
    expect(getCloseMatches('abc', ['abd', 'abe'], 1, 0.5)).toEqual(['abe']);
    expect(getCloseMatches('abc', ['abe', 'abd'], 2, 0.5)).toEqual(['abe', 'abd']);
  });
});
