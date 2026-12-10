/* eslint-disable @typescript-eslint/no-explicit-any -- fixture JSON générée, lue sans typage */
/**
 * Tests de caractérisation : le port doit produire exactement les mêmes résultats que les anciens js/03-salles.js,
 * js/04-repartition.js et js/05-reel2026.js, exécutés sur le même scénario synthétique
 * (tools/caracterisation/planning-legacy.mjs). Chaque bloc rejoue une sonde du script.
 */
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { dayKeyFromDate, parseIsoDate, type IsoDate } from '../calendrier/dates.js';
import { IADE_TEAM } from '../referentiels/equipes.js';
import type { Demi, Jour } from '../referentiels/gabarit.js';
import { ROOMS } from '../referentiels/salles.js';
import * as P from '../index.js';

const fx = JSON.parse(readFileSync(new URL('./__fixtures__/planning-legacy.json', import.meta.url), 'utf8'));
const S = fx.scenario;
const o = fx.sorties;
const plain = (v: unknown): any =>
  JSON.parse(JSON.stringify(v, (_k, x) => (x instanceof Set ? [...x] : x === undefined ? undefined : x)));
const dk = (iso: IsoDate) => dayKeyFromDate(parseIsoDate(iso));
const SECS = ['bloc', 'crori', 'endo'] as const;
const DEMIS: Demi[] = ['matin', 'apresmidi'];

const fusion = P.reelFusion2027(S.j6.R26R, S.j6.REEL26.days, S.j7);
const etat: P.EtatPlanning = {
  overrides: S.OVERRIDES,
  exchanges: S.EXCHANGES,
  leaveRequests: S.LEAVE_REQUESTS,
  souhaits: S.SOUHAITS,
  chirVacances: S.CHIR_VACANCES,
  marExtra: S.MAR_EXTRA,
  reel: fusion.reel,
  reelJours: fusion.jours,
  ficheCorrections: S.PAIE_FICHE,
};
let pl: P.Planning;
beforeAll(() => {
  pl = P.creerPlanning(etat);
});
const iade = (n: string) => IADE_TEAM.find((p) => p.name === n)!;

describe('1. lecture des salles', () => {
  it('getRoomDataForDate (gabarit, modifications, échanges, répartition, réel, vacances)', () => {
    for (const [iso, parSecteur] of o.roomData) {
      const calc = SECS.map((sec) =>
        DEMIS.map((dm) => pl.getRoomDataForDate(iso, dk(iso) || 'lundi', dm, sec)),
      );
      expect(plain(calc), iso).toEqual(parSecteur);
    }
  });
  it('sans répartition automatique, et le samedi', () => {
    for (const [iso, attendu] of o.roomDataNoAuto)
      expect(plain(pl.getRoomDataForDate(iso, dk(iso)!, 'matin', 'bloc', true))).toEqual(attendu);
    expect(plain(pl.getRoomDataForDate('2027-01-09', 'samedi', 'matin', 'bloc'))).toEqual(o.roomDataSamedi);
  });
});

describe('2. répartition automatique', () => {
  it('semaines', () => {
    for (const [m, w] of o.autoWeeks) expect(plain(pl.autoIadeWeek(m)), m).toEqual(w);
  });
  it('postes à pourvoir', () => {
    for (const [i, attendu] of o.autoInputs) expect(plain(pl.autoIadeDayInputs(i, dk(i)!))).toEqual(attendu);
  });
  it('bilans, statistiques, besoins, volant', () => {
    for (const [m, attendu] of o.autoIssues) expect(pl.autoIadeWeekIssues(m)).toEqual(attendu);
    expect(plain(pl.autoIadeStats('2026-12-01', '2027-02-28'))).toEqual(o.autoStats);
    for (const [i, attendu] of o.dayNeeds) expect(plain(pl.dayNeeds(i)), i).toEqual(attendu);
    for (const [i, attendu] of o.volant) expect(plain(pl.volantDay(i)), i).toEqual(attendu);
    expect(plain(pl.volantPlan(2027))).toEqual(o.volantPlan);
  });
  it('simulation de l’année (avec et sans horaires souples)', () => {
    expect(plain(P.roulSimulate(etat, 2027))).toEqual(o.roulSim);
  });
  it('impact d’un congé', () => {
    const reqs = [
      S.LEAVE_REQUESTS[2],
      S.LEAVE_REQUESTS[10],
      S.LEAVE_REQUESTS[0],
      { role: 'mar', type: 'Jour off', debut: '2027-01-01', fin: '2027-01-02' },
      { role: 'iade', type: 'Congé annuel', debut: '2026-01-01', fin: '2026-01-05' },
    ];
    expect(plain(reqs.map((r) => P.leaveImpact(etat, r)))).toEqual(o.leaveImpact);
  });
});

describe('3. horaires et statuts des IADE', () => {
  const noms = IADE_TEAM.map((p) => p.name);
  it('codes du jour', () => {
    for (const [i, attendu] of o.codes) {
      const k = dk(i);
      const calc = noms.map((n) => [
        pl.iadeCode(n, i, k),
        pl.plannedIadeCode(n, i, k),
        pl.baseIadeCode(n, i, k) ?? null,
        pl.iadeScheduledCode(n, i),
        pl.flexCode(i),
      ]);
      expect(plain(calc), i).toEqual(attendu);
    }
  });
  it('périodes, heures, postes non placés, statuts, repos', () => {
    for (const [n, dates, m1, m2] of o.horsPeriode) {
      expect(['2026-06-01', '2026-12-05', '2027-01-04'].map((i) => pl.iadeHorsPeriode(n, i))).toEqual(dates);
      expect([pl.iadeHorsMois(n, 2026, 11), pl.iadeHorsMois(n, 2027, 0)]).toEqual([m1, m2]);
    }
    for (const [n, a, b] of o.weekHours) {
      expect(pl.plannedWeekHours(iade(n), '2027-01-04')).toEqual(a);
      expect(pl.plannedWeekHours(iade(n), '2027-01-11')).toEqual(b);
    }
    for (const [n, a, b] of o.unplaced) {
      expect(plain(pl.iadeWeekUnplaced(iade(n), '2027-01-06'))).toEqual(a);
      expect(plain(pl.iadeWeekUnplaced(iade(n), '2027-01-13'))).toEqual(b);
    }
    for (const [i, attendu] of o.dayStatus) {
      const k = dk(i)!;
      const calc = IADE_TEAM.map((p) => [
        pl.iadeDayStatus(p, i, k, 'matin'),
        pl.iadeDayStatus(p, i, k, 'apresmidi'),
        pl.iadeDayStatus(p, i, k),
      ]);
      expect(calc, i).toEqual(attendu);
    }
    for (const [i, attendu] of o.restGap)
      expect(
        IADE_TEAM.map((p) => pl.restGapHours(p, i)),
        i,
      ).toEqual(attendu);
    for (const [i, attendu] of o.issueIndex) expect(plain(pl.issueDayIndex(i))).toEqual(attendu);
  });
});

describe('4. repères éditeur et remplaçants', () => {
  it('repères de chaque case', () => {
    for (const [i, attendu] of o.cellIssues) {
      const calc = SECS.flatMap((sec) =>
        DEMIS.map((dm) => {
          const data = pl.getRoomDataForDate(i, dk(i) || 'lundi', dm, sec);
          return Object.keys(data).map((rid) => pl.cellIssues(i, dk(i), dm, rid, data[rid]));
        }),
      );
      expect(calc, i).toEqual(attendu);
    }
  });
  it('repères de cases particulières', () => {
    const cas: [IsoDate, Jour, Demi, string, P.Cellule][] = [
      ['2027-01-05', 'mardi', 'matin', 's1', { chir: 'Bassil', staff: 'Wolter' }],
      ['2027-01-05', 'mardi', 'matin', 's1', { chir: 'Bassil', staff: 'Mas' }],
      ['2027-01-06', 'mercredi', 'apresmidi', 's3', { chir: 'Berges', staff: 'Nadia' }],
      ['2027-01-06', 'mercredi', 'apresmidi', 's3', { chir: 'Berges', staff: 'Natacha' }],
      ['2027-01-06', 'mercredi', 'matin', 's3', { chir: 'Berges', staff: 'Philippe' }],
      ['2027-01-11', 'lundi', 'matin', 's11', { chir: 'Monassier', staff: 'Sylvain' }],
      ['2026-12-07', 'lundi', 'matin', 's3', { chir: 'Berges', staff: 'IADE 2' }],
      ['2027-01-07', 'jeudi', 'matin', 's3', { chir: 'Berges', staff: 'Christine' }],
      ['2027-01-07', 'jeudi', 'apresmidi', 's3', { chir: 'Berges', staff: 'Thibault', hor: '11H45' }],
      ['2027-01-07', 'jeudi', 'matin', 's3', { chir: 'Berges', staff: '—', staffType: 'mar' }],
      ['2027-01-07', 'jeudi', 'matin', 's3', { chir: 'Berges', staff: '—' }],
      [
        '2027-01-07',
        'jeudi',
        'matin',
        's3',
        { chir: 'Berges', staff: '', reel: true, staffType: 'iade', hor: '18H' },
      ],
      ['2027-01-07', 'jeudi', 'matin', 's3', { chir: 'Berges', staff: '', reel: true }],
      ['2027-01-07', 'jeudi', 'matin', 's3', { chir: 'Fermé', staff: 'X' }],
      ['2027-01-07', 'jeudi', 'matin', 's3', { chir: 'Berges', staff: 'X', ferie: true }],
    ];
    expect(cas.map(([i, k, dm, rid, c]) => pl.cellIssues(i, k, dm, rid, c))).toEqual(o.cellIssuesExtra);
  });
  it('remplaçants compatibles et charge de la semaine', () => {
    const ctxs: [P.TypePersonnel, IsoDate, Jour, Demi, string][] = [
      ['iade', '2027-01-05', 'mardi', 'matin', 's3'],
      ['iade', '2027-01-06', 'mercredi', 'apresmidi', 's7'],
      ['mar', '2027-01-05', 'mardi', 'matin', 's1'],
      ['mar', '2027-01-07', 'jeudi', 'apresmidi', 'coro1'],
      ['iade', '2027-01-12', 'mardi', 'matin', 's4'],
      ['iade', '2027-01-13', 'mercredi', 'matin', 's5'],
    ];
    const calc = ctxs.map(([t, i, k, dm, rid]) => {
      const sec = ROOMS.find((r) => r.id === rid)!.sector;
      const cell = pl.getRoomDataForDate(i, k, dm, sec)[rid]!;
      return pl.suggestReplacements(t, { roomId: rid, dayKey: k, demi: dm, iso: i, cell });
    });
    expect(plain(calc)).toEqual(o.suggest);
    expect(['Sylvain', 'Wolter', 'Nadia'].map((n) => [n, pl.weekLoad(n, '2027-01-06')])).toEqual(o.weekLoad);
  });
});

describe('5. échanges', () => {
  it('échange du jour, remplacements, libellés', () => {
    for (const [i, attendu] of o.exchangeOn) {
      const calc = ['Nadia', 'Jean Yves', 'Philippe', 'Raphaël', 'Carol', 'Alex', 'Wolter', 'Mas'].map(
        (n) => [P.exchangeOn(S.EXCHANGES, n, i), P.exchangeOn(S.EXCHANGES, n, i, true)],
      );
      expect(calc, i).toEqual(attendu);
    }
    for (const [i, map, ids] of o.exchangeMap) {
      expect(P.exchangeStaffMap(S.EXCHANGES, i)).toEqual(map);
      expect(P.validatedExchangesOn(S.EXCHANGES, i).map((x) => x.id)).toEqual(ids);
    }
    const slots = [
      ['mar', 'astreinteOp'],
      ['mar', 'salle'],
      ['mar', 'zz'],
      ['mar', ''],
      ['iade', '18H'],
      ['iade', 'zz'],
      ['iade', ''],
    ];
    expect(slots.map(([r, c]) => P.slotLabel(r!, c))).toEqual(o.slotLabel);
    expect(S.EXCHANGES.map(P.exchangeTitle)).toEqual(o.exchangeTitle);
  });
  it('contrôle d’un échange proposé', () => {
    const cas: [P.TypePersonnel, string, string, string, string, string, string][] = [
      ['iade', '', '', '', '', '', ''],
      ['iade', 'Nadia', '2027-01-20', '18H', 'Nadia', '2027-01-20', '18H'],
      ['iade', 'Nadia', '2027-01-20', '18H', 'Alex', '2027-01-20', '18H'],
      ['iade', 'Sylvain', '2027-01-12', '18H', 'Alex', '2027-01-12', '16H'],
      ['iade', 'Nadia', '2027-01-06', '18H', 'Alex', '2027-01-07', '18H'],
      ['iade', 'Nadia', '2027-01-09', '18H', 'Alex', '2027-01-10', '18H'],
      ['iade', 'Nadia', '2027-05-06', '18H', 'Alex', '2027-05-06', '14H'],
      ['iade', 'Nadia', '2027-01-25', '18H', 'Alex', '2027-01-25', '16H'],
      ['iade', 'Nadia', '2027-01-27', '14H', 'Alex', '2027-01-27', '18H'],
      ['iade', 'Nadia', '2027-01-27', '18H', 'Alex', '2027-01-27', '14H'],
      ['iade', 'Nadia', '2027-01-27', '18H', 'Alex', '2027-01-29', '18H'],
      ['iade', 'Nadia', '2027-01-27', '18H', 'Alex', '2027-01-27', '18H'],
      ['iade', 'Nadia', '2027-01-27', '18H', 'Cindy', '2027-01-28', '18H'],
      ['iade', 'Nadia', '2027-01-27', '18H', 'Philippe', '2027-01-26', '18H'],
      ['iade', 'Thibault', '2027-01-27', '18H', 'Raphaël', '2027-01-28', '18H'],
      ['mar', 'Guinot', '2027-01-05', 'coroCs', 'Landi', '2027-01-05', 'csApresMidi'],
      ['mar', 'Guinot', '2027-01-05', 'astreinteOp', 'Landi', '2027-01-05', 'csApresMidi'],
      ['mar', 'Guinot', '2027-01-05', 'salle', 'Landi', '2027-01-05', 'astreinte2'],
      ['mar', 'Cuignet', '2027-01-04', 'salle', 'Landi', '2027-01-11', 'salle'],
    ];
    expect(cas.map((a) => pl.exchangeError(...a))).toEqual(o.exchangeError);
    for (const [a, d1, c1, b, d2, c2, err] of o.exchangeErrorGen)
      expect(pl.exchangeError('iade', a, d1, c1, b, d2, c2), `${a} ${d1} ${b} ${d2}`).toBe(err);
  });
  it('vacations MAR interverties à la validation', () => {
    let m = P.applyMarExchange(S.MAR_EXTRA, S.EXCHANGES[3]);
    m = P.applyMarExchange(m, {
      id: 0,
      status: 'validé',
      role: 'mar',
      from: 'Chessa',
      to: 'Perez',
      codeFrom: 'astreinte2',
      dateFrom: '2027-01-05',
      codeTo: 'csCoro',
      dateTo: '2027-01-12',
    });
    m = P.applyMarExchange(m, {
      id: 0,
      status: 'validé',
      role: 'mar',
      from: 'X',
      to: 'Y',
      codeFrom: 'coroCs',
      dateFrom: '2027-01-20',
      codeTo: 'astreinteOp',
      dateTo: '2027-01-21',
    });
    m = P.applyMarExchange(m, { id: 0, status: 'validé', role: 'iade', codeFrom: '18H' });
    expect(m).toEqual(o.applyMarExchange);
    expect(S.MAR_EXTRA['2027-01-05'].astreinteOp).toBe('Wolter'); // l'état d'origine n'est pas modifié
  });
});

describe('6. modifications', () => {
  let id = 1000; // comme dans le script : compteur commun à tous les cas
  const lance = (f: (e: P.EtatPlanning, id: () => number) => P.ResultatModification) => {
    const r = f(etat, () => ++id);
    return { overrides: r.overrides, journal: r.journal.map((l) => [l.cat, l.text]) };
  };
  const autoDe = (iso: IsoDate, k: Jour, dm: Demi) => {
    const c = pl.getRoomDataForDate(iso, k, dm, 'bloc');
    const rid = Object.keys(c).find((r) => c[r]!.auto)!;
    return { rid, cell: c[rid]! };
  };
  it('upsertOverride et setIadeOnce', () => {
    const cas = [
      lance((e, n) =>
        P.upsertOverride(
          e,
          {
            roomId: 's4',
            weekday: 'lundi',
            demi: 'matin',
            parity: 'impaire',
            effectiveFrom: '2026-12-07',
            seed: { chir: 'Rizk', staff: 'IADE 3' },
            patch: { chir: 'Nicolau' },
          },
          n,
        ),
      ),
      lance((e, n) =>
        P.upsertOverride(
          e,
          {
            roomId: 's4',
            weekday: 'lundi',
            demi: 'matin',
            parity: 'impaire',
            effectiveFrom: '2026-12-07',
            seed: { chir: 'Rizk', staff: 'IADE 3' },
            patch: { staff: 'Wolter' },
          },
          n,
        ),
      ),
      lance((e, n) =>
        P.upsertOverride(
          e,
          {
            roomId: 's3',
            weekday: 'lundi',
            demi: 'matin',
            parity: 'impaire',
            effectiveFrom: '2026-11-02',
            seed: { chir: 'Berges', staff: 'Sylvain' },
            patch: { staff: '—' },
          },
          n,
        ),
      ),
      lance((e, n) =>
        P.upsertOverride(
          e,
          {
            roomId: 's6',
            weekday: 'vendredi',
            demi: 'matin',
            parity: 'paire',
            effectiveFrom: '2027-01-15',
            seed: { chir: 'Maurice', staff: 'Wolter', baseStaff: 'MAR 2' },
            patch: { staff: 'Mas', chir: 'Lassave' },
          },
          n,
        ),
      ),
      lance((e, n) =>
        P.upsertOverride(
          e,
          {
            roomId: 's9',
            weekday: 'mardi',
            demi: 'matin',
            parity: 'impaire',
            effectiveFrom: '2027-01-05',
            seed: { chir: 'Bardou', staff: 'MAR 1' },
            patch: { chir: 'Bardou' },
          },
          n,
        ),
      ),
      lance((e, n) => {
        const { rid, cell } = autoDe('2027-01-05', 'mardi', 'matin');
        return P.upsertOverride(
          e,
          {
            roomId: rid,
            weekday: 'mardi',
            demi: 'matin',
            parity: 'impaire',
            effectiveFrom: '2027-01-05',
            seed: cell,
            patch: { staff: 'Sylvain' },
          },
          n,
        );
      }),
      lance((e, n) => {
        const c = pl.getRoomDataForDate('2027-01-13', 'mercredi', 'matin', 'bloc');
        return P.upsertOverride(
          e,
          {
            roomId: 's2',
            weekday: 'mercredi',
            demi: 'matin',
            parity: 'paire',
            effectiveFrom: '2027-01-13',
            seed: c.s2!,
            patch: { staff: 'IADE 1' },
          },
          n,
        );
      }),
      lance((e, n) => {
        const { rid, cell } = autoDe('2027-01-06', 'mercredi', 'apresmidi');
        return P.setIadeOnce(
          e,
          {
            iso: '2027-01-06',
            weekday: 'mercredi',
            parity: 'paire',
            roomId: rid,
            demi: 'apresmidi',
            seed: cell,
            newStaff: cell.baseStaff,
          },
          n,
        );
      }),
    ];
    cas.forEach((c, k) => expect(plain(c), `cas ${k}`).toEqual(o.overrides[k]));
  });
});

describe('7. absences, habilitations, cases', () => {
  it('congés, vacances, habilitations', () => {
    for (const [n, tout, dates] of o.leave) {
      expect(P.getOnLeave(S.LEAVE_REQUESTS, n)).toBe(tout);
      expect(
        ['2027-01-07', '2027-01-12', '2027-01-19', '2027-01-26'].map((i) =>
          P.getOnLeaveAtDate(S.LEAVE_REQUESTS, n, i),
        ),
      ).toEqual(dates);
    }
    expect(
      [
        ['Berges', '2027-01-11'],
        ['Berges', '2027-01-16'],
        ['Bassil', '2027-01-11'],
      ].map(([n, i]) => P.isChirOnVacanceAtDate(S.CHIR_VACANCES, n!, i!)),
    ).toEqual(o.chirVac);
    const sk: [string, boolean, string, string][] = [
      ['Christine', true, 's7', 'Bardou'],
      ['Christine', true, 's3', 'Berges'],
      ['Nadia', true, 's11', 'Monassier'],
      ['Wolter', false, 's3', 'Berges'],
      ['Inconnu', true, 's3', 'Berges'],
      ['Nadia', true, 's1', 'Rien'],
    ];
    expect(sk.map(([n, b, r, c]) => P.skillFor(n, b, { roomId: r, chir: c }))).toEqual(o.skillFor);
    expect(P.skillFor('Nadia', true, null)).toBe(o.skillForNull);
    expect(pl.skillFor('Nadia', true, { roomId: 's11', chir: '' })).toBe(
      P.skillFor('Nadia', true, { roomId: 's11', chir: '' }),
    );
    expect(pl.getOnLeaveAtDate('Sylvain', '2027-01-12')).toBe('Congé annuel');
    expect(pl.staffTypeOfCell({ staff: 'Nadia' })).toBe('iade');
  });
  it('lecture des cases', () => {
    const cells: (P.Cellule | null)[] = [
      null,
      { chir: '', staff: '' },
      { chir: 'Fermé', staff: 'X' },
      { chir: 'Berges', staff: '—' },
      { chir: 'Berges', staff: '' },
      { chir: 'Berges', staff: 'IADE 2' },
      { chir: 'Berges', staff: 'Nadia' },
      { chir: 'Berges', staff: 'MAR 1' },
      { chir: 'Berges', staff: '—', staffType: 'mar' },
      { chir: 'Berges', staff: '', reel: true },
      { chir: 'Berges', staff: '', reel: true, staffType: 'iade' },
      { chir: 'Berges', staff: 'Wolter', reel: true, staffType: 'mar' },
      { chir: 'Berges', staff: 'Natacha + X' },
    ];
    expect(
      cells.map((c) => [P.isOpenSlot(c), c ? P.isStaffMissing(c) : null, c ? P.staffTypeOfCell(c) : null]),
    ).toEqual(o.cells);
    expect(
      ['IADE 3', 'iade12', 'MAR 1', ' MAR  2 ', 'IADE', 'Nadia', '', null].map((t) => [
        P.isGenericStaff(t),
        P.isIadeGeneric(t),
      ]),
    ).toEqual(o.generic);
    const ch: [Partial<P.Cellule> | null, string][] = [
      [null, 'A'],
      [{ staff: 'A' }, 'A'],
      [{ staff: 'B', also: [{ name: 'A', abs: false, hor: undefined }] }, 'A'],
      [{ staff: 'B', also: [{ name: 'A', abs: true, hor: undefined }] }, 'A'],
      [{ staff: 'B' }, 'A'],
    ];
    expect(ch.map(([c, n]) => P.cellHasStaff(c, n))).toEqual(o.cellHasStaff);
    const bloc = ROOMS.filter((r) => r.sector === 'bloc');
    const brut = {
      s3: { chir: 'Berges', staff: 'IADE 2' },
      s4: { chir: 'Rizk', staff: 'IADE 3' },
      s5: { chir: 'Muneton', staff: 'IADE 4' },
      s7: { chir: 'Bardou', staff: 'X' },
      s8: { chir: '', staff: '' },
      s11: { chir: 'Monassier', staff: 'Y' },
    };
    expect(
      plain(['2027-01-11', '2027-01-12'].map((i) => P.applyChirVacances(brut, bloc, i, S.CHIR_VACANCES))),
    ).toEqual(o.applyChirVac);
    const fl: [string, string][] = [
      ['Cindy', '2027-01-26'],
      ['Carol', '2027-01-13'],
      ['Natacha', '2027-01-21'],
      ['Thibault', '2027-01-04'],
      ['Wolter', '2027-01-05'],
      ['X', ''],
    ];
    expect(
      fl.map(([n, i]) => [
        P.requestFlags(S.LEAVE_REQUESTS, S.SOUHAITS, n, i),
        P.marNoWork(S.LEAVE_REQUESTS, n, i),
      ]),
    ).toEqual(o.flags);
  });
});

describe('8. briques de la répartition', () => {
  it('horaires, tirage, affectation, permutations, chirurgiens', () => {
    expect(
      ['18H', '20H', '16H', '14H', '11H45', 'X', ''].map((c) => [
        P.codeClass(c),
        P.autoCodeCover(c),
        P.codeTimes(c),
      ]),
    ).toEqual(o.codeClass);
    expect(['7h45', '18h00', '', 'x', null].map(P.hhmmToNum)).toEqual(o.hhmm);
    expect(['Nadia|ortho|2027-01-04', '', 'é'].map(P.autoNoise)).toEqual(o.noise);
    expect(
      [
        [
          [1, 2],
          [2, 1],
        ],
        [
          [4, 1, 3],
          [2, 0, 5],
          [3, 2, 2],
        ],
        [
          [5, 9, 1, 8],
          [10, 3, 2, 7],
        ],
        [
          [1e6, 1e6, 3000],
          [1, 1e6, 3000],
        ],
      ].map(P.hungarianAssign),
    ).toEqual(o.hungarian);
    expect([['a', 'b', 'a'], [], ['x']].map((l) => P.autoPerms(l))).toEqual(o.perms);
    expect(['Berges / Pelissier', 'FIV Tourné', '', null, 'Rien'].map((t) => P.chirNamesInText(t))).toEqual(
      o.chirNames,
    );
    expect(
      [
        ['s3', 'Berges'],
        ['s1', 'Lanfrey'],
        ['s11', ''],
        ['coro1', ''],
        ['s1', 'Rien'],
      ].map(([r, c]) => P.skillIndexForCell(r!, c)),
    ).toEqual(o.skillIndex);
    expect([' iade  3 ', 'IADE 10'].map(P.autoLabelKey)).toEqual(o.labelKey);
  });
});

describe('9. planning réel et fiche horaire', () => {
  const noms = [
    'Philippe',
    'Sylvain',
    'Nadia',
    'Carol',
    'Alex',
    'Nathalie',
    'Jean Yves',
    'Christine',
    'Raphaël',
    'Cindy',
    'Sébastien',
    'Thibault',
    'Natacha',
    'Nouvelle IADE',
  ];
  it('salles tenues, jours et codes du réel', () => {
    for (const [i, attendu] of o.reelRooms) expect(pl.reelRooms(i)).toEqual(attendu);
    expect(['2026-01-05', '2027-12-08', '2028-01-04', '', null].map((i) => !!pl.reelDay(i))).toEqual(
      o.reelDay,
    );
    expect(['2026-01-05', '2028-01-02', '2028-01-03', '', null].map(P.reelOn)).toEqual(o.reelOn);
    expect(
      [
        { a: 705, d: 1080 },
        { a: 465, d: 1185 },
        { a: 465, d: 1080 },
        { a: 465, d: 960 },
        { a: 465, d: 840 },
        { a: 465, d: 600 },
      ].map(P.reelCode),
    ).toEqual(o.reelCode);
    expect([0, 465, 1185, 61].map(P.reelHm)).toEqual(o.reelHm);
    expect(plain([null, 0, S.j6.R26R.d['2026-01-05'].s1].map((v) => P.reelCell(etat.reel, v)))).toEqual(
      o.reelCell,
    );
    const pm = S.j6.R26R.pm;
    const demis = Object.keys(pm)
      .slice(0, 3)
      .flatMap((i) =>
        Object.keys(pm[i]).map((rid) => [
          i,
          rid,
          P.reelDemi(etat.reel, i, etat.reel.d[i]!, rid, 'apresmidi'),
          P.reelDemi(etat.reel, i, etat.reel.d[i]!, rid, 'matin'),
        ]),
      );
    expect(demis).toEqual(o.reelDemi);
    expect({
      s: etat.reel.s.length,
      d: Object.keys(etat.reel.d).length,
      pm: etat.reel.pm['2027-12-07'] || null,
      days: Object.keys(etat.reelJours).length,
    }).toEqual(o.fusion);
  });
  it('cases de la fiche horaire et index du tableur', () => {
    for (const [i, attendu] of o.ficheDay)
      expect(plain(noms.map((n) => pl.ficheDay(n, i))), i).toEqual(attendu);
    const idx = plain(pl.ficheIndex());
    expect(idx.first).toEqual(o.ficheIdx.first);
    expect(
      Object.fromEntries(Object.entries(idx.d).filter(([i]) => i < '2026-01-20' || i >= '2027-12-01')),
    ).toEqual(o.ficheIdx.d);
  });
  it('bilans du mois, congés, fiche du mois', () => {
    for (const [y, m, attendu] of o.reelMonth)
      expect(plain(IADE_TEAM.map((p) => pl.reelMonth(p, y, m))), `${y}-${m}`).toEqual(attendu);
    expect(IADE_TEAM.map((p) => pl.reelCaDays(p, '2026-01-01', '2026-05-31'))).toEqual(o.reelCaDays);
    const mois = [
      [2026, 0],
      [2026, 1],
      [2026, 2],
      [2026, 3],
    ] as const;
    mois.forEach(([y, m], k) => expect(plain(pl.ficheData(y, m)), `${y}-${m}`).toEqual(o.ficheData[k]));
  });
  it('formats et saisie', () => {
    expect(
      [
        { hh: 11, mm: 45 },
        { hh: 20, mm: null },
        { hh: 18, mm: null },
        { hh: 7, mm: null },
        { hh: 16, mm: 30 },
      ].map(P.ficheTimes),
    ).toEqual(o.ficheTimes);
    expect(
      [0, 1, 6.25, 10.5, -2.75, 0.999].map((h) => [P.ficheDur(h), P.ficheH(h), P.ficheEcart(h)]),
    ).toEqual(o.fmt);
    expect([0, 465, 1185.6].map(P.ficheHM)).toEqual(o.ficheHM);
    expect(['2026-01-05', '2026-08-15'].map(P.ficheDateLabel)).toEqual(o.ficheDateLabel);
    const lab: [P.CaseFiche, string][] = [
      [{ t: 'CA' }, '2026-03-10'],
      [{ t: 'CA' }, '2026-07-10'],
      [{ t: 'REC', h: 3.5 }, '2026-03-10'],
      [{ t: 'REC', h: 3.5, est: true }, '2026-03-10'],
      [{ t: 'RECF', lab: '12/05' }, 'x'],
      [{ t: 'RECF' }, 'x'],
      [{ t: 'AM' }, 'x'],
      [{ t: 'W' }, 'x'],
      [{ t: '' }, 'x'],
    ];
    expect(lab.map(([c, i]) => P.ficheLabel(c, i))).toEqual(o.ficheLabel);
    expect(o.ficheParse.map(([v]: [string]) => [v, P.ficheParseInput(v) ?? 'undefined'])).toEqual(
      o.ficheParse.map(([v, r]: [string, unknown]) => [v, r === 'undefined' ? 'undefined' : r]),
    );
    expect(['Raphaël', null, 'jean-yves'].map(P.ficheNorm)).toEqual(o.ficheNorm);
    expect(
      [
        ['Christine', '2026-06-30', 18],
        ['Christine', '2026-07-01', 18],
        ['Nadia', '2026-01-01', 30.75],
      ].map(([n, i, b]) => P.ficheContrat(n as string, i as string, b as number)),
    ).toEqual(o.ficheContrat);
    expect(
      [
        ['Christine', '2026-02-03'],
        ['Nadia', '2026-02-07'],
        ['Sylvain', '2026-02-03'],
      ].map(([n, i]) => pl.ficheEst(n!, i!)),
    ).toEqual(o.ficheEst);
    expect(
      [
        ['Sylvain', '2026-02-03'],
        ['Nadia', '2026-03-04'],
        ['Inconnu', '2026-03-04'],
      ].map(([n, i]) => pl.ficheHabit(n!, i!)),
    ).toEqual(o.ficheHabit);
    expect(
      [
        [2026, 1],
        [2026, 5],
      ].map(([y, m]) => P.ficheWeeks(y!, m!)),
    ).toEqual(o.ficheWeeks);
  });
});
