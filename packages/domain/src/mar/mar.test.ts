/**
 * Étape 6c : caractérisation de js/08-mar.js (Cœur, trimestre, contrôles du jour et de la semaine, astreintes,
 * jours off, jours travaillés, équité, samedi ↔ dimanche, reprise du tableur MAR 2027) contre l'ancien code exécuté
 * sur le scénario synthétique (tools/caracterisation/mar-legacy.mjs), puis tests unitaires des actions.
 */
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import * as P from '../index.js';

const lire = (chemin: string) => JSON.parse(readFileSync(new URL(chemin, import.meta.url), 'utf8'));
const S = lire('../planning/__fixtures__/planning-legacy.json').scenario;
const o = lire('./__fixtures__/mar-legacy.json');
const D = (iso: string) => P.parseIsoDate(iso);
/** Comparaison au format JSON (clés absentes, objets recopiés). */
const j = (x: unknown) => JSON.parse(JSON.stringify(x));

const fusion = P.reelFusion2027(S.j6.R26R, S.j6.REEL26.days, S.j7);
const etat: P.EtatPlanning = {
  overrides: [...S.OVERRIDES, ...o.scenario.overrides],
  exchanges: S.EXCHANGES,
  leaveRequests: [...S.LEAVE_REQUESTS, ...o.scenario.demandes],
  souhaits: S.SOUHAITS,
  chirVacances: S.CHIR_VACANCES,
  marExtra: o.scenario.marExtra,
  reel: fusion.reel,
  reelJours: fusion.jours,
  ficheCorrections: S.PAIE_FICHE,
};
let pl: P.Planning;
beforeAll(() => {
  pl = P.creerPlanning(etat);
});

describe('MAR : caractérisation de js/08', () => {
  it('statuts, quotités et habilitation Cœur', () => {
    expect(P.MAR_TEAM.map((m) => [m.name, P.profilMar(m.name).statut, P.profilMar(m.name).quotite])).toEqual(
      o.equipe,
    );
    expect(P.MAR_NAMES.map((n) => [n, P.isCoeurMar(n)])).toEqual(o.coeur);
    expect(P.isCoeurMar(undefined)).toBe(false);
  });

  it('trimestres', () => {
    for (const [r, s, e, label] of o.quarterRange)
      expect(P.quarterRange(D(r))).toEqual({ start: s, end: e, label });
  });

  it('contrôles du jour et de la semaine', () => {
    expect(o.lendemains.length).toBe(1);
    for (const [iso, attendu] of o.dayChecks) expect([iso, P.marDayChecks(pl, iso)]).toEqual([iso, attendu]);
    for (const [m, attendu] of o.weekChecks) expect([m, P.marWeekChecks(pl, m)]).toEqual([m, attendu]);
  });

  it('astreintes, jours off, jours travaillés', () => {
    for (const [s, e, attendu] of o.astreintes)
      expect(P.marAstreinteCounts(etat.marExtra, s, e)).toEqual(attendu);
    for (const [s, e, n, attendu] of o.offDays)
      expect([s, n, P.marOffDays(etat.marExtra, etat.leaveRequests, n, s, e)]).toEqual([s, n, attendu]);
    for (const [s, e, n, attendu] of o.workedDays)
      expect([s, n, P.marWorkedDays(pl, n, s, e)]).toEqual([s, n, attendu]);
  });

  it('équité des astreintes sur le trimestre', () => {
    for (const [r, moyenne, noms] of o.equite) {
      const eq = P.marEquite(etat.marExtra, D(r));
      expect([r, String(eq.moyenne), eq.lignes.map((l) => l.name)]).toEqual([r, moyenne, noms]);
    }
  });

  it('samedi ↔ dimanche', () => {
    for (const [iso, base, attendu] of o.miroir) {
      // l'ancien code partait de vacations complètes (`getMarExtra`)
      const complet = Object.fromEntries(Object.keys(base).map((k) => [k, P.vacationsDuJour(base, k)]));
      expect(j(P.mirrorWeekend(complet, iso))).toEqual(attendu);
    }
  });

  it('reprise du tableur MAR 2027 : cases vides seulement, une fois par source', () => {
    const r = o.reprise;
    const a = P.marAppliquer2027(etat.marExtra, r.mar27);
    expect([a.n, j(a.marExtra)]).toEqual([r.n1, r.apres1]);
    expect(P.marAppliquer2027(a.marExtra, r.mar27).n).toBe(r.n2);
    const b = P.marAppliquer2027(a.marExtra, {
      src: 'fictif-2',
      d: { '2027-03-08': { csApresMidi: 'Guinot' } },
    });
    expect([b.n, j(b.marExtra)]).toEqual([r.n3, r.apres3]);
  });
});

describe('MAR : actions des éditeurs', () => {
  const ex = o.scenario.marExtra;

  it('affecter une vacation : journal, repère d’échange effacé, week-end pré-rempli', () => {
    const r = P.affecterVacationMar(ex, '2027-03-08', 'astreinteOp', 'Wolter')!;
    expect(r.journal).toEqual([
      { cat: 'mar', text: `Astreinte op le 08/03/2027 : ${ex['2027-03-08'].astreinteOp} → Wolter` },
    ]);
    expect(r.marExtra['2027-03-08']!.astreinteOp).toBe('Wolter');
    expect(r.marExtra['2027-03-08']!._ex).toEqual({});
    expect(ex['2027-03-08'].astreinteOp).not.toBe('Wolter');

    const we = P.affecterVacationMar({}, '2027-06-05', 'astreinte2', 'Landi')!;
    expect(we.marExtra['2027-06-06']!.astreinteOp).toBe('Landi');
    expect(we.journal[0]!.text).toBe('Astreinte 2 le 05/06/2027 : non attribué → Landi');

    const lib = P.affecterVacationMar(ex, '2027-03-11', 'csJournee', '')!;
    expect(lib.journal[0]!.text).toMatch(/→ non attribué$/);
    expect(P.affecterVacationMar(ex, '2027-03-11', 'csJournee', ex['2027-03-11'].csJournee)).toBeNull();
    expect(() => P.affecterVacationMar(ex, '2027-03-11', 'x' as P.CleVacationMar, 'Landi')).toThrow(
      P.MarImpossible,
    );
  });

  it('jours OFF', () => {
    const r = P.fixerOffMar(ex, '2027-03-12', ['Landi', 'Wolter', 'Landi'])!;
    expect(r.marExtra['2027-03-12']!.off).toEqual(['Landi', 'Wolter']);
    expect(r.journal[0]!.text).toBe('OFF le 12/03/2027 : Landi, Wolter');
    expect(P.fixerOffMar(r.marExtra, '2027-03-12', ['Wolter', 'Landi'])).toBeNull();
    expect(P.fixerOffMar(r.marExtra, '2027-03-12', [])!.journal[0]!.text).toBe('OFF le 12/03/2027 : aucun');
    expect(() => P.fixerOffMar(ex, '2027-03-12', ['MAR Remplaçant'])).toThrow('MAR inconnu');
    expect(P.marProposesOff()).not.toContain('MAR Remplaçant');
  });

  it('statut et quotité (MAR référent)', () => {
    const r = P.fixerProfilMar({}, 'Landi', 'assistant', 80)!;
    expect(r.marProfils).toEqual({ Landi: { statut: 'assistant', quotite: 80 } });
    expect(r.journal.map((l) => l.text)).toEqual([
      'Statut de Dr Landi : Assistant',
      'Quotité de Dr Landi : 80 %',
    ]);
    expect(P.profilMar('Landi', r.marProfils)).toEqual({ statut: 'assistant', quotite: 80 });
    expect(P.fixerProfilMar(r.marProfils, 'Landi', 'assistant', 80)).toBeNull();
    expect(P.fixerProfilMar({}, 'Bianca', 'assistant', 80)!.journal.map((l) => l.text)).toEqual([
      'Quotité de Dr Bianca : 80 %',
    ]);
    expect(() => P.fixerProfilMar({}, 'Landi', 'permanent', 5)).toThrow('quotité');
    expect(() => P.fixerProfilMar({}, 'Inconnu', 'permanent', 100)).toThrow('MAR inconnu');
  });

  it('équité : un remplaçant passé permanent entre dans le tableau', () => {
    const avant = P.marEquite(ex, D('2027-03-15'));
    const apres = P.marEquite(ex, D('2027-03-15'), {
      profils: { Guinot: { statut: 'permanent', quotite: 100 } },
    });
    expect(apres.lignes.length).toBe(avant.lignes.length + 1);
    expect(P.marEquite({}, D('2027-03-15'), { equipe: [] })).toEqual({
      label: 'T1 2027',
      lignes: [],
      moyenne: 0,
    });
  });

  it('menu d’une vacation : « Non attribué » si la case est prise', () => {
    const libre = P.menuVacationMar(pl, '', '2027-03-12');
    expect(libre.groupes[0]!.options[0]).toEqual({ value: '', label: '— attribuer —' });
    const pris = P.menuVacationMar(pl, 'Landi', '2027-03-12');
    expect(pris.groupes[0]!.options[0]).toEqual({ value: '', label: 'Non attribué' });
    expect(pris.groupes[0]!.options.some((x) => x.value === 'Landi')).toBe(true);
  });

  it('rappel du lendemain d’astreinte op (jour ouvré seulement)', () => {
    expect(P.lendemainAstreinteOp(ex, '2027-03-09')).toBe(ex['2027-03-08'].astreinteOp);
    expect(P.lendemainAstreinteOp(ex, '2027-03-14')).toBeNull();
    expect(P.lendemainAstreinteOp(ex, '2027-03-12')).toBeNull();
  });
});
