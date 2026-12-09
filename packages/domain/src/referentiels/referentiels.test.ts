import { describe, expect, it } from 'vitest';
import { PLANNING, E } from './gabarit.js';
import { ROOMS } from './salles.js';
import { applyIadeReferenceData, IADE_SEMAINE_IMPAIRE, IADE_SEMAINE_PAIRE, roulement } from './equipes.js';
import { durToHours, fmtHours } from './horaires.js';
import { CHIRURGIENS, chirNamesLive, findChirBySubstring, specialtyOfCell } from './specialites.js';
import { knownPersonName, personColor } from './personnes.js';
import { MAR_SKILLS_MATRIX, SECTOR_SKILLS, SKILLS_MATRIX } from './competences.js';

describe('gabarit', () => {
  it('chaque demi-journée couvre toutes les salles', () => {
    for (const par of Object.values(PLANNING))
      for (const jour of Object.values(par))
        for (const demi of Object.values(jour)) expect(Object.keys(demi)).toEqual(ROOMS.map((r) => r.id));
  });
  it('est figé', () => {
    expect(Object.isFrozen(PLANNING.paire.lundi.matin)).toBe(true);
    expect(Object.isFrozen(E)).toBe(true);
  });
});

describe('roulement', () => {
  it('choisit la table selon la parité', () => {
    expect(roulement('paire')).toBe(IADE_SEMAINE_PAIRE);
    expect(roulement('impaire')).toBe(IADE_SEMAINE_IMPAIRE);
  });
  it('les semaines paires ne diffèrent que pour 5 personnes', () => {
    const diff = Object.keys(IADE_SEMAINE_IMPAIRE).filter(
      (n) => JSON.stringify(IADE_SEMAINE_IMPAIRE[n]) !== JSON.stringify(IADE_SEMAINE_PAIRE[n]),
    );
    expect(diff).toHaveLength(5);
  });
});

describe('applyIadeReferenceData', () => {
  const base = { name: 'Nadia', pct: 100, contrat: 35, repos: [], rule: '' } as const;
  it('remplace une ancienne date d’exemple, garde une date saisie à la main', () => {
    expect(applyIadeReferenceData({ ...base, dateEntree: '2014-10-05' }).dateEntree).toBe('2014-01-01');
    expect(applyIadeReferenceData({ ...base, dateEntree: '2019-03-01' }).dateEntree).toBe('2019-03-01');
    expect(applyIadeReferenceData({ ...base, name: 'Inconnu' }).dateEntree).toBe('');
  });
  it('recalcule contrat et quotité', () => {
    const p = applyIadeReferenceData(base);
    expect([p.contrat, p.pct]).toEqual([30.75, 87.9]);
    expect(applyIadeReferenceData({ ...base, name: 'Inconnu' }).pct).toBe(100);
  });
  it('donne le rôle de cadre seulement à un simple lecteur', () => {
    const s = { ...base, name: 'Sylvain' };
    expect(applyIadeReferenceData(s).mode).toBe('editeur_iade1');
    expect(applyIadeReferenceData({ ...s, mode: 'editeur_bloc' }).mode).toBe('editeur_bloc');
    expect(applyIadeReferenceData({ ...base, name: 'Jean Yves' }).identifiant).toBe('jean.yves');
  });
});

describe('fonctions', () => {
  it('durToHours / fmtHours', () => {
    expect(durToHours(null)).toBe(0);
    expect(fmtHours(-0)).toBe('0h');
  });
  it('prennent une liste courante en paramètre', () => {
    const liste = [...CHIRURGIENS, { name: 'Nouveau', specialty: 'orl' } as const];
    expect(findChirBySubstring('Dr NOUVEAU', liste)?.specialty).toBe('orl');
    expect(findChirBySubstring('Dr NOUVEAU')).toBeNull();
    expect(specialtyOfCell('s9', 'Nouveau', liste)).toBe('orl');
    expect(chirNamesLive(liste)).toContain('Nouveau');
    expect(knownPersonName('Dr X', ['X'])).toBe('X');
    expect(knownPersonName(null)).toBeNull();
    expect(personColor(undefined)).toBe('#5C6E6C');
  });
});

describe('compétences', () => {
  it('une colonne par secteur', () => {
    for (const m of [SKILLS_MATRIX, MAR_SKILLS_MATRIX])
      for (const ligne of Object.values(m)) expect(ligne).toHaveLength(SECTOR_SKILLS.length);
  });
  it('la nouvelle IADE a une copie des habilitations de Carol', () => {
    expect(SKILLS_MATRIX['Nouvelle IADE']).toEqual(SKILLS_MATRIX['Carol']);
    expect(SKILLS_MATRIX['Nouvelle IADE']).not.toBe(SKILLS_MATRIX['Carol']);
  });
});
