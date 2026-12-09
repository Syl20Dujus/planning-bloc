/**
 * Tests de caractérisation : le port doit produire exactement les mêmes données et résultats que l'ancien
 * js/01-donnees.js. La fixture est générée en exécutant l'ancien fichier (tools/caracterisation/donnees-legacy.mjs).
 */
import { describe, expect, it } from 'vitest';
import legacy from './__fixtures__/donnees-legacy.json';
import * as ref from '../index.js';

const plain = (v: unknown): unknown => JSON.parse(JSON.stringify(v));

describe('données identiques à l’ancienne appli', () => {
  const constantes = [
    'ROOMS',
    'PLANNING',
    'JOURS',
    'JOUR_LABELS',
    'JOURS_7',
    'JOUR_LABELS_FULL',
    'HORAIRES',
    'SPECIALTIES',
    'PERSON_COLOR_PALETTE',
    'CHIRURGIENS',
    'CLOSED_LABEL',
    'ORTHO_ROOM_IDS',
    'DIGESTIF_ROOM_IDS',
    'IADE_TEAM',
    'IADE_SEMAINE_IMPAIRE',
    'IADE_SEMAINE_PAIRE',
    'ROUL_ADJ_START',
    'IADE_ENTREE_EXEMPLE',
    'IADE_ENTREE_ANCIENNES',
    'IADE_CONTRATS',
    'IADE_CADRES',
    'ANCIENNETE_THRESHOLDS_PRIME',
    'ANCIENNETE_THRESHOLDS_CONGE',
    'SECTOR_SKILLS',
    'SKILLS_MATRIX',
    'MAR_SKILLS_MATRIX',
    'MODE_LABELS',
    'IADE_NAMES',
    'IADE_GENERIC',
    'MAR_GENERIC',
    'MAR_NAMES_BASE',
    'MAR_TEAM',
    'MAR_NAMES',
    'EQUIPE_BLOC',
    'NON_ABSENCE_TYPES',
    'IADE_GROUP_LABELS',
    'IADE_REQ_TYPES',
    'MAR_REQ_TYPES',
    'FAMILIAL_DURATIONS',
  ] as const;

  it.each(constantes)('%s', (nom) => {
    expect(plain(ref[nom])).toEqual(legacy[nom]);
  });
});

describe('fonctions identiques à l’ancienne appli', () => {
  const s = legacy.sondes;

  it('personColor', () => {
    for (const [n, c] of s.personColor) expect(ref.personColor(n)).toBe(c);
  });
  it('knownPersonName', () => {
    for (const [t, n] of s.knownPersonName) expect(ref.knownPersonName(t)).toBe(n);
  });
  it('findChirBySubstring', () => {
    for (const [t, n] of s.findChirBySubstring) expect(ref.findChirBySubstring(t)?.name ?? null).toBe(n);
  });
  it('specialtyOfCell', () => {
    for (const [r, c, sp] of s.specialtyOfCell) expect(ref.specialtyOfCell(r as string, c)).toBe(sp);
  });
  it('isClosedLabel', () => {
    for (const [t, b] of s.isClosedLabel) expect(ref.isClosedLabel(t as string)).toBe(b);
  });
  it('chirNamesLive', () => {
    expect(ref.chirNamesLive()).toEqual(s.chirNamesLive);
  });
  it('horaireInfo', () => {
    for (const [c, h] of s.horaireInfo) expect(plain(ref.horaireInfo(c as string))).toEqual(h);
  });
  it('durToHours', () => {
    for (const [d, h] of s.durToHours) expect(ref.durToHours(d as string)).toBe(h);
  });
  it('fmtHours', () => {
    for (const [h, t] of s.fmtHours) expect(ref.fmtHours(h as number)).toBe(t);
  });
  it('specialtyById', () => {
    for (const [id, sp] of s.specialtyById) expect(ref.specialtyById(id as string) ?? null).toEqual(sp);
  });
});
