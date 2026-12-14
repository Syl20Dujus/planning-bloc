/** Module compteurs (étape 7b) : congés payés en deux soldes, fractionnement, contingent, résumé personnel. */
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import * as P from '../index.js';

const lire = (chemin: string) => JSON.parse(readFileSync(new URL(chemin, import.meta.url), 'utf8'));
const S = lire('../planning/__fixtures__/planning-legacy.json').scenario;
const A = lire('../paie/__fixtures__/paie-legacy.json').sorties.ajouts;
const D = (iso: string) => P.parseIsoDate(iso);

const fusion = P.reelFusion2027(S.j6.R26R, S.j6.REEL26.days, S.j7);
const etat: P.EtatPlanning = {
  overrides: S.OVERRIDES,
  exchanges: S.EXCHANGES,
  leaveRequests: [...S.LEAVE_REQUESTS, ...A.demandes],
  souhaits: S.SOUHAITS,
  chirVacances: S.CHIR_VACANCES,
  marExtra: S.MAR_EXTRA,
  reel: fusion.reel,
  reelJours: fusion.jours,
  ficheCorrections: S.PAIE_FICHE,
};
const maintenant = new Date(A.maintenant);
let pl: P.Planning;
let paie: P.Paie;
beforeAll(() => {
  pl = P.creerPlanning(etat);
  paie = P.creerPaie(
    pl,
    { ...P.PAIE_VIDE, ecritures: A.ecritures, soldesDepart: A.soldesDepart },
    { maintenant },
  );
});

/** Personne fictive, sans repos fixe ni date d'entrée : absente du planning réel. */
const X: P.PersonneConges = { name: 'X', repos: [] };
const demande = (type: string, debut: string, fin: string, status: P.StatutDemande = 'validé') =>
  ({ role: 'iade', name: 'X', type, debut, fin, status }) as P.DemandeAbsence;

describe('acquisition des congés payés', () => {
  it('sans absence : comme l’ancienne appli', () => {
    for (const p of P.IADE_TEAM)
      for (const r of ['2026-12-14', '2027-03-15', '2027-06-01', '2028-05-31']) {
        const per = P.cpReferencePeriod(D(r));
        expect([p.name, r, P.acquisitionCp(pl, [], p, per.start, D(r)).acquis]).toEqual([
          p.name,
          r,
          P.cpAcquisPeriode(p, D(r)),
        ]);
      }
  });

  it('arrêt maladie : 20/12 j par mois ; sans solde : rien', () => {
    const am = [demande('Arrêt maladie', '2028-06-01', '2028-06-30')];
    const a = P.acquisitionCp(pl, am, X, D('2028-06-01'), D('2028-08-01'));
    expect(a).toEqual({ acquis: 3.75, mois: 2, retenueMaladie: 0.42, retenueSansSolde: 0 });
    const ss = [demande('Sans solde', '2028-06-01', '2028-06-30')];
    expect(P.acquisitionCp(pl, ss, X, D('2028-06-01'), D('2028-08-01'))).toMatchObject({
      acquis: 2.08,
      retenueSansSolde: 2.08,
    });
    // demande non validée : sans effet
    const attente = [demande('Arrêt maladie', '2028-06-01', '2028-06-30', 'en attente')];
    expect(P.acquisitionCp(pl, attente, X, D('2028-06-01'), D('2028-08-01')).acquis).toBe(4.17);
  });

  it('date d’entrée en cours de période, et fin de mois (31 janvier → 28 février)', () => {
    const p = { ...X, dateEntree: '2029-01-31' };
    expect(P.acquisitionCp(pl, [], p, D('2028-06-01'), D('2029-02-28')).mois).toBe(1);
    expect(P.acquisitionCp(pl, [], p, D('2028-06-01'), D('2029-02-27')).mois).toBe(0);
  });

  it('planning réel : les arrêts et sans solde de la fiche horaire réduisent l’acquisition', () => {
    // le planning réel des tests n'a pas d'arrêt : fiche simulée (juin 2026 en arrêt, juillet sans solde)
    const fiche = {
      ficheDay: (_n: string, iso: string) => ({
        t: iso.startsWith('2026-06') ? 'AM' : iso.startsWith('2026-07') ? 'SS' : '',
      }),
    } as unknown as Pick<P.Planning, 'ficheDay'>;
    // une demande d'arrêt pendant le planning réel est ignorée : la fiche fait foi
    const am = [demande('Arrêt maladie', '2026-08-01', '2026-08-31')];
    expect(P.acquisitionCp(fiche, am, X, D('2026-06-01'), D('2026-09-01'))).toEqual({
      acquis: 3.75,
      mois: 3,
      retenueMaladie: 0.42,
      retenueSansSolde: 2.08,
    });
    expect(P.absenceAcquisition(fiche, am, 'X', '2026-06-15')).toBe('AM');
    expect(P.absenceAcquisition(fiche, am, 'X', '2026-08-03')).toBeNull();
  });
});

describe('fractionnement', () => {
  it.each([
    [20, 0, 0],
    [20, 2, 0],
    [20, 3, 1],
    [20, 4, 1],
    [20, 5, 2],
    [25, 5, 0], // la 5e semaine ne compte pas
    [22, 4, 0],
    [15, 15, 2],
  ])('%s j posés dont %s hors saison → +%s', (pris, hors, attendu) => {
    expect(P.fractionnementCp(pris, hors)).toBe(attendu);
  });
  it('désactivable', () => {
    expect(P.fractionnementCp(20, 10, { ...P.PARAMETRES_COMPTEURS, fractionnement: false })).toBe(0);
  });
});

describe('deux soldes', () => {
  const ref = D('2028-12-14');
  it('période close à prendre, période en cours à côté, mouvements', () => {
    const demandes = [
      demande('Congé annuel', '2028-07-17', '2028-07-28'),
      demande('Congé annuel', '2028-11-06', '2028-11-10'),
      demande('Congé annuel', '2029-02-05', '2029-02-06', 'en attente'),
      demande('Formation', '2028-09-04', '2028-09-08'),
    ];
    const s = P.soldeCp(pl, demandes, X, ref);
    expect(s.precedente).toMatchObject({
      label: '01/06/2027 → 31/05/2028',
      fractionnement: 2,
      pris: 15,
      enAttente: 2,
      reste: 12,
      limite: '2029-05-31',
    });
    expect(s.precedente.acquisition.acquis).toBe(25);
    expect(s.enCours).toMatchObject({
      label: '01/06/2028 → 31/05/2029',
      anticipe: 0,
      utilisablesDes: '2029-06-01',
    });
    expect(s.enCours.acquisition.acquis).toBe(12.5);
    expect(s.mouvements.map((m) => m.jours)).toEqual([25, 2, -10, -5, 12.5]);
    expect(s.mouvements[0]!.libelle).toBe('Acquis du 01/06/2027 au 31/05/2028');
    expect(s.mouvements[2]!.libelle).toMatch(/^Congés posés — juillet 2028$/);
  });

  it('au-delà du solde : anticipation sur la période en cours', () => {
    const demandes = [
      demande('Congé annuel', '2028-07-17', '2028-07-28'),
      demande('Congé annuel', '2028-08-01', '2028-08-31'),
      demande('Congé annuel', '2028-11-06', '2028-11-10'),
    ];
    const s = P.soldeCp(pl, demandes, X, ref);
    expect(s.precedente).toMatchObject({ pris: 38, fractionnement: 0, reste: 0 });
    expect(s.enCours.anticipe).toBe(13);
    expect(s.mouvements.find((m) => m.libelle === 'Jours de fractionnement')).toBeUndefined();
  });
});

describe('contingent annuel', () => {
  const ligne = (date: string, heures: number, kind: P.EcritureComptee['kind'] = 'credit') => ({
    e: { id: date, name: 'X', date, kind, heures },
    detail: '',
    valorise: heures,
  });
  it('jauge, alerte, dépassement et repos obligatoire', () => {
    const ot = {
      partTime: false,
      lines: [ligne('2027-02-01', 100), ligne('2027-03-01', 80), ligne('2027-04-01', 10, 'paiement')],
    };
    expect(P.contingentHeures(ot, 2027)).toEqual({
      annee: 2027,
      faites: 180,
      contingent: 220,
      depassement: 0,
      reposObligatoire: 0,
      alerte: true,
      depuis: null,
    });
    const plus = { ...ot, lines: [...ot.lines, ligne('2027-11-01', 60), ligne('2028-01-02', 50)] };
    expect(P.contingentHeures(plus, 2027)).toMatchObject({
      faites: 240,
      depassement: 20,
      reposObligatoire: 10,
    });
    expect(P.contingentHeures(plus, 2028)).toMatchObject({ faites: 50, alerte: false });
  });
  it('2026 compté depuis les soldes de départ ; rien pour un temps partiel', () => {
    expect(P.contingentHeures({ partTime: false, lines: [] }, 2026)!.depuis).toBe('2026-10-01');
    expect(P.contingentHeures({ partTime: true, lines: [] }, 2027)).toBeNull();
  });
});

describe('compteurs personnels', () => {
  it('réunit congés, heures, contingent et fériés', () => {
    for (const p of P.IADE_TEAM) {
      const c = P.compteursPersonnels(pl, paie, p, maintenant);
      expect(c.conges).toEqual(P.soldeCp(pl, etat.leaveRequests, p, maintenant));
      const ot = paie.ot(p);
      expect(c.heures).toEqual({
        tempsPartiel: ot.partTime,
        reelles: ot.soldeReel,
        aRecuperer: ot.soldeValorise,
        contingent: P.contingentHeures(ot, maintenant.getFullYear()),
      });
      const f = P.ferieRecupSolde(p, etat.leaveRequests, maintenant);
      expect(c.feries).toEqual({
        solde: f.solde,
        report: f.report,
        anneeReport: maintenant.getFullYear() - 1,
        aVenir: f.avenir,
      });
    }
  });
});
