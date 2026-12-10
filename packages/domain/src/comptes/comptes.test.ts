import { describe, expect, it } from 'vitest';
import legacy from './__fixtures__/comptes-legacy.json';
import { IADE_TEAM, MAR_TEAM, MODE_LABELS, type Mode } from '../referentiels/equipes.js';
import { comptesDeReference } from './reference.js';
import {
  CATEGORIES,
  EMPREINTES_DEMO,
  MODE_PAR_DEFAUT,
  MODES_PAR_CATEGORIE,
  categorieDuMode,
  empreinteHeriteeAcceptee,
  estEditeur,
  modeAutorise,
  motDePasseTemporaire,
  peutRetirer,
} from './droits.js';

const MODES = Object.keys(MODE_LABELS) as Mode[];

describe('modes et catégories', () => {
  it('chaque mode appartient à exactement une catégorie', () => {
    const tous = CATEGORIES.flatMap((c) => MODES_PAR_CATEGORIE[c]);
    expect([...tous].sort()).toEqual([...MODES].sort());
    for (const m of MODES) expect(modeAutorise(categorieDuMode(m), m)).toBe(true);
  });
  it('catégorie d’un mode', () => {
    expect(categorieDuMode('editeur_iade2')).toBe('iade');
    expect(categorieDuMode('lecteur_mar')).toBe('mar');
    expect(categorieDuMode('editeur_bloc')).toBe('bloc');
  });
  it('un mode d’une autre équipe est refusé', () => {
    expect(modeAutorise('iade', 'editeur_mar')).toBe(false);
    expect(modeAutorise('bloc', 'lecteur_iade')).toBe(false);
  });
  it('mode par défaut = lecteur de l’équipe', () => {
    for (const c of CATEGORIES) {
      expect(modeAutorise(c, MODE_PAR_DEFAUT[c])).toBe(true);
      expect(estEditeur(MODE_PAR_DEFAUT[c])).toBe(false);
    }
  });
  it('éditeur = mode commençant par « editeur »', () => {
    expect(MODES.filter(estEditeur).sort()).toEqual([
      'editeur_bloc',
      'editeur_iade1',
      'editeur_iade2',
      'editeur_mar',
    ]);
  });
});

describe('retrait', () => {
  it('le MAR remplaçant ne se retire pas', () => {
    expect(peutRetirer('MAR Remplaçant')).toBe(false);
    expect(peutRetirer('Nadia')).toBe(true);
  });
});

describe('mot de passe temporaire (caractérisation de genTempPassword)', () => {
  it.each(legacy.genTempPassword as [number[], string][])('%j → %s', (tirage, attendu) => {
    expect(motDePasseTemporaire(Uint32Array.from(tirage))).toBe(attendu);
  });
  it('exige 8 valeurs aléatoires', () => {
    expect(() => motDePasseTemporaire([1, 2, 3])).toThrow(RangeError);
  });
});

describe('empreintes héritées', () => {
  it('les empreintes de démonstration sont celles de l’ancienne appli', () => {
    expect(EMPREINTES_DEMO).toEqual([legacy.DEMO_PW_HASH, legacy.ACCES_DEMO_HASH]);
  });
  it('acceptées seulement si SHA-256 hex et hors démonstration', () => {
    const autre = (legacy.hashPassword as [string, string][]).find(([pw]) => pw === 'é à ç')?.[1] ?? '';
    expect(empreinteHeriteeAcceptee(autre)).toBe(true);
    expect(empreinteHeriteeAcceptee(legacy.DEMO_PW_HASH)).toBe(false);
    expect(empreinteHeriteeAcceptee(legacy.ACCES_DEMO_HASH)).toBe(false);
    expect(empreinteHeriteeAcceptee('$argon2id$v=19$…')).toBe(false);
    expect(empreinteHeriteeAcceptee(autre.toUpperCase())).toBe(false);
  });
});

describe('comptes de référence', () => {
  const comptes = comptesDeReference();
  it('reprend les équipes IADE, MAR et bloc', () => {
    expect(comptes.filter((c) => c.categorie === 'iade').map((c) => c.nom)).toEqual(
      IADE_TEAM.map((p) => p.name),
    );
    expect(comptes.filter((c) => c.categorie === 'mar')).toHaveLength(MAR_TEAM.length);
    expect(comptes.find((c) => c.categorie === 'bloc')).toMatchObject({
      identifiant: 'cadre.bloc',
      mode: 'editeur_bloc',
    });
  });
  it('identifiants uniques, en minuscules, modes cohérents avec l’équipe', () => {
    const ids = comptes.map((c) => c.identifiant);
    expect(new Set(ids).size).toBe(ids.length);
    for (const c of comptes) {
      expect(c.identifiant).toBe(c.identifiant.toLowerCase());
      expect(modeAutorise(c.categorie, c.mode)).toBe(true);
    }
  });
  it('ne contient aucune coordonnée personnelle', () => {
    expect(JSON.stringify(comptes)).not.toMatch(/@|\d{2}[ .]?\d{2}[ .]?\d{2}[ .]?\d{2}/);
  });
});
