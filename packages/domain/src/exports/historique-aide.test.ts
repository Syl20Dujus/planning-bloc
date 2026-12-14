/**
 * Étape 6d : historique des modifications (js/13, catégories et filtres selon le mode) et tutoriel (js/14 : visites,
 * mini-guides, astuces, progression).
 */
import { describe, expect, it } from 'vitest';
import * as P from '../index.js';

const entree = (id: number, cat: string, ts: string) => ({
  id,
  cat,
  ts,
  role: 'Cadre IADE 1',
  text: `#${id}`,
});

describe('historique : js/13', () => {
  it('catégories et filtres selon le mode', () => {
    expect(P.categoriesHistorique('editeur_iade1')).toEqual(['chir', 'general', 'iade']);
    expect(P.categoriesHistorique('editeur_mar')).toEqual(['chir', 'general', 'mar']);
    expect(P.categoriesHistorique('editeur_bloc')).toEqual(['chir', 'general']);
    expect(P.filtresHistorique('editeur_iade2').map((f) => f[0])).toEqual(['tout', 'iade', 'chir']);
    expect(P.filtresHistorique('editeur_mar').map((f) => f[1])).toEqual(['Tout', 'MAR', 'Chirurgiens']);
    expect(P.filtreHistorique('editeur_bloc', 'iade')).toBe('tout');
    expect(P.filtreHistorique('editeur_mar', 'mar')).toBe('mar');
    expect(P.filtreHistorique('editeur_mar', undefined)).toBe('tout');
  });
  it('entrées visibles, triées, limitées', () => {
    const e = [
      entree(1, 'iade', '2026-12-10T08:00:00Z'),
      entree(2, 'mar', '2026-12-11T08:00:00Z'),
      entree(3, 'chir', '2026-12-12T08:00:00Z'),
      entree(4, 'general', '2026-12-12T08:00:00Z'),
    ];
    expect(P.historiqueVisible(e, 'editeur_iade1', 'tout').map((x) => x.id)).toEqual([3, 4, 1]);
    expect(P.historiqueVisible(e, 'editeur_iade1', 'iade').map((x) => x.id)).toEqual([1]);
    expect(P.historiqueVisible(e, 'editeur_bloc', 'iade').map((x) => x.id)).toEqual([3, 4]);
    const beaucoup = Array.from({ length: 250 }, (_, i) =>
      entree(i, 'chir', `2026-01-01T00:00:${String(i % 60).padStart(2, '0')}Z`),
    );
    expect(P.historiqueVisible(beaucoup, 'editeur_bloc', 'chir')).toHaveLength(P.LIMITE_HISTORIQUE);
  });
  it('regroupement par jour, heure, horodatage SQLite', () => {
    const g = P.regrouperParJour([
      entree(1, 'chir', '2026-12-12T15:00:00'),
      entree(2, 'chir', '2026-12-12T09:00:00'),
      entree(3, 'chir', '2026-12-10T09:00:00'),
    ]);
    expect(g.map((x) => [x.jour, x.entrees.length])).toEqual([
      ['samedi 12 décembre', 2],
      ['jeudi 10 décembre', 1],
    ]);
    expect(P.heureHistorique('2026-12-12T09:05:00')).toBe('09:05');
    expect(P.horodatageIso('2026-12-12 16:33:50')).toBe('2026-12-12T16:33:50Z');
    expect(P.horodatageIso('2026-12-12T16:33:50.000Z')).toBe('2026-12-12T16:33:50.000Z');
  });
});

describe('aide : js/14', () => {
  it('visite de bienvenue et guides de chaque mode', () => {
    expect(P.visiteAccueil('lecteur_iade')).toBe('welcome_lecteur_iade');
    expect(P.visiteAccueil('editeur_iade2')).toBe('welcome_editeur_iade');
    expect(P.visiteAccueil('lecteur_bloc')).toBeNull();
    expect(P.visitesDuMode('editeur_bloc').map((v) => v.id)).toEqual(['welcome_editeur_bloc', 'g_chir']);
    expect(P.visitesDuMode('lecteur_mar').map((v) => v.id)).toEqual([
      'welcome_lecteur_mar',
      'g_echange',
      'g_demande',
      'g_souhait',
      'g_vacations',
    ]);
    for (const v of P.VISITES) expect(v.steps.length).toBeLessThanOrEqual(5);
  });
  it('étapes sautées quand l’onglet est masqué', () => {
    const v = P.VISITES.find((x) => x.id === 'welcome_editeur_iade')!;
    expect(P.etapesVisibles(v, P.ongletsVisibles('editeur_iade1'))).toHaveLength(5);
    expect(P.etapesVisibles(v, ['bloc']).map((s) => s.title)).toEqual([
      'Bienvenue, cadre IADE',
      'Affecter en salle',
    ]);
  });
  it('progression : visites terminées, astuces lues', () => {
    let p = P.lireProgression(null);
    expect(P.visiteAuto(p, 'lecteur_iade')).toBe('welcome_lecteur_iade');
    expect(P.visiteAuto(p, 'lecteur_bloc')).toBeNull();
    p = P.visiteTerminee(p, 'welcome_lecteur_iade');
    expect(P.visiteTerminee(p, 'welcome_lecteur_iade')).toBe(p);
    expect(P.visiteAuto(p, 'lecteur_iade')).toBeNull();
    expect(P.astuceAAfficher(p, 'bloc', false)).toMatch(/Matin \/ Après-midi/);
    expect(P.astuceAAfficher(p, 'bloc', true)).toBeNull();
    p = P.astuceLue(p, 'bloc');
    expect(P.astuceLue(p, 'bloc')).toBe(p);
    expect(P.astuceAAfficher(p, 'bloc', false)).toBeNull();
    expect(P.lireProgression({ done: ['a', 3], tips: 'x' })).toEqual({ done: ['a'], tips: [] });
    expect(P.lireProgression(JSON.parse(JSON.stringify(p)))).toEqual(p);
  });
});
