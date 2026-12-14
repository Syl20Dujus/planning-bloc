/* eslint-disable @typescript-eslint/no-explicit-any -- fixtures JSON générées, lues sans typage */
/**
 * Étape 6b : caractérisation de js/06-paie.js (ancienneté, compteur d'heures, résumé de paie, clôture,
 * régularisations, visas, relevé, export CSV) contre l'ancien code exécuté sur le scénario synthétique
 * (tools/caracterisation/paie-legacy.mjs), puis tests unitaires des actions des cadres.
 */
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import * as P from '../index.js';

const lire = (chemin: string) => JSON.parse(readFileSync(new URL(chemin, import.meta.url), 'utf8'));
const S = lire('../planning/__fixtures__/planning-legacy.json').scenario;
const o = lire('./__fixtures__/paie-legacy.json').sorties;
const A = o.ajouts;
const D = (iso: string) => P.parseIsoDate(iso);
/** Comparaison au format JSON (−0 et 0 confondus, clés absentes). */
const j = (x: unknown) => JSON.parse(JSON.stringify(x));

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
const equipe: P.PersonnePaie[] = P.IADE_TEAM.map((p) =>
  A.reprises[p.name] !== undefined ? { ...p, anciennetePrecedente: A.reprises[p.name] } : p,
);
const maintenant = new Date(A.maintenant);
const donnees: P.DonneesPaie = { ...P.PAIE_VIDE, ecritures: A.ecritures, soldesDepart: A.soldesDepart };
const qui = (n: string) => equipe.find((p) => p.name === n)!;
let pl: P.Planning;
let paie: P.Paie;
beforeAll(() => {
  pl = P.creerPlanning(etat);
  paie = P.creerPaie(pl, donnees, { equipe, maintenant });
});

describe('ancienneté : caractérisation de js/06', () => {
  it('équipe identique à l’ancienne appli', () => {
    expect(equipe.map((p) => [p.name, p.contrat, !!p.flexRepos, p.dateEntree])).toEqual(
      o.equipe.map((p: any) => [p.name, p.contrat, p.flexRepos, p.dateEntree]),
    );
  });
  it('années, anniversaire, paliers', () => {
    for (const [e, r, ans, next] of o.anciennete)
      expect([e, r, P.ancienneteAnnees(e, D(r)), P.toIso(P.nextAnniversary(e, D(r)))]).toEqual([
        e,
        r,
        ans,
        next,
      ]);
    for (const [a, c, pr] of o.paliers)
      expect([a, P.congesAnciennete(a), P.primeAnciennete(a)]).toEqual([a, c, pr]);
  });
  it('reprise et date d’entrée effective', () => {
    expect(equipe.map((p) => [p.name, P.repriseMois(p), P.effectiveEntree(p)])).toEqual(o.entreeEffective);
    expect(P.repriseMois(null)).toBe(0);
    expect(P.ancienneteDe({ name: 'Inconnu', dateEntree: '' }, maintenant)).toBe(0);
    expect(P.ancienneteDe(qui('Sylvain'), maintenant)).toBe(5);
  });
  it('alertes de palier', () => {
    for (const [n, attendu] of o.alertes) expect(P.alertesAnciennete(equipe, n, maintenant)).toEqual(attendu);
    expect(
      P.alertesAnciennete([{ name: 'X', dateEntree: '2007-04-01' }], 30, maintenant).map((a) => a.label),
    ).toEqual(['prime à 20% et +1 jour(s) de congé annuel']);
  });
});

describe('heures supplémentaires : caractérisation de js/06', () => {
  it('mensualisation et temps partiel', () => {
    expect(equipe.map((p) => [p.name, P.dueMonthHours(p), P.isPartTime(p)])).toEqual(o.mensualise);
  });
  it('écritures tirées du planning', () => {
    expect(j(equipe.map((p) => [p.name, P.otPlanningEntries(pl, p)]))).toEqual(o.ecrituresPlanning);
  });
  it('compteur : soldes, majorations, alertes', () => {
    for (const [n, u, r] of o.ot) expect([n, u, j(paie.ot(qui(n), u ?? undefined))]).toEqual([n, u, r]);
  });
  it('jours fériés à récupérer', () => {
    for (const [y, n, v] of o.ferieRecup)
      expect([y, n, P.ferieRecupYear(qui(n), etat.leaveRequests, y, D('2027-03-15'))]).toEqual([y, n, v]);
  });
  it('jours fériés : report de l’année précédente', () => {
    const x = { name: 'X', repos: [] as P.Iade['repos'] };
    const rf = (debut: string): P.DemandeAbsence => ({
      role: 'iade',
      name: 'X',
      type: 'Récupération jour férié',
      debut,
      fin: debut,
      status: 'validé',
    });
    // 2026 : 15 août (samedi) et 1er novembre (dimanche) à récupérer, un seul récupéré en 2026
    const demandes = [rf('2026-09-01'), rf('2027-01-05')];
    expect(P.ferieRecupSolde(x, demandes, D('2026-12-14'))).toMatchObject({
      acquis: 2,
      pris: 1,
      report: 0,
      solde: 1,
    });
    // janvier 2027 : le férié restant de 2026 est reporté, la récupération du 5 janvier le solde
    expect(P.ferieRecupYear(x, demandes, 2027, D('2027-01-10')).solde).toBe(-1);
    expect(P.ferieRecupSolde(x, demandes, D('2027-01-10'))).toMatchObject({
      acquis: 0,
      pris: 1,
      report: 1,
      solde: 0,
    });
    // pas de report avant la première année suivie
    expect(P.ferieRecupSolde(x, [], D('2026-03-01')).report).toBe(0);
  });
  it('solde de départ mal écrit ignoré', () => {
    expect(P.lireSoldeDepart('12h30')).toBeNull();
    expect(P.lireSoldeDepart(undefined)).toBeNull();
    expect(P.lireSoldeDepart('-1:15')).toBe(-1.25);
  });
});

describe('résumé de paie : caractérisation de js/06', () => {
  it('heures prévues et assimilées', () => {
    for (const [y, m, n, v] of o.planned)
      expect([y, m, n, paie.plannedMonthHours(qui(n), y, m)]).toEqual([y, m, n, v]);
    for (const [y, m, n, v] of o.assimil)
      expect([y, m, n, paie.assimilatedMonthHours(qui(n), y, m)]).toEqual([y, m, n, v]);
  });
  it('résumé mensuel', () => {
    for (const [y, m, n, v] of o.resume) {
      const { reel, ...x } = paie.iadeMonthSummary(qui(n), y, m);
      expect([y, m, n, j({ ...x, ...(reel ? { reel } : {}) })]).toEqual([y, m, n, v]);
    }
  });
  it('absences datées, chiffres du mois et relevé', () => {
    for (const [y, m, n, v] of o.absences)
      expect([y, m, n, paie.paieAbsences(qui(n), y, m)]).toEqual([y, m, n, v]);
    for (const [y, m, n, v] of o.live)
      expect([y, m, n, j(paie.paieLive(qui(n), y, m, true))]).toEqual([y, m, n, v]);
    for (const [y, m, n, v] of o.releve)
      expect([y, m, n, paie.releveDays(qui(n), y, m)]).toEqual([y, m, n, v]);
  });
});

describe('fiche horaire après le planning réel (2028) : caractérisation de js/05 + js/10', () => {
  it('jour par jour, d’après le planning du mois', () => {
    const complet = P.creerPlanningComplet(etat);
    for (const [iso, cases] of o.fiche2028 as [string, [string, unknown][]][])
      for (const [n, attendu] of cases)
        expect([iso, n, j(complet.ficheDay(n, iso))]).toEqual([iso, n, attendu]);
    // sans le branchement, la fiche reste vide après le réel
    expect(pl.ficheDay('Cindy', '2028-01-03')).toEqual({ t: '' });
  });
  it('tableau du mois (totaux, écarts au contrat)', () => {
    const complet = P.creerPlanningComplet(etat);
    expect(j(complet.ficheData(2028, 0))).toEqual(o.ficheData2028[0]);
    expect(j(complet.ficheData(2028, 1))).toEqual(o.ficheData2028[1]);
  });
  it('personne hors équipe : case vide', () => {
    expect(P.ficheApresReel(pl, 'Inconnu', '2028-01-04')).toEqual({ t: '' });
  });
  it('férié, récupération, autre absence comptée en congé', () => {
    const dem = (type: string, d: string): P.DemandeAbsence => ({ id: d, role: 'iade', name: 'Cindy', type, debut: d, fin: d, status: 'validé' }); // prettier-ignore
    const c = P.creerPlanningComplet({
      ...P.ETAT_VIDE,
      leaveRequests: [
        dem('Récupération heures supplémentaires', '2028-03-06'),
        dem('Sans solde', '2028-03-07'),
      ],
    });
    expect(c.ficheDay('Cindy', '2028-03-06')).toMatchObject({ t: 'REC', est: true });
    expect(c.ficheDay('Cindy', '2028-03-07')).toMatchObject({ t: 'CA', est: true });
    // Lundi de Pâques : heures comptées seulement pour qui est de repos ce jour-là (règle des fériés)
    const sylvain = c.ficheDay('Sylvain', '2028-04-17');
    expect(sylvain).toMatchObject({ t: 'FERIE', lab: 'Lundi de Pâques' });
    expect(c.ficheDay('Raphaël', '2028-04-17')).toEqual({ t: 'FERIE', lab: 'Lundi de Pâques', h: 0 });
  });
  it('en salle hors roulement et 16H tenu jusqu’à 18 h : heures sup.', () => {
    const idx = (a: boolean) => ({
      Cindy: { m: true, a, rm: { matin: ['S1'], apresmidi: a ? ['S1'] : [] } },
    });
    const faux = (code: string | null, a: boolean) =>
      ({
        etat: P.ETAT_VIDE,
        getOnLeaveAtDate: () => null,
        issueDayIndex: () => idx(a),
        iadeCode: () => code,
        flexCode: () => null,
        codeHoursOn: () => 0,
      }) as unknown as P.Planning;
    expect(P.ficheApresReel(faux(null, false), 'Cindy', '2028-03-08')).toEqual({
      t: 'W',
      a: 465,
      d: 840,
      h: 6.25,
      sup: true,
    });
    expect(P.ficheApresReel(faux('16H', true), 'Cindy', '2028-03-08')).toMatchObject({ d: 1080, sup: true });
    expect(P.ficheApresReel(faux('16H', false), 'Cindy', '2028-03-08')).toMatchObject({ sup: false });
  });
});

describe('clôture, régularisations, visas, export : caractérisation de js/06', () => {
  it('rejoue la séquence de l’ancienne appli', () => {
    const par = 'Cadre IADE';
    const opts = { equipe, maintenant };
    const etapes: unknown[] = [];
    const photo = (lib: string, d: P.DonneesPaie, e: P.EtatPlanning) => {
      const x = P.creerPaie(P.creerPlanning(e), d, opts);
      etapes.push([lib, j(d.clotures), j(x.paiePendingReguls()), x.paieLastClosed()]);
      return x;
    };
    let d = P.creerPaie(pl, donnees, opts).cloturer(2028, 0, par).paie;
    photo('clôture janvier 2028', d, etat);
    expect(() => P.creerPaie(pl, d, opts).cloturer(2028, 0, par)).toThrow(P.PaieImpossible);
    photo('clôture répétée (sans effet)', d, etat);
    const tard: P.EtatPlanning = { ...etat, leaveRequests: [...etat.leaveRequests, A.demandeTardive] };
    const plTard = P.creerPlanning(tard);
    const x = photo('demande tardive', d, tard);
    expect(j(equipe.map((p) => [p.name, x.paieRow(p, 2028, 0)]))).toEqual(o.rowsJanvier);
    expect(x.paiePendingReguls().map(P.paieRegulText)).toEqual(o.regulsTexte);
    expect(x.comptaCsv(2028, 0)).toBe(o.csvJanvier);
    const f = x.cloturer(2028, 1, par);
    expect(f.journal[0]!.text).toBe('Paie — février 2028 clôturé (3 régularisation(s) reprise(s))');
    d = f.paie;
    photo('clôture février 2028 (régularisations reprises)', d, tard);
    expect(() => P.creerPaie(plTard, d, opts).rouvrir(2028, 0)).toThrow('Seule la dernière clôture');
    photo('réouverture de janvier refusée (pas la dernière)', d, tard);
    expect(P.creerPaie(plTard, d, opts).comptaCsv(2028, 1)).toBe(o.csvFevrier);
    const r = P.creerPaie(plTard, d, opts).rouvrir(2028, 1);
    expect(r.journal[0]!.text).toBe('Paie — clôture de février 2028 annulée');
    d = r.paie;
    photo('réouverture février 2028', d, tard);
    expect(etapes).toEqual(o.etapes);
    const v1 = P.creerPaie(plTard, d, opts).viser('2028-01', 'Sylvain', true).paie;
    const v2 = P.creerPaie(plTard, v1, opts).viser('2028-01', 'Nadia', true).paie;
    const v3 = P.creerPaie(plTard, v2, opts).viser('2028-01', 'Nadia', false);
    expect(v3.journal[0]!.text).toBe('Paie — relevé de janvier 2028 non visé : Nadia');
    expect(v3.paie.visas).toEqual(o.visas);
    expect(P.creerPaie(plTard, v3.paie, opts).comptaCsv(2028, 2)).toBe(o.csvMars);
    expect(() => P.creerPaie(plTard, v3.paie, opts).rouvrir(2028, 5)).toThrow('n’est pas clôturé');
  });
  it('mise en forme des valeurs', () => {
    for (const [v, u, s] of o.fmt) expect(P.paieFmtVal(v, u)).toBe(s);
  });
  it('ligne du tableau : visa et absences', () => {
    const d = P.creerPaie(pl, donnees, { equipe, maintenant }).viser('2028-01', 'Sylvain', true).paie;
    const l = P.creerPaie(pl, d, { equipe, maintenant }).ligneCompta(qui('Sylvain'), 2028, 0);
    expect(l.visa).toBe('2027-03-15');
    expect(l.abs).toEqual([['Congé annuel', 4]]);
    expect(l.absTot).toBe(4);
    expect(paie.paieSorted(2028, 0).map((p) => p.name)[0]).toBe('Alex');
    expect(paie.paieClosed(2028, 0)).toBeNull();
    expect(paie.paieReguls('2028-01')).toEqual([]);
  });
});

describe('actions des cadres IADE', () => {
  it('écritures : ajout, refus, suppression', () => {
    const a = P.ajouterEcriture(
      donnees,
      { name: 'Alex', date: '2027-03-10', kind: 'credit', heures: 2, note: ' x ' },
      equipe,
    );
    expect(a.ecriture).toEqual({
      id: 1,
      name: 'Alex',
      date: '2027-03-10',
      kind: 'credit',
      heures: 2,
      note: 'x',
    });
    expect(a.journal[0]!.text).toBe('Heures en plus : Alex — 2 h le 10/03/2027 (x)');
    const b = P.ajouterEcriture(
      a.paie,
      { name: 'Alex', date: '2027-03-11', kind: 'paiement', heures: 1 },
      equipe,
    );
    expect(b.ecriture.id).toBe(2);
    expect(b.journal[0]!.text).toBe('Payées par la comptabilité : Alex — 1 h le 11/03/2027');
    expect(() =>
      P.ajouterEcriture(donnees, { name: 'Zoé', date: '2027-03-10', kind: 'credit', heures: 2 }, equipe),
    ).toThrow('IADE inconnu.');
    expect(() =>
      P.ajouterEcriture(
        donnees,
        { name: 'Alex', date: '2027-03-10', kind: 'x' as P.GenreEcriture, heures: 2 },
        equipe,
      ),
    ).toThrow('Type d’écriture inconnu.');
    expect(() =>
      P.ajouterEcriture(donnees, { name: 'Alex', date: '', kind: 'recup', heures: 2 }, equipe),
    ).toThrow("Indiquez une date et un nombre d'heures.");
    const s = P.supprimerEcriture(b.paie, 1);
    expect(s.paie.ecritures.map((e) => e.id)).toEqual([
      'e1',
      'e2',
      'e3',
      'e4',
      'e5',
      'e6',
      'e7',
      'e8',
      'e9',
      'e10',
      'e11',
      'e12',
      'e13',
      'e14',
      2,
    ]);
    expect(s.journal[0]!.text).toBe('Écriture supprimée : Heures en plus — Alex, 2 h le 10/03/2027');
    expect(() => P.supprimerEcriture(donnees, 'nope')).toThrow('Écriture introuvable.');
  });
  it('aperçu d’une écriture', () => {
    const ap = P.apercuEcriture(pl, donnees, { equipe, maintenant }, qui('Sylvain'), {
      date: '2027-03-09',
      kind: 'credit',
      heures: 10,
    });
    expect(ap!.ligne.detail).toBe('8 h à +25% + 2 h à +50%');
    expect(ap!.ligne.valorise).toBe(13);
    expect(ap!.soldeReel).toBe(20.7);
    expect(
      P.apercuEcriture(pl, donnees, { equipe, maintenant }, qui('Sylvain'), {
        date: '',
        kind: 'credit',
        heures: 1,
      }),
    ).toBeNull();
  });
  it('soldes de départ', () => {
    const a = P.fixerSoldeDepart(P.PAIE_VIDE, 'Alex', '3:15', equipe);
    expect(a.paie.soldesDepart).toEqual({ Alex: '+3:15' });
    expect(a.journal[0]!.text).toBe('Solde de départ des heures : Alex — +3:15');
    expect(P.fixerSoldeDepart(a.paie, 'Alex', '−1:00', equipe).paie.soldesDepart).toEqual({ Alex: '-1:00' });
    const r = P.fixerSoldeDepart(a.paie, 'Alex', ' ', equipe);
    expect(r.paie.soldesDepart).toEqual({});
    expect(r.journal[0]!.text).toBe('Solde de départ des heures : Alex — retiré');
    expect(() => P.fixerSoldeDepart(a.paie, 'Alex', '3h', equipe)).toThrow('format h:mm');
    expect(() => P.fixerSoldeDepart(a.paie, 'Zoé', '1:00', equipe)).toThrow('IADE inconnu.');
  });
  it('corrections de la fiche horaire', () => {
    const c = P.corrigerFiche({}, P.PAIE_VIDE, '2027-02-03', 'Alex', '7:45-18:30')!;
    expect(c.corrections).toEqual({ '2027-02-03|Alex': { t: 'W', a: 465, d: 1110 } });
    expect(c.journal[0]!.text).toBe('Fiche horaire — Alex, 03/02/2027 : 7:45 à 18:30');
    expect(P.corrigerFiche(c.corrections, P.PAIE_VIDE, '2027-02-03', 'Alex', '')!.journal[0]!.text).toBe(
      'Fiche horaire — Alex, 03/02/2027 : retour au planning',
    );
    expect(P.corrigerFiche({}, P.PAIE_VIDE, '2027-02-03', 'Alex', '')).toBeNull();
    expect(P.corrigerFiche({}, P.PAIE_VIDE, '2027-02-03', 'Alex', '-')!.journal[0]!.text).toContain(
      'case vide',
    );
    expect(P.corrigerFiche({}, P.PAIE_VIDE, '2027-02-03', 'Alex', 'REC 10H')!.journal[0]!.text).toContain(
      'REC 10H',
    );
    expect(P.corrigerFiche({}, P.PAIE_VIDE, '2027-02-03', 'Alex', 'CA')!.journal[0]!.text).toContain(': CA');
    expect(() => P.corrigerFiche({}, P.PAIE_VIDE, '2027-02-03', 'Alex', 'n’importe quoi')).toThrow(
      'Saisie non comprise',
    );
    const close = P.creerPaie(pl, donnees, { equipe, maintenant }).cloturer(2027, 1, 'X').paie;
    expect(() => P.corrigerFiche({}, close, '2027-02-03', 'Alex', 'CA')).toThrow('Mois clôturé');
  });
  it('saisie proposée et titre d’une case', () => {
    expect(P.saisieFicheParDefaut(pl, 'Sylvain', '2026-02-03')).toBe('7:45-18:00');
    expect(P.saisieFicheParDefaut(pl, 'Nadia', '2026-02-06')).toBe('REC 3H');
    expect(P.saisieFicheParDefaut(pl, 'Alex', '2026-03-02')).toBe('REPOS');
    expect(P.saisieFicheParDefaut(pl, 'Sylvain', '2026-02-04')).toBe('');
    expect(P.titreCaseFiche('Alex', '2027-02-03')).toMatch(/^Alex — /);
  });
});
