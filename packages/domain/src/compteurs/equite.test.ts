/** Tableau d'équité des heures hors roulement (étape 7c), sur un planning simulé. */
import { describe, expect, it } from 'vitest';
import * as P from '../index.js';

const iade = (name: string, contrat: number): P.Iade => ({
  name,
  pct: Math.round((contrat / 35) * 1000) / 10,
  contrat,
  repos: [],
  rule: '',
  mode: 'lecteur_iade',
  identifiant: name.toLowerCase(),
  dateEntree: '',
});

/** Jours programmés à la main un jour de repos (journée 18H), par personne. */
function planning(jours: Record<string, readonly string[]>): P.PlanningEquite {
  const overrides = Object.entries(jours).flatMap(([staff, isos]) =>
    isos.map((effectiveFrom) => ({ once: true, staff, effectiveFrom })),
  );
  return {
    etat: { overrides } as unknown as P.EtatPlanning,
    issueDayIndex: (iso: string) =>
      Object.fromEntries(
        Object.entries(jours)
          .filter(([, isos]) => isos.includes(iso))
          .map(([n]) => [n, { m: true, a: true, rm: { matin: ['S1'], apresmidi: ['S1'] } }]),
      ),
    getOnLeaveAtDate: () => null,
    iadeCode: () => null,
    iadeWeekUnplaced: () => ({ flexPlaced: 0 }),
  } as unknown as P.PlanningEquite;
}

describe('équité des heures hors roulement', () => {
  it('12 mois glissants, rapporté à la quotité, écarts au-delà de 20 % signalés', () => {
    const t = P.equiteHorsRoulement(
      planning({
        // Lundis ouvrés : le 2025-12-15 sort de la période (du 2025-12-16 au 2026-12-15)
        A: ['2025-12-15', '2026-03-02', '2026-03-09'],
        B: ['2026-03-02'],
        C: ['2026-03-02', '2026-03-09', '2026-03-16'],
      }),
      [iade('A', 35), iade('B', 17.5), iade('C', 35), iade('D', 35), iade('Z', 0)],
      '2026-12-15',
    );
    expect(t).toMatchObject({ du: '2025-12-16', au: '2026-12-15', seuil: 0.2 });
    const h = P.r2(P.durToHours(P.HORAIRES.find((x) => x.code === '18H')!.dur));
    const ligne = (n: string) => t.lignes.find((l) => l.name === n)!;
    expect(ligne('A')).toMatchObject({ quotite: 1, jours: 2, heures: P.r2(2 * h) });
    // B : un jour à mi-temps vaut deux jours d'un temps plein
    expect(ligne('B')).toMatchObject({ quotite: 0.5, jours: 1, heuresTempsPlein: P.r2(2 * h) });
    expect(t.moyenne).toBe(P.r2((2 * h + 2 * h + 3 * h + 0) / 4));
    expect(t.lignes.map((l) => l.name)).toEqual(['C', 'A', 'B', 'D']);
    expect(ligne('C').signale).toBe(true);
    expect(ligne('A').signale).toBe(false);
    expect(ligne('D')).toMatchObject({ ecart: -1, signale: true });
    expect(t.lignes.some((l) => l.name === 'Z')).toBe(false);
  });

  it('personne hors roulement : pas d’écart ; fin de mois ramenée au dernier jour', () => {
    const t = P.equiteHorsRoulement(planning({}), [iade('A', 35)], '2026-03-31', {
      ...P.PARAMETRES_COMPTEURS,
      equiteMois: 1,
    });
    expect(t.du).toBe('2026-03-01');
    expect(t.lignes[0]).toMatchObject({ heures: 0, ecart: null, signale: false });
    expect(P.equiteHorsRoulement(planning({}), [], '2026-03-31').moyenne).toBe(0);
  });
});
