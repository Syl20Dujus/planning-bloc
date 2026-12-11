/** Étape 5b : édition des plannings (gabarit, menus d'affectation, cases datées, suivi). */
import { describe, expect, it } from 'vitest';
import {
  AffectationImpossible,
  CLOSED_LABEL,
  DONNEES_VIDES,
  ETAT_VIDE,
  etatDepuisDonnees,
  IADE_TEAM,
  PLANNING,
  VALEUR_SALLE_FERMEE,
  affecterCase,
  caseGabarit,
  cleGabarit,
  conformiteJour,
  creerPlanning,
  enAttente,
  estPosteIade,
  flagsText,
  gabaritEffectif,
  lignesEquipeIade,
  menuAffectation,
  menuChirurgien,
  menuPersonnelGabarit,
  modificationsTriees,
  modifierCaseGabarit,
  parityFromDate,
  parseIsoDate,
  presenceIade,
  prochainIdModification,
  programmer,
  supprimerModification,
  tableauCompetences,
  type EtatPlanning,
  type Modification,
  type PositionGabarit,
} from '../index.js';

const LUNDI = '2026-12-07'; // avant la répartition automatique : les repères « IADE n » restent
const PARITE = parityFromDate(parseIsoDate(LUNDI));
const MARDI_AUTO = '2027-01-05';
const options = (m: { groupes: { options: { value: string }[] }[] }) =>
  m.groupes.flatMap((g) => g.options.map((o) => o.value));

describe('gabarit (Planning types)', () => {
  const pos: PositionGabarit = { parity: 'impaire', day: 'lundi', demi: 'matin', roomId: 's1' };

  it('sans modification, le gabarit de référence est renvoyé tel quel', () => {
    expect(gabaritEffectif({})).toBe(PLANNING);
    expect(caseGabarit(PLANNING, pos)).toEqual(PLANNING.impaire.lundi.matin.s1);
    expect(caseGabarit(PLANNING, { ...pos, roomId: 'inexistante' as never })).toEqual({
      chir: '',
      staff: '',
    });
  });

  it('chirurgien : journal, et fermer la salle vide le personnel', () => {
    const r = modifierCaseGabarit({}, pos, { type: 'chir', valeur: 'Bassil' });
    expect(r.cases[cleGabarit(pos)]).toMatchObject({ chir: 'Bassil', staff: 'IADE 1' });
    expect(r.journal[0]).toEqual({
      cat: 'chir',
      text: 'Gabarit sem. impaire · Lundi matin · Salle 1 — chirurgien : Tourné → Bassil',
    });
    const f = modifierCaseGabarit(r.cases, pos, { type: 'chir', valeur: CLOSED_LABEL });
    expect(f.cases[cleGabarit(pos)]).toMatchObject({ chir: CLOSED_LABEL, staff: '' });
    // le gabarit de référence n'est jamais modifié
    expect(PLANNING.impaire.lundi.matin.s1.chir).toBe('Tourné');
  });

  it('personnel : repère, non attribué (type mémorisé), salle fermée', () => {
    const a = modifierCaseGabarit({}, pos, { type: 'personnel', valeur: 'IADE 3' });
    expect(a.cases[cleGabarit(pos)]).toMatchObject({ staff: 'IADE 3', staffType: 'iade' });
    expect(a.journal[0]!.text).toMatch(/IADE : IADE 1 → IADE 3$/);
    const vide = modifierCaseGabarit(a.cases, pos, { type: 'personnel', valeur: '' });
    expect(vide.cases[cleGabarit(pos)]).toMatchObject({ staff: '', staffType: 'iade' });
    expect(vide.journal[0]!.text).toMatch(/IADE 3 → non attribué$/);
    const ferme = modifierCaseGabarit(vide.cases, pos, { type: 'personnel', valeur: VALEUR_SALLE_FERMEE });
    expect(ferme.cases[cleGabarit(pos)]).toMatchObject({ chir: CLOSED_LABEL, staff: '' });
    expect(ferme.journal[0]!.text).toMatch(/non attribué → salle fermée$/);
  });

  it('bascule IADE ↔ MAR', () => {
    const m = modifierCaseGabarit({}, pos, { type: 'basculer' });
    expect(m.cases[cleGabarit(pos)]).toMatchObject({ staff: 'MAR 1', staffType: 'mar' });
    expect(m.journal[0]).toMatchObject({ cat: 'iade', text: expect.stringMatching(/poste basculé en MAR$/) });
    const i = modifierCaseGabarit(m.cases, pos, { type: 'basculer' });
    expect(i.cases[cleGabarit(pos)]).toMatchObject({ staff: 'IADE 1', staffType: 'iade' });
    const vide = modifierCaseGabarit({ [cleGabarit(pos)]: { chir: 'X', staff: '', staffType: 'mar' } }, pos, {
      type: 'basculer',
    });
    expect(vide.cases[cleGabarit(pos)]).toEqual({ chir: 'X', staff: '', staffType: 'iade' });
    expect(estPosteIade({ chir: '', staff: '' })).toBe(true);
    expect(estPosteIade({ chir: '', staff: 'MAR 2' })).toBe(false);
  });

  it('le moteur lit le gabarit modifié', () => {
    const p = { ...pos, parity: PARITE };
    const { cases } = modifierCaseGabarit({}, p, { type: 'chir', valeur: 'Bassil' });
    const etat: EtatPlanning = { ...ETAT_VIDE, gabarit: gabaritEffectif(cases) };
    expect(creerPlanning(etat).getRoomDataForDate(LUNDI, 'lundi', 'matin', 'bloc').s1!.chir).toBe('Bassil');
    // une clé inconnue est ignorée
    expect(gabaritEffectif({ 'x|y|z|s1': { chir: 'A', staff: '' } }).impaire.lundi.matin.s1).toEqual(
      PLANNING.impaire.lundi.matin.s1,
    );
  });
});

describe('menus d’affectation', () => {
  it('flagsText', () => {
    expect(
      flagsText([
        { sign: '✈', type: 'Congé annuel', status: 'en attente' },
        { sign: '⇄', type: 'créneau cédé à Nadia', status: 'validé' },
      ]),
    ).toBe('✈ congé annuel (en attente) · ⇄ créneau cédé à Nadia');
  });

  it('chirurgien : case datée et gabarit', () => {
    const d = menuChirurgien('Bassil', false);
    expect(d.groupes[0]!.options[0]).toEqual({ value: 'Bassil', label: 'Bassil' });
    expect(options(d).filter((v) => v === 'Bassil')).toHaveLength(1);
    expect(menuChirurgien('', false).groupes[0]!.options[0]!.label).toBe('— non programmé —');
    const g = menuChirurgien('Texte libre', true);
    expect(options(g).slice(0, 3)).toEqual(['Texte libre', '', CLOSED_LABEL]);
    expect(g.groupes[0]!.options.find((o) => o.value === 'Bassil')!.label).toBe('Dr Bassil');
    expect(menuChirurgien('Fermé — Dr X en congé', true).valeur).toBe(CLOSED_LABEL);
  });

  it('personnel du gabarit', () => {
    expect(menuPersonnelGabarit('', true, false)).toMatchObject({ valeur: '' });
    expect(options(menuPersonnelGabarit('', true, false))).toContain('IADE 9');
    expect(menuPersonnelGabarit('Nadia', true, false).groupes[0]!.options[0]).toEqual({
      value: 'Nadia',
      label: 'Nadia',
    });
    expect(menuPersonnelGabarit('MAR 2', false, true).valeur).toBe(VALEUR_SALLE_FERMEE);
    expect(options(menuPersonnelGabarit('MAR 2', false, false))).not.toContain('IADE 1');
  });

  it('IADE avant la répartition : prénoms regroupés par situation, congé validé non sélectionnable', () => {
    const nom = IADE_TEAM[0]!.name;
    const etat: EtatPlanning = {
      ...ETAT_VIDE,
      leaveRequests: [
        { role: 'iade', name: nom, type: 'Congé annuel', debut: LUNDI, fin: LUNDI, status: 'validé' },
      ],
    };
    const P = creerPlanning(etat);
    const m = menuAffectation(P, {
      valeur: '',
      isIade: true,
      iso: LUNDI,
      roomId: 's1',
      chir: 'Tourné',
      demi: 'matin',
    });
    expect(m.groupes[0]!.options[0]).toEqual({ value: '', label: '— attribuer —' });
    expect(options(m)).toContain('IADE 1');
    const absent = m.groupes.find((g) => g.label === 'Absents')!;
    expect(absent.options.find((o) => o.value === nom)).toMatchObject({ disabled: true });
    expect(m.groupes.slice(1).every((g) => g.label)).toBe(true);
  });

  it('valeur inconnue rappelée, MAR sans groupes, échange signalé', () => {
    const P = creerPlanning({
      ...ETAT_VIDE,
      exchanges: [
        {
          id: 1,
          role: 'mar',
          status: 'en attente',
          from: 'Bianca',
          to: 'Cacheux',
          dateFrom: LUNDI,
          codeFrom: 'J',
          dateTo: '2026-12-08',
          codeTo: 'J',
        },
      ],
    });
    const m = menuAffectation(P, {
      valeur: 'Inconnu',
      isIade: false,
      iso: LUNDI,
      roomId: 's4',
      chir: 'Berges',
      demi: 'matin',
    });
    expect(m.groupes).toHaveLength(1);
    expect(m.groupes[0]!.options[0]).toEqual({ value: 'Inconnu', label: 'Inconnu' });
    expect(options(m)).toContain('MAR 1');
    const iade = menuAffectation(creerPlanning(ETAT_VIDE), {
      valeur: IADE_TEAM[1]!.name,
      isIade: true,
      iso: '2026-12-05', // samedi : pas de regroupement
      roomId: 's1',
      chir: 'Tourné',
      demi: 'matin',
    });
    expect(iade.groupes).toHaveLength(1);
    expect(options(iade)).toContain('IADE Remplaçant');
  });
});

describe('affectation d’une case datée', () => {
  it('chirurgien : modification récurrente et journal', () => {
    const r = affecterCase(ETAT_VIDE, {
      iso: LUNDI,
      demi: 'matin',
      roomId: 's1',
      champ: 'chir',
      valeur: 'Bassil',
    });
    expect(r.overrides).toHaveLength(1);
    expect(r.overrides[0]).toMatchObject({
      id: 1,
      roomId: 's1',
      weekday: 'lundi',
      parity: PARITE,
      chir: 'Bassil',
    });
    expect(r.journal[0]!.cat).toBe('chir');
    const P = creerPlanning({ ...ETAT_VIDE, overrides: r.overrides });
    expect(P.getRoomDataForDate(LUNDI, 'lundi', 'matin', 'bloc').s1!.chir).toBe('Bassil');
  });

  it('personnel IADE après le début de la répartition : correction du jour seulement', () => {
    const r = affecterCase(ETAT_VIDE, {
      iso: MARDI_AUTO,
      demi: 'matin',
      roomId: 's3',
      champ: 'staff',
      valeur: 'IADE Remplaçant',
    });
    expect(r.overrides.length).toBeGreaterThan(0);
    expect(r.overrides.every((o) => o.once)).toBe(true);
  });

  it('poste vide laissé vide : rien ne change', () => {
    const etat: EtatPlanning = {
      ...ETAT_VIDE,
      gabarit: gabaritEffectif({
        [cleGabarit({ parity: PARITE, day: 'lundi', demi: 'matin', roomId: 's1' })]: {
          chir: 'Tourné',
          staff: '',
          staffType: 'iade',
        },
      }),
    };
    const r = affecterCase(etat, { iso: LUNDI, demi: 'matin', roomId: 's1', champ: 'staff', valeur: '' });
    expect(r).toEqual({ overrides: [], journal: [] });
  });

  it('refus : salle inconnue, week-end, férié, planning réel', () => {
    const d = { demi: 'matin' as const, roomId: 's1', champ: 'chir' as const, valeur: 'X' };
    expect(() => affecterCase(ETAT_VIDE, { ...d, iso: LUNDI, roomId: 'zz' })).toThrow(AffectationImpossible);
    expect(() => affecterCase(ETAT_VIDE, { ...d, iso: '2026-12-05' })).toThrow(/week-end/);
    expect(() => affecterCase(ETAT_VIDE, { ...d, iso: '2026-12-25' })).toThrow(/férié/);
    const reel: EtatPlanning = {
      ...ETAT_VIDE,
      reel: { s: ['', 'Tourné', 'Nadia'], d: { [LUNDI]: { s1: [1, 2, 0, 1] } }, pm: {} },
    };
    expect(() => affecterCase(reel, { ...d, iso: LUNDI })).toThrow(/réel/);
  });

  it('programmation : modification récurrente, chirurgien obligatoire', () => {
    const p = {
      roomId: 's2',
      weekday: 'mardi' as const,
      demi: 'apresmidi' as const,
      parity: 'paire' as const,
      effectiveFrom: '2026-12-08',
      chir: ' Nouveau ',
      staff: '',
    };
    const r = programmer([], p);
    expect(r.overrides[0]).toMatchObject({
      id: 1,
      roomId: 's2',
      chir: 'Nouveau',
      staff: '—',
      staffType: null,
    });
    expect(r.journal[0]!.text).toBe(
      'Programmation : Salle 2 · Mardi après-midi (sem. paire, dès le 08/12/2026) — Dr Nouveau',
    );
    expect(programmer(r.overrides, { ...p, staff: 'IADE 3' }).journal[0]!.text).toMatch(
      /Dr Nouveau \/ IADE 3$/,
    );
    expect(programmer(r.overrides, { ...p, staff: 'IADE 3' }).overrides[1]!.id).toBe(2);
    expect(() => programmer([], { ...p, chir: '  ' })).toThrow(AffectationImpossible);
    expect(programmer([], { ...p, roomId: 'zz' }).journal[0]!.text).toMatch(/^Programmation : zz/);
  });

  it('identifiants, suppression et tri', () => {
    const o = (
      id: number | string,
      effectiveFrom: string,
      extra: Partial<Modification> = {},
    ): Modification => ({
      id,
      sector: null,
      roomId: 's1',
      weekday: 'lundi',
      demi: 'matin',
      parity: 'impaire',
      effectiveFrom,
      chir: 'A',
      staff: 'IADE 1',
      staffType: 'iade',
      ...extra,
    });
    const liste = [
      o(3, '2026-01-05'),
      o('x', '2026-03-02', { once: true, staffType: 'mar' }),
      o(7, '2026-02-02', { staffType: null }),
    ];
    const next = prochainIdModification(liste);
    expect([next(), next()]).toEqual([8, 9]);
    expect(prochainIdModification([])()).toBe(1);
    expect(modificationsTriees(liste).map((x) => x.id)).toEqual(['x', 7, 3]);
    expect(supprimerModification(liste, 'inconnu')).toBeNull();
    const s = supprimerModification(liste, '3')!;
    expect(s.overrides.map((x) => x.id)).toEqual(['x', 7]);
    expect(s.journal[0]).toEqual({ cat: 'iade', text: 'Salle 1 · modification du 2026-01-05 supprimée' });
    expect(supprimerModification(liste, 'x')!.journal[0]).toEqual({
      cat: 'mar',
      text: 'Salle 1 · modification du 2026-03-02 (ce jour uniquement) supprimée',
    });
    expect(supprimerModification(liste, 7)!.journal[0]!.cat).toBe('chir');
  });
});

describe('données enregistrées', () => {
  it('état du planning à partir des données', () => {
    expect(etatDepuisDonnees(DONNEES_VIDES)).toEqual({ ...ETAT_VIDE, overrides: [] });
    const cases = {
      [cleGabarit({ parity: 'impaire', day: 'lundi', demi: 'matin', roomId: 's1' })]: {
        chir: 'A',
        staff: '',
      },
    };
    expect(
      etatDepuisDonnees({ ...DONNEES_VIDES, casesGabarit: cases }).gabarit!.impaire.lundi.matin.s1.chir,
    ).toBe('A');
  });
});

describe('suivi', () => {
  it('conformité : week-end, postes à attribuer et salle ouverte sans personnel', () => {
    expect(conformiteJour(creerPlanning(ETAT_VIDE), '2026-12-05')).toEqual({ kind: 'weekend' });
    const etat: EtatPlanning = {
      ...ETAT_VIDE,
      gabarit: gabaritEffectif({
        [cleGabarit({ parity: PARITE, day: 'lundi', demi: 'matin', roomId: 's1' })]: {
          chir: 'Tourné',
          staff: '',
          staffType: 'iade',
        },
        [cleGabarit({ parity: PARITE, day: 'lundi', demi: 'matin', roomId: 's2' })]: {
          chir: 'Tourné',
          staff: '',
          staffType: 'mar',
        },
        [cleGabarit({ parity: PARITE, day: 'lundi', demi: 'matin', roomId: 's3' })]: {
          chir: 'Tourné',
          staff: '',
        },
      }),
    };
    const c = conformiteJour(creerPlanning(etat), LUNDI);
    if (c.kind !== 'jour') throw new Error('jour attendu');
    expect(c.manquants[0]).toEqual({
      type: 'iade',
      room: 'Salle 1',
      demi: 'matin',
      message: 'Manque un IADE en salle Salle 1 sur le créneau matin.',
    });
    expect(c.manquants.map((m) => m.message)).toContain(
      'Manque un MAR en salle Salle 2 sur le créneau matin.',
    );
    expect(c.manquants.map((m) => m.message)).toContain(
      'Manque du personnel en salle Salle 3 sur le créneau matin.',
    );
    expect(c.aAttribuer.map((g) => g.type)).toEqual(['iade', 'mar']);
    expect(c.besoins.iade.besoin).toBeGreaterThan(0);
  });

  it('présence des IADE : horaire, repos, congé, échange cédé, férié', () => {
    const [a, b] = IADE_TEAM.filter((p) => !p.flexRepos && !p.repos.includes('lundi'));
    const etat: EtatPlanning = {
      ...ETAT_VIDE,
      leaveRequests: [
        { role: 'iade', name: a!.name, type: 'Congé annuel', debut: LUNDI, fin: LUNDI, status: 'validé' },
      ],
      exchanges: [
        {
          id: 1,
          role: 'iade',
          status: 'validé',
          from: b!.name,
          to: 'Nadia',
          dateFrom: LUNDI,
          codeFrom: '14H',
        },
      ],
    };
    const pres = presenceIade(creerPlanning(etat), LUNDI);
    expect(pres.find((x) => x.name === a!.name)).toMatchObject({
      kind: 'jour',
      off: true,
      label: 'Congé annuel',
    });
    expect(pres.find((x) => x.name === b!.name)).toMatchObject({
      off: true,
      label: expect.stringMatching(/^⇄ cédé à/),
    });
    expect(pres.find((x) => x.name === 'Nadia')).toMatchObject({ off: false, label: '14H ⇄ échange' });
    const repos = IADE_TEAM.find((p) => p.repos.includes('lundi') && p.name !== 'Nadia');
    if (repos) expect(pres.find((x) => x.name === repos.name)).toMatchObject({ off: true, label: 'Repos' });
    const flex = IADE_TEAM.find((p) => p.flexRepos);
    if (flex) expect(pres.find((x) => x.name === flex.name)).toMatchObject({ kind: 'jour' });
    expect(
      presenceIade(creerPlanning(ETAT_VIDE), '2026-12-05').every((x) => x.kind === 'jour' && x.off),
    ).toBe(true);
    expect(presenceIade(creerPlanning(ETAT_VIDE), '2026-12-25').every((x) => x.kind === 'ferie')).toBe(true);
  });

  it('compteurs en attente, équipe, compétences', () => {
    const etat: EtatPlanning = {
      ...ETAT_VIDE,
      leaveRequests: [
        { role: 'iade', name: 'X', type: 'Congé annuel', debut: LUNDI, fin: LUNDI, status: 'en attente' },
      ],
      souhaits: [{ name: 'X', date: LUNDI, type: 'Repos souhaité', status: 'en attente' }],
    };
    expect(enAttente(etat).map((x) => x.value)).toEqual([1, 0, 1]);
    const eq = lignesEquipeIade();
    expect(eq).toHaveLength(IADE_TEAM.length);
    expect(eq.some((l) => l.repos === null)).toBe(IADE_TEAM.some((p) => p.flexRepos));
    const ti = tableauCompetences('iade', ETAT_VIDE);
    expect(ti.lignes).toHaveLength(IADE_TEAM.length);
    expect(ti.lignes.every((l) => l.valeurs.length === ti.colonnes.length)).toBe(true);
    const tm = tableauCompetences('mar', { ...ETAT_VIDE, marSkillsMatrix: {} });
    expect(tm.lignes.every((l) => l.valeurs.every((v) => v === null))).toBe(true);
  });
});
