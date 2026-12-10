/** Règles du planning daté, décrites cas par cas (complète les tests de caractérisation). */
import { describe, expect, it } from 'vitest';
import { IADE_TEAM } from '../referentiels/equipes.js';
import {
  ETAT_VIDE,
  applyChirVacances,
  applyMarExchange,
  creerPlanning,
  leaveImpact,
  setIadeOnce,
  upsertOverride,
  type EtatPlanning,
  type Modification,
} from '../index.js';
import { ROOMS } from '../referentiels/salles.js';

const bloc = ROOMS.filter((r) => r.sector === 'bloc');
const id = (() => {
  let n = 0;
  return () => ++n;
})();

describe('lecture d’une salle', () => {
  it('jour férié : toutes les salles fermées', () => {
    const p = creerPlanning(ETAT_VIDE);
    const s = p.getRoomDataForDate('2027-05-06', 'jeudi', 'matin', 'bloc');
    expect(Object.values(s).every((c) => c.ferie && c.chir === 'Fermé — jour férié')).toBe(true);
  });

  it('dès le 4 janvier 2027, les repères « IADE n » deviennent des personnes', () => {
    const p = creerPlanning(ETAT_VIDE);
    const avant = Object.values(p.getRoomDataForDate('2026-12-08', 'mardi', 'matin', 'bloc'));
    const apres = Object.values(p.getRoomDataForDate('2027-01-05', 'mardi', 'matin', 'bloc'));
    expect(avant.some((c) => /^IADE \d/.test(c.staff))).toBe(true);
    expect(apres.some((c) => c.auto && IADE_TEAM.some((q) => q.name === c.staff))).toBe(true);
  });

  it('chirurgien en congé : salle fermée, sauf la dernière salle d’orthopédie', () => {
    const brut = {
      s3: { chir: 'Berges', staff: 'IADE 2' },
      s4: { chir: 'Rizk', staff: 'IADE 3' },
      s5: { chir: 'Muneton', staff: 'IADE 4' },
    };
    const vac = ['Berges', 'Rizk', 'Muneton'].map((name) => ({
      name,
      debut: '2027-01-11',
      fin: '2027-01-15',
    }));
    const r = applyChirVacances(brut, bloc, '2027-01-12', vac);
    expect(r.s3).toEqual(brut.s3);
    expect(r.s4!.chir).toBe('Fermé — Dr Rizk en congé');
    expect(r.s5!.chir).toBe('Fermé — Dr Muneton en congé');
  });

  it('l’état n’est jamais modifié', () => {
    const etat: EtatPlanning = JSON.parse(JSON.stringify(ETAT_VIDE));
    const copie = JSON.stringify(etat);
    const p = creerPlanning(etat);
    p.autoIadeWeek('2027-01-04');
    p.ficheData(2026, 0);
    expect(JSON.stringify(etat)).toBe(copie);
  });
});

describe('fiche horaire après le planning réel', () => {
  it('vide sans module paie, déléguée sinon', () => {
    expect(creerPlanning(ETAT_VIDE).ficheDay('Nadia', '2028-02-02')).toEqual({ t: '' });
    const p = creerPlanning(ETAT_VIDE, { ficheApresReel: (n, iso) => ({ t: 'W', lab: n + iso }) });
    expect(p.ficheAuto('Nadia', '2028-02-02')).toEqual({ t: 'W', lab: 'Nadia2028-02-02' });
  });

  it('heures estimées d’après l’horaire du jour', () => {
    const p = creerPlanning(ETAT_VIDE);
    const christine = IADE_TEAM.find((q) => q.flexRepos)!;
    // vendredi 4 février 2028
    expect(p.ficheEst('Christine', '2028-02-04')).toBe(6.25);
    expect(p.codeHoursOn(christine, '2028-02-04', 'vendredi')).toBe(6.25);
    expect(p.ficheEst('Nadia', '2028-02-04')).toBeGreaterThan(0);
    expect(p.ficheEst('Inconnu', '2028-02-04')).toBe(0);
    expect(p.ficheEst('Nadia', '2028-02-06')).toBe(0); // dimanche
  });
});

describe('modifications par les éditeurs', () => {
  const base: Modification = {
    id: 1,
    sector: null,
    roomId: 's4',
    weekday: 'lundi',
    demi: 'matin',
    parity: 'impaire',
    effectiveFrom: '2026-12-07',
    chir: 'Rizk',
    staff: 'Wolter',
    staffType: 'mar',
  };

  it('met à jour une modification existante sans dupliquer', () => {
    const etat = { ...ETAT_VIDE, overrides: [base] };
    const r = upsertOverride(
      etat,
      {
        roomId: 's4',
        weekday: 'lundi',
        demi: 'matin',
        parity: 'impaire',
        effectiveFrom: '2026-12-07',
        seed: { chir: 'Rizk', staff: 'Wolter' },
        patch: { staff: '—', chir: '' },
      },
      id,
    );
    expect(r.overrides).toHaveLength(1);
    expect(r.overrides[0]).toMatchObject({ staff: '—', chir: '', manual: true });
    expect(r.journal.map((l) => l.text)).toEqual([
      'Salle 4 · Lundi matin (sem. impaire, dès le 07/12/2026) — MAR : Wolter → non attribué',
      'Salle 4 · Lundi matin (sem. impaire, dès le 07/12/2026) — chirurgien : Rizk → non attribué',
    ]);
    expect(etat.overrides[0]!.staff).toBe('Wolter');
  });

  it('une case vide sans personnel ni type devient une modification « — »', () => {
    const r = upsertOverride(
      ETAT_VIDE,
      {
        roomId: 'zz',
        weekday: 'lundi',
        demi: 'apresmidi',
        parity: 'paire',
        effectiveFrom: '2026-12-14',
        seed: { chir: '', staff: '' },
        patch: {},
      },
      id,
    );
    expect(r.overrides[0]).toMatchObject({ roomId: 'zz', chir: '', staff: '—', staffType: null });
    expect(r.journal).toEqual([]);
  });

  it('correction ponctuelle d’un IADE, puis retour à la répartition automatique', () => {
    const seed = { chir: 'Berges', staff: 'IADE 2' };
    const pose = setIadeOnce(
      ETAT_VIDE,
      {
        iso: '2027-01-05',
        weekday: 'mardi',
        parity: 'impaire',
        roomId: 'zz',
        demi: 'matin',
        seed,
        newStaff: 'Nadia',
      },
      id,
    );
    expect(pose.overrides).toEqual([
      expect.objectContaining({ once: true, staff: 'Nadia', roomId: 'zz', chir: 'Berges' }),
    ]);
    expect(pose.journal[0]!.text).toBe('zz · Mardi 05/01/2027 uniquement — IADE : IADE 2 → Nadia');
    const etat = { ...ETAT_VIDE, overrides: pose.overrides };
    const retire = setIadeOnce(
      etat,
      {
        iso: '2027-01-05',
        weekday: 'mardi',
        parity: 'impaire',
        roomId: 'zz',
        demi: 'matin',
        seed: { chir: '', staff: '—', once: true, baseStaff: 'IADE 2' },
        newStaff: '',
      },
      id,
    );
    expect(retire.overrides).toEqual([]);
    expect(retire.journal[0]!.text).toContain('non attribué → ');
  });
});

describe('échanges MAR et congés', () => {
  it('un échange IADE ne touche pas aux vacations MAR', () => {
    const m = { '2027-01-05': { astreinteOp: 'Wolter' } };
    expect(applyMarExchange(m, { id: 1, role: 'iade', status: 'validé' })).toEqual(m);
    expect(applyMarExchange(m, { id: 1, role: 'mar', status: 'validé', codeFrom: 'astreinteOp' })).toEqual(m);
  });

  it('un congé qui ne crée aucun poste vide ne déclenche pas d’alerte', () => {
    const req = {
      role: 'iade' as const,
      name: 'Inconnu',
      type: 'Congé annuel',
      debut: '2027-01-04',
      fin: '2027-01-08',
      status: 'en attente' as const,
    };
    expect(leaveImpact({ ...ETAT_VIDE, leaveRequests: [req] }, req)).toEqual({
      list: [],
      sup: 0,
      truncated: false,
    });
    expect(leaveImpact(ETAT_VIDE, { ...req, type: 'Échange' })).toBeNull();
  });
});
