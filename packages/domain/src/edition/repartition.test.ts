/** Carte de la répartition automatique (portée de `autoIadeCardHtml`) : assemblage des calculs du moteur. */
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import * as P from '../index.js';

const S = JSON.parse(
  readFileSync(new URL('../planning/__fixtures__/planning-legacy.json', import.meta.url), 'utf8'),
).scenario;
const fusion = P.reelFusion2027(S.j6.R26R, S.j6.REEL26.days, S.j7);
let pl: P.Planning;
beforeAll(() => {
  pl = P.creerPlanning({
    overrides: S.OVERRIDES,
    exchanges: S.EXCHANGES ?? [],
    leaveRequests: S.LEAVE_REQUESTS,
    souhaits: S.SOUHAITS,
    chirVacances: S.CHIR_VACANCES,
    marExtra: {},
    reel: fusion.reel,
    reelJours: fusion.jours,
    ficheCorrections: S.PAIE_FICHE,
  });
});

describe('carte de la répartition automatique', () => {
  it('avant le début de la répartition automatique : la date de début', () => {
    expect(P.carteRepartition(pl, '2026-12-30')).toEqual({ kind: 'avant', debut: P.AUTO_IADE_START });
  });

  it('semaine : bilan du moteur, trimestre limité aux spécialités travaillées', () => {
    const c = P.carteRepartition(pl, '2027-01-20');
    if (c.kind !== 'semaine') throw new Error('semaine attendue');
    expect(c.lundi).toBe('2027-01-18');
    expect(c.alertes).toEqual(pl.autoIadeWeekIssues('2027-01-18'));
    const stats = pl.autoIadeStats('2027-01-01', '2027-03-31');
    expect(c.trimestre!.label).toBe('T1 2027');
    expect(c.trimestre!.colonnes.length).toBeGreaterThan(0);
    for (const sp of c.trimestre!.colonnes)
      expect(P.IADE_TEAM.some((p) => (stats[p.name]?.[sp.id] ?? 0) > 0)).toBe(true);
    expect(c.trimestre!.lignes.map((l) => l.name)).toEqual(P.IADE_TEAM.map((p) => p.name));
    for (const v of c.volant) expect(pl.volantDay(v.iso)!.prio).toBe(v.priorite);
  });

  it('volant du lundi et du mardi, par priorité ; sans jours en salle, pas de tableau', () => {
    const prio: Record<string, number> = { '2027-01-18': 1, '2027-01-19': 3 };
    const faux = {
      autoIadeWeekIssues: () => [],
      autoIadeStats: () => ({}),
      volantDay: (iso: string) => ({ prio: prio[iso] ?? 0 }),
    } as unknown as P.Planning;
    expect(P.carteRepartition(faux, '2027-01-22')).toEqual({
      kind: 'semaine',
      lundi: '2027-01-18',
      alertes: [],
      volant: [
        { iso: '2027-01-18', priorite: 1, texte: 'lun 18/01 (poste sans IADE)' },
        { iso: '2027-01-19', priorite: 3, texte: 'mar 19/01 (seul un horaire court est libre)' },
      ],
      trimestre: null,
    });
    const sansVolant = { ...faux, volantDay: () => null } as unknown as P.Planning;
    expect(P.carteRepartition(sansVolant, '2027-01-22')).toMatchObject({ volant: [] });
  });
});
