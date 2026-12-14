/** Onglet « Réalisé » (js/05 `renderReel2026`) : semaine du tableur 2026, absences pour les cadres, bilan. */
import { describe, expect, it } from 'vitest';
import * as P from '../index.js';

const reel: P.DonneesReel = {
  ...P.REEL_VIDE,
  reelJours: {
    '2026-03-02': {
      p: 0,
      r: [
        [3, 'Bassil — S1', 0, 'Iade A 18H'],
        [1, 'Berges — S3', 2, 'Iade B'],
      ],
      x: { CA: ['Iade C'], AM: [], OFF: ['Iade D', 'Iade E'] },
    },
    '2026-03-03': { p: 0, r: [[2, 'Rizk — S4', 1, 'MAR 1']] },
    // autre tableau : ses colonnes ne comptent pas
    '2026-03-04': { p: 1, r: [[7, 'X', 0, 'Y']] },
    '2027-01-04': { p: 0, r: [[1, 'tableur 2027', 0, '']] },
  },
  colonnes: { '0': ['Jour', 'Salle 3', 'Salle 4', 'Salle 1'] },
  bilanChirurgiens: [
    ['TOURNE / BASSIL', 40, 4, 1],
    ['BERGES', 60, 6, 6],
  ],
};

describe('Réalisé', () => {
  it('semaine : colonnes du premier tableau, barres, absences des cadres seulement', () => {
    const s = P.semaineRealise(reel, '2026-03-02', true);
    expect([s.titre, s.premiere, s.derniere]).toEqual(['Semaine du 2 mars 2026', false, false]);
    expect(s.tableau!.colonnes).toEqual(['Salle 3', 'Salle 4', 'Salle 1']);
    const [lun, mar, mer] = s.tableau!.lignes;
    expect(lun!.libelle).toBe('lun. 2 mars');
    expect(lun!.cases).toEqual([
      { haut: 'Berges — S3', bas: 'Iade B', barre: 'non-tenu' },
      null,
      { haut: 'Bassil — S1', bas: 'Iade A 18H', barre: null },
    ]);
    expect(mar!.cases[1]).toEqual({ haut: 'Rizk — S4', bas: 'MAR 1', barre: 'en-partie' });
    expect(mer!.cases).toEqual([null, null, null]);
    expect(lun!.absences).toEqual([
      ['Repos', 'Iade D, Iade E'],
      ['Congé', 'Iade C'],
    ]);
    expect(P.semaineRealise(reel, '2026-03-02', false).tableau!.lignes[0]!.absences).toEqual([]);
  });

  it('semaines sans données, bornes et colonnes inconnues', () => {
    expect(P.semaineRealise(reel, '2026-03-09', true).tableau).toBeNull();
    // les jours du tableur 2027 ne s'affichent pas ici
    expect(P.semaineRealise(reel, '2027-01-04', true).tableau).toBeNull();
    expect(P.semaineRealise({ reel: reel.reel, reelJours: reel.reelJours }, '2026-03-02', true).tableau!.colonnes).toEqual(['·', '·', '·']); // prettier-ignore
    expect(P.lundiRealise('2026-03-04')).toBe('2026-03-02');
    expect(P.lundiRealise('2027-06-01')).toBe(P.REALISE_PREMIER);
    expect(P.lundiRealise('2025-06-01')).toBe(P.REALISE_PREMIER);
    expect(P.decalerSemaineRealise('2026-03-02', 1)).toBe('2026-03-09');
    expect(P.decalerSemaineRealise(P.REALISE_PREMIER, -1)).toBe(P.REALISE_PREMIER);
    expect(P.decalerSemaineRealise(P.REALISE_DERNIER, 1)).toBe(P.REALISE_DERNIER);
    const fin = P.semaineRealise(reel, P.REALISE_DERNIER, true);
    expect([fin.premiere, fin.derniere]).toEqual([false, true]);
    expect(P.semaineRealise(reel, P.REALISE_PREMIER, true).premiere).toBe(true);
  });

  it('bilan des chirurgiens, ligne Ensemble', () => {
    expect(P.bilanChirurgiensRealise(reel)).toEqual([
      { nom: 'Tourné / Bassil', prevus: 40, nonTenus: 4, barres: 1, pourcentage: '10 %', semaines: '5,2' },
      { nom: 'Berges', prevus: 60, nonTenus: 6, barres: 6, pourcentage: '10 %', semaines: '5,2' },
      { nom: 'Ensemble', prevus: 100, nonTenus: 10, barres: 7, pourcentage: '10 %', semaines: '5,2' },
    ]);
    expect(P.bilanChirurgiensRealise(P.REEL_VIDE)).toEqual([]);
    expect(P.nomChirurgienTableur('MARTINEZ-C')).toBe('Martinez-C');
  });

  it('import : colonnes et bilan du fichier 2026 gardés', () => {
    const j6 = {
      R26R: P.REEL_VIDE.reel,
      REEL26: { days: {}, cols: reel.colonnes, leave: reel.bilanChirurgiens },
    };
    const r = P.reelDepuisFichiers(j6);
    expect([r.colonnes, r.bilanChirurgiens]).toEqual([reel.colonnes, reel.bilanChirurgiens]);
    expect(Object.keys(P.reelDepuisFichiers({ R26R: P.REEL_VIDE.reel, REEL26: { days: {} } }))).toEqual(['reel', 'reelJours']); // prettier-ignore
  });
});
