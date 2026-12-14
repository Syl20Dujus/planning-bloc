/* eslint-disable @typescript-eslint/no-explicit-any -- fixtures JSON générées, lues sans typage */
/**
 * Étape 6a : caractérisation de js/07-conges.js (congés payés, congé d'été, dépôt de souhait) contre l'ancien code
 * exécuté sur le scénario synthétique (tools/caracterisation/demandes-legacy.mjs), puis tests unitaires du dépôt et
 * de la décision des demandes, souhaits et échanges.
 */
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import * as P from '../index.js';

const lire = (chemin: string) => JSON.parse(readFileSync(new URL(chemin, import.meta.url), 'utf8'));
const S = lire('../planning/__fixtures__/planning-legacy.json').scenario;
const o = lire('./__fixtures__/demandes-legacy.json').sorties;
const D = (iso: string) => P.parseIsoDate(iso);

const fusion = P.reelFusion2027(S.j6.R26R, S.j6.REEL26.days, S.j7);
const etat: P.EtatPlanning = {
  overrides: S.OVERRIDES,
  exchanges: S.EXCHANGES,
  leaveRequests: [...S.LEAVE_REQUESTS, ...o.congesEte],
  souhaits: S.SOUHAITS,
  chirVacances: S.CHIR_VACANCES,
  marExtra: S.MAR_EXTRA,
  reel: fusion.reel,
  reelJours: fusion.jours,
  ficheCorrections: S.PAIE_FICHE,
};
const equipe: P.PersonneConges[] = o.equipe;
const personne = (n: string | null) => (n ? equipe.find((p) => p.name === n) : undefined);
let pl: P.Planning;
beforeAll(() => {
  pl = P.creerPlanning(etat);
});

describe('congés : caractérisation de js/07', () => {
  it('jours jusqu’à la reprise, ouvrables et ouvrés', () => {
    for (const [d, f, n, r] of o.extendToReturn)
      expect([d, f, n, P.extendToReturn(f, personne(n))]).toEqual([d, f, n, r]);
    for (const [d, f, n, r] of o.joursOuvrables)
      expect([d, f, n, P.joursOuvrables(d, f, personne(n))]).toEqual([d, f, n, r]);
    for (const [d, f, n, r] of o.countJoursOuvres)
      expect([d, f, n, P.countJoursOuvres(personne(n), d, f)]).toEqual([d, f, n, r]);
  });
  it('période de référence et droits acquis', () => {
    for (const [r, s, e, label] of o.cpReferencePeriod) {
      const p = P.cpReferencePeriod(D(r));
      expect([r, P.toIso(p.start), P.toIso(p.end), p.label]).toEqual([r, s, e, label]);
    }
    for (const [r, qui, v] of o.cpAcquis) {
      const p = personne(qui) ?? { name: 'X', repos: [], dateEntree: qui ?? '' };
      expect([r, qui, P.cpAcquisPeriode(p, D(r))]).toEqual([r, qui, v]);
    }
  });
  it('jours pris (validés, en attente), planning réel 2026 compris', () => {
    for (const [r, n, valides, attente] of o.cpPris) {
      const p = personne(n)!;
      expect([r, n, P.cpPrisPeriode(pl, etat.leaveRequests, p, 'validé', D(r))]).toEqual([r, n, valides]);
      expect([r, n, P.cpPrisPeriode(pl, etat.leaveRequests, p, 'en attente', D(r))]).toEqual([r, n, attente]);
    }
  });
  it('congé principal d’été', () => {
    for (const [y, n, r] of o.summerBlock)
      expect([
        y,
        n,
        JSON.parse(JSON.stringify(P.summerBlock(pl, etat.leaveRequests, personne(n)!, y))),
      ]).toEqual([y, n, r]);
  });
  it('rappel d’été : seulement du 1er mars au 31 octobre', () => {
    expect(P.summerAlerts(pl, etat.leaveRequests, equipe, new Date(2027, 1, 20))).toEqual([]);
    expect(P.summerAlerts(pl, etat.leaveRequests, equipe, new Date(2027, 10, 2))).toEqual([]);
    const alertes = P.summerAlerts(pl, etat.leaveRequests, equipe, new Date(2027, 5, 1));
    const sans = o.summerBlock.filter((x: any) => x[0] === 2027 && !x[2].ok).map((x: any) => x[1]);
    expect(alertes.map((a) => a.name)).toEqual(
      sans.filter((n: string) => !(P.FICHE_DEBUT[n]! > '2027-10-31')),
    );
  });
});

describe('souhaits : caractérisation de submitSouhait', () => {
  it('messages d’erreur et dépôts successifs', () => {
    const cfg: P.ConfigSouhaits = { mois: '2027-01', deadline: '2099-12-31', max: 3 };
    let souhaits: P.Souhait[] = S.SOUHAITS.map((x: P.Souhait, i: number) => ({
      id: 900 + i,
      role: 'iade',
      ...x,
    }));
    for (const [mode, name, date, type, err, ajout] of o.souhaits) {
      const role: P.TypePersonnel = mode === 'lecteur_mar' ? 'mar' : 'iade';
      const ctx = {
        editeur: false,
        aujourdhui: '2027-01-01',
        iade: personne(name),
        id: 1000 + souhaits.length,
      };
      const s = { role, name, date, type };
      expect([name, date, P.erreurSouhait(souhaits, cfg, s, ctx)]).toEqual([name, date, err]);
      if (ajout) souhaits = P.deposerSouhait(souhaits, cfg, s, ctx).souhaits;
      else expect(() => P.deposerSouhait(souhaits, cfg, s, ctx)).toThrow(P.SouhaitImpossible);
    }
    const clos: P.ConfigSouhaits = { ...cfg, deadline: '2020-01-01' };
    for (const [mode, err] of o.souhaitsClos)
      expect(
        P.erreurSouhait(
          souhaits,
          clos,
          { role: 'iade', name: 'Natacha', date: '2027-01-28', type: 'Échange envisagé' },
          { editeur: P.estEditeur(mode), aujourdhui: '2027-01-01' },
        ),
      ).toBe(err);
  });
  it('décision, paramètres et bornes du recueil', () => {
    const s0: P.Souhait[] = [
      {
        id: 1,
        role: 'mar',
        name: 'Wolter',
        date: '2027-01-11',
        type: 'Repos souhaité',
        status: 'en attente',
      },
    ];
    const r = P.deciderSouhait(s0, 1, 'accepté')!;
    expect(r.souhaits[0]!.status).toBe('accepté');
    expect(r.journal).toEqual([
      { cat: 'mar', text: 'Souhait accepté : Wolter — Repos souhaité le 11/01/2027' },
    ]);
    expect(P.deciderSouhait(r.souhaits, 1, 'refusé')).toBeNull();
    expect(P.deciderSouhait(s0, 2, 'refusé')).toBeNull();
    const sansRole = P.deciderSouhait([{ ...s0[0]!, role: undefined }], 1, 'refusé')!;
    expect(sansRole.journal[0]!.cat).toBe('iade');
    const c = P.configurerSouhaits(P.CONFIG_SOUHAITS_DEFAUT, { mois: '2027-02', max: 0 });
    expect(c.cfg).toEqual({ mois: '2027-02', deadline: '2026-10-15', max: 3 });
    expect(c.journal[0]!.text).toBe('Souhaits : recueil février 2027, clôture le 15/10/2026, 3 max');
    expect(P.configurerSouhaits(c.cfg, { deadline: '2027-01-10', max: 5 }).cfg).toEqual({
      mois: '2027-02',
      deadline: '2027-01-10',
      max: 5,
    });
    expect(P.bornesMoisSouhaits(c.cfg)).toEqual({ min: '2027-02-01', max: '2027-02-28' });
    expect(P.souhaitsOuverts(P.CONFIG_SOUHAITS_DEFAUT, '2026-10-15')).toBe(true);
    expect(P.joursAvantCloture(P.CONFIG_SOUHAITS_DEFAUT, '2026-10-05')).toBe(10);
    expect(P.souhaitTypes('mar')).toContain('Privilégier consultation matin');
    expect(P.souhaitTypes('iade')).not.toContain('Privilégier consultation matin');
    expect(P.souhaitsUtilises(s0, 'Wolter')).toBe(1);
  });
});

describe('demandes : dépôt et décision', () => {
  const base = {
    role: 'iade',
    name: 'Sylvain',
    type: 'Congé annuel',
    debut: '2027-03-01',
    fin: '2027-03-05',
  } as const;
  it('contrôles du dépôt', () => {
    expect(P.erreurDemande({ ...base, fin: '' })).toBe('Merci de renseigner les deux dates.');
    expect(P.erreurDemande({ ...base, role: 'mar', type: 'Échange' })).toMatch(/onglet Échanges/);
    expect(P.erreurDemande({ ...base, type: 'Jour off' })).toBe('Type de demande inconnu.');
    expect(P.erreurDemande({ ...base, fin: '2027-02-27' })).toBe('La date de fin précède la date de début.');
    expect(P.erreurDemande({ ...base, type: 'Capitalisation heures en plus' })).toBe(
      "Indiquez le nombre d'heures.",
    );
    expect(P.erreurDemande({ ...base, type: 'Capitalisation heures en plus', heures: 2.5 })).toBeNull();
    expect(P.erreurDemande({ ...base, role: 'mar', name: 'Wolter', type: 'Jour off' })).toBeNull();
    expect(P.demandeHeures('mar', 'Capitalisation heures en plus')).toBe(false);
    expect(P.typesDemande('mar')).toContain('Jour off');
    expect(P.aideTypeDemande('Échange')).toMatch(/un jour contre un autre/);
    expect(P.aideTypeDemande('Récupération heures en moins (journée)')).toMatch(/déficit/);
    expect(P.aideTypeDemande('Capitalisation heures en plus')).toMatch(/capitaliser/);
    expect(P.aideTypeDemande('Formation')).toBeNull();
  });
  it('dépôt : identifiant suivant, heures gardées seulement quand elles comptent, journal', () => {
    const r = P.deposerDemande(etat.leaveRequests, { ...base, heures: 3 });
    expect(r.demande).toEqual({ id: 110, ...base, status: 'en attente' });
    expect(r.journal).toEqual([
      { cat: 'iade', text: 'Demande déposée : Sylvain — Congé annuel du 01/03/2027 au 05/03/2027' },
    ]);
    const h = P.deposerDemande([], { ...base, type: 'Récupération heures supplémentaires', heures: 3 });
    expect(h.demande).toMatchObject({ id: 1, heures: 3 });
    expect(() => P.deposerDemande([], { ...base, debut: '' })).toThrow(P.DemandeImpossible);
    expect(P.prochainId([{ id: 'a' }, { id: 4 }, {}])).toBe(5);
  });
  it('retrait d’une demande en attente seulement', () => {
    const r = P.retirerDemande(etat.leaveRequests, 3)!;
    expect(r.leaveRequests).toHaveLength(etat.leaveRequests.length - 1);
    expect(r.journal[0]!.text).toBe('Demande retirée : Cindy — Congé annuel du 25/01/2027 au 05/02/2027');
    expect(P.retirerDemande(etat.leaveRequests, 1)).toBeNull();
  });
  it('refus et validation d’une demande MAR (sans contrôle des postes IADE)', () => {
    const refus = P.deciderDemande(etat, 3, 'refusé')!;
    expect(refus.leaveRequests.find((r) => r.id === 3)!.status).toBe('refusé');
    expect(refus.journal[0]).toEqual({
      cat: 'iade',
      text: 'Demande refusée : Cindy — Congé annuel du 25/01/2027 au 05/02/2027',
    });
    const mar = P.deciderDemande(etat, 7, 'validé')!;
    expect(mar.journal[0]!.text).toBe(
      'Demande validée : Wolter — Demande de ne pas travailler du 05/01/2027 au 06/01/2027',
    );
    expect(P.deciderDemande(etat, 1, 'validé')).toBeNull();
    expect(P.deciderDemande(etat, 999, 'refusé')).toBeNull();
  });
  it('validation d’un congé IADE : confirmation exigée s’il laisse des postes sans IADE', () => {
    // Toute l'équipe IADE absente une semaine : la répartition ne peut plus pourvoir les postes.
    const noms = equipe.map((p) => p.name);
    const toutes: P.DemandeAbsence[] = noms.map((name, i) => ({
      id: 500 + i,
      role: 'iade',
      name,
      type: 'Congé annuel',
      debut: '2027-03-08',
      fin: '2027-03-12',
      status: i === 0 ? 'en attente' : 'validé',
    }));
    const e2 = { ...etat, leaveRequests: toutes };
    let err: unknown;
    try {
      P.deciderDemande(e2, 500, 'validé');
    } catch (e) {
      err = e;
    }
    expect(err).toBeInstanceOf(P.ConfirmationRequise);
    const n = (err as P.ConfirmationRequise).impact.list.length;
    expect(n).toBeGreaterThan(0);
    const r = P.deciderDemande(e2, 500, 'validé', true)!;
    expect(r.leaveRequests[0]!.status).toBe('validé');
    expect(r.journal[0]!.text).toContain(`validée malgré ${n} poste(s) sans IADE (`);
  });
});

describe('échanges : dépôt et décision', () => {
  it('dépôt contrôlé par exchangeError', () => {
    expect(() =>
      P.deposerEchange(pl, etat.exchanges, {
        role: 'iade',
        from: 'Carol',
        dateFrom: '2027-01-18',
        codeFrom: '18H',
        to: 'Carol',
        dateTo: '2027-01-18',
        codeTo: '16H',
      }),
    ).toThrow('Choisissez un collègue différent.');
    const fauxPl = { exchangeError: () => null };
    const r = P.deposerEchange(fauxPl, etat.exchanges, {
      role: 'mar',
      from: 'Wolter',
      dateFrom: '2027-01-19',
      codeFrom: 'astreinteOp',
      to: 'Mas',
      dateTo: '2027-01-20',
      codeTo: 'salle',
      motif: '  famille ',
    });
    expect(r.exchanges.at(-1)).toMatchObject({ id: 6, status: 'en attente', motif: 'famille' });
    expect(r.journal[0]!.text).toBe(
      'Échange déposé : Wolter (19/01/2027, Astreinte op) ⇄ Mas (20/01/2027, Journée en salle)',
    );
  });
  it('validation MAR : les vacations sont interverties ; refus et échange libre', () => {
    const x: P.Echange = {
      id: 7,
      role: 'mar',
      status: 'en attente',
      from: 'Wolter',
      to: 'Mas',
      dateFrom: '2027-01-19',
      codeFrom: 'astreinteOp',
      dateTo: '2027-01-20',
      codeTo: 'salle',
    };
    const e = { exchanges: [x], marExtra: { '2027-01-19': { astreinteOp: 'Wolter' } } };
    const v = P.deciderEchange(e, 7, 'validé')!;
    expect(v.marExtra['2027-01-19']).toMatchObject({ astreinteOp: 'Mas', _ex: { astreinteOp: 'Wolter' } });
    expect(v.journal[0]!.text).toBe(
      'Échange validé : Wolter (19/01/2027, Astreinte op) ⇄ Mas (20/01/2027, Journée en salle)',
    );
    expect(P.deciderEchange({ ...e, exchanges: v.exchanges }, 7, 'refusé')).toBeNull();
    const refus = P.deciderEchange(e, 7, 'refusé')!;
    expect(refus.marExtra).toEqual(e.marExtra);
    expect(refus.journal[0]!.text).toBe('Échange refusé : Wolter ⇄ Mas');
    const libre: P.Echange = { id: 8, role: 'iade', status: 'en attente', from: 'A', to: 'B' };
    expect(P.deciderEchange({ exchanges: [libre], marExtra: {} }, 8, 'validé')!.journal[0]!.text).toBe(
      'Échange validé : A ⇄ B',
    );
  });
});

describe('droits sur les demandes', () => {
  const iade = ['Sylvain', 'Carol'];
  it('décision réservée à l’éditeur de la profession', () => {
    expect(P.peutDecider('editeur_iade2', 'iade')).toBe(true);
    expect(P.peutDecider('editeur_iade2', 'mar')).toBe(false);
    expect(P.peutDecider('editeur_mar', 'mar')).toBe(true);
    expect(P.peutDecider('editeur_bloc', 'iade')).toBe(false);
  });
  it('profession du compte', () => {
    expect(P.professionDuMode('lecteur_iade')).toBe('iade');
    expect(P.professionDuMode('editeur_iade1')).toBe('iade');
    expect(P.professionDuMode('lecteur_mar')).toBe('mar');
    expect(P.professionDuMode('editeur_mar')).toBe('mar');
    expect(P.professionDuMode('lecteur_bloc')).toBeNull();
  });
  it('un lecteur dépose pour lui-même, l’éditeur pour son équipe', () => {
    expect(P.peutDeposerPour({ mode: 'lecteur_iade', nom: 'Sylvain' }, 'iade', 'Sylvain', iade)).toBe(true);
    expect(P.peutDeposerPour({ mode: 'lecteur_iade', nom: 'Sylvain' }, 'iade', 'Carol', iade)).toBe(false);
    expect(P.peutDeposerPour({ mode: 'editeur_iade1', nom: 'Cadre' }, 'iade', 'Carol', iade)).toBe(true);
    expect(P.peutDeposerPour({ mode: 'editeur_iade1', nom: 'Cadre' }, 'iade', 'Inconnu', iade)).toBe(false);
    expect(P.peutDeposerPour({ mode: 'lecteur_mar', nom: 'Sylvain' }, 'iade', 'Sylvain', iade)).toBe(false);
  });
});

describe('aperçu et calendrier', () => {
  it('aperçu d’un congé annuel IADE', () => {
    const p = personne('Sylvain')!;
    const d = { role: 'iade', type: 'Congé annuel', person: p, debut: '2027-07-05', fin: '2027-07-16' };
    const ref = D('2027-03-01');
    const t = P.apercuCongeAnnuel(pl, etat.leaveRequests, d, ref)!;
    const n = P.countJoursOuvres(p, d.debut, d.fin);
    const solde =
      Math.round(
        (P.cpAcquisPeriode(p, ref) - P.cpPrisPeriode(pl, etat.leaveRequests, p, 'validé', ref) - n) * 100,
      ) / 100;
    expect(t).toBe(
      `${n} jour(s) ouvré(s) décompté(s) (repos fixe de Sylvain exclus). Solde acquis après cette demande : ${solde} j. ✓ Couvre le congé principal d'été (12 j ouvrables continus).`,
    );
    expect(P.apercuCongeAnnuel(pl, [], { ...d, fin: '2027-07-06' }, ref)).toMatch(
      /Congé d'été : \d+ j ouvrables continus, il en faut au moins 12/,
    );
    expect(P.apercuCongeAnnuel(pl, [], { ...d, debut: '2027-01-04', fin: '2027-01-05' }, ref)).not.toMatch(
      /été/,
    );
    expect(P.apercuCongeAnnuel(pl, [], { ...d, type: 'Formation' }, ref)).toBeNull();
    expect(P.apercuCongeAnnuel(pl, [], { ...d, person: undefined }, ref)).toBeNull();
    // deux soldes (module compteurs) : reste à prendre avant la limite, anticipation, période suivante
    const soldes = { reste: 15, limite: '2027-05-31', enCours: 4.17 };
    const mars = { ...d, debut: '2027-03-01', fin: '2027-03-05' };
    expect(P.apercuCongeAnnuel(pl, [], mars, ref, soldes)).toContain(
      `Reste à prendre avant le 31/05/2027 après cette demande : ${15 - P.countJoursOuvres(p, mars.debut, mars.fin)} j.`,
    );
    expect(
      P.apercuCongeAnnuel(pl, [], { ...d, debut: '2027-03-01', fin: '2027-04-30' }, ref, soldes),
    ).toMatch(/Dépasse de \d+ j le reste à prendre avant le 31\/05\/2027 : pris par anticipation/);
    expect(P.apercuCongeAnnuel(pl, [], d, ref, soldes)).toContain(
      "Pris sur les jours en cours d'acquisition (4.17 j acquis à ce jour).",
    );
  });
  it('calendrier du mois : décalage du lundi, absents validés, fériés', () => {
    const c = P.calendrierAbsences(etat.leaveRequests, 2027, 0);
    expect(c.decalage).toBe(4); // 1er janvier 2027 : vendredi
    expect(c.jours).toHaveLength(31);
    expect(c.jours[0]).toMatchObject({ iso: '2027-01-01', ferie: "Jour de l'An" });
    const j11 = c.jours.find((j) => j.iso === '2027-01-11')!;
    expect(j11.absents).toBe(
      etat.leaveRequests.filter(
        (r) => r.status === 'validé' && r.debut <= '2027-01-11' && r.fin >= '2027-01-11',
      ).length,
    );
  });
});
