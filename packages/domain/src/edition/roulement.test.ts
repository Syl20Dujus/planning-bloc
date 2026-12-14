/**
 * Ajustement du roulement (porté de `roulAdjCardHtml` / `volantCardHtml`) : mise en forme du bilan, à partir de la
 * sortie figée de l'ancien `roulSimulate` (caractérisation).
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as P from '../index.js';

const sim = JSON.parse(
  readFileSync(new URL('../planning/__fixtures__/planning-legacy.json', import.meta.url), 'utf8'),
).sorties.roulSim as ReturnType<typeof P.roulSimulate>;

describe('ajustement du roulement', () => {
  it('année du bilan : au plus tôt celle du début du roulement souple', () => {
    expect(P.anneeRoulement('2026-11-15')).toBe(2027);
    expect(P.anneeRoulement('2028-03-02')).toBe(2028);
  });

  it('comparaison souple / jours fixes, comme l’ancienne carte', () => {
    const b = P.bilanRoulement(sim);
    expect(b.annee).toBe(2027);
    expect(b.comparaison).toEqual([
      { libelle: 'Postes sans IADE', souple: '2', fixe: '2' },
      { libelle: "16H tenus jusqu'à 18 h (2 h sup.)", souple: '102 · 204h', fixe: '170 · 340h' },
      { libelle: 'Autres horaires à adapter', souple: '23', fixe: '71' },
      { libelle: 'Journées partagées (relève à 11 h 45)', souple: '68', fixe: '—' },
    ]);
  });

  it('volant par mois avec total, dates par priorité ; repère des congés', () => {
    const b = P.bilanRoulement(sim);
    expect(b.volant.map((l) => l.libelle)).toEqual([
      'Priorité 1 — poste sans IADE',
      'Heures de la priorité 1',
      'Priorité 2 — aucune marge',
      'Priorité 3 — seul un horaire court libre',
      'Hors volant (mer. à ven.) — postes sans IADE',
    ]);
    for (const l of b.volant) expect(l.valeurs).toHaveLength(13);
    const p2 = b.volant[2]!;
    expect(p2.valeurs[0]).toBe('8');
    expect(p2.valeurs[12]).toBe('91');
    expect(b.volant[0]!.valeurs.every((v) => v === '—')).toBe(true);
    expect(b.volant[4]!).toMatchObject({ alerte: true });
    // pas de priorité 1 dans le scénario : seules les priorités 2 et 3 ont des dates
    expect(b.dates.map((d) => d.priorite)).toEqual([2, 3]);
    expect(b.dates[0]!.mois[0]!.mois).toBe('Janv.');
    expect(b.dates[0]!.mois.reduce((s, m) => s + m.jours.length, 0)).toBe(91);
    expect(b.dates[0]!.mois[0]!.jours[0]).toMatch(/^(lun|mar) \d{2}\/01$/);
    // repère : 5 semaines de congés de l'équipe
    const heures = P.IADE_TEAM.reduce((s, p) => s + (p.contrat || 35) * 5, 0);
    expect(b.congesHeures).toBe(P.r2(heures));
    expect(b.congesEtp).toBe(P.r2(heures / 1607));
    expect(P.bilanRoulement(sim, [{ contrat: 0 }]).congesHeures).toBe(175);
  });

  it('heures de la priorité 1 au format heures', () => {
    const avecP1 = {
      ...sim,
      vol: {
        ...sim.vol,
        p1: ['2027-03-01'],
        months: sim.vol.months.map((m, i) => (i === 2 ? { ...m, p1: 1, h1: 9.75 } : m)),
      },
    };
    const b = P.bilanRoulement(avecP1);
    expect(b.volant[1]!.valeurs[2]).toBe('9h45');
    expect(b.dates[0]).toEqual({ priorite: 1, mois: [{ mois: 'Mars', jours: ['lun 01/03'] }] });
  });
});
