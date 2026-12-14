/** Routes des demandes, échanges et souhaits (étape 6a) : droits, contrôles métier rejoués par le serveur, journal. */
import { beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { ETAT_VIDE, IADE_TEAM, creerPlanning, isoShift, type DemandeAbsence } from '@planning/domain';
import { planningDonnees } from './db/schema.js';
import { buildApp } from './app.js';
import { ouvrirBase, type Base } from './db/client.js';
import { connecter, creerPersonne } from './test-outils.js';

describe('demandes, échanges, souhaits', () => {
  let app: FastifyInstance;
  let db: Base;
  let cadre: string;
  let sylvain: string;
  let carol: string;
  let marRef: string;
  let wolter: string;
  let bloc: string;
  let alex: string;

  beforeEach(async () => {
    db = await ouvrirBase(':memory:');
    app = buildApp({ db, aujourdhui: () => '2026-10-01' });
    await creerPersonne(db, { identifiant: 'cadre', nom: 'Cadre', mode: 'editeur_iade1' });
    await creerPersonne(db, { identifiant: 'sylvain', nom: 'Sylvain' });
    await creerPersonne(db, { identifiant: 'carol', nom: 'Carol' });
    await creerPersonne(db, { identifiant: 'alex', nom: 'Alex' });
    await creerPersonne(db, { identifiant: 'ref', nom: 'Référent', categorie: 'mar', mode: 'editeur_mar' });
    await creerPersonne(db, { identifiant: 'wolter', nom: 'Wolter', categorie: 'mar', mode: 'lecteur_mar' });
    await creerPersonne(db, { identifiant: 'bloc', nom: 'Bloc', categorie: 'bloc', mode: 'editeur_bloc' });
    [cadre, sylvain, carol, marRef, wolter, bloc, alex] = (await Promise.all(
      ['cadre', 'sylvain', 'carol', 'ref', 'wolter', 'bloc', 'alex'].map((i) => connecter(app, i)),
    )) as [string, string, string, string, string, string, string];
  });

  const appel = (cookie: string, method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, payload?: unknown) =>
    app.inject({ method, url, headers: { cookie }, ...(payload ? { payload: payload as object } : {}) });
  const conge = {
    role: 'iade',
    name: 'Sylvain',
    type: 'Congé annuel',
    debut: '2027-03-01',
    fin: '2027-03-05',
  };

  it('dépôt : connexion requise, pour soi seulement (lecteur), validé et journalisé', async () => {
    expect((await app.inject({ method: 'POST', url: '/api/demandes', payload: conge })).statusCode).toBe(401);
    expect((await appel(carol, 'POST', '/api/demandes', conge)).statusCode).toBe(403);
    expect((await appel(bloc, 'POST', '/api/demandes', conge)).statusCode).toBe(403);
    expect((await appel(sylvain, 'POST', '/api/demandes', { ...conge, debut: 'hier' })).statusCode).toBe(400);
    const inv = await appel(sylvain, 'POST', '/api/demandes', { ...conge, fin: '2027-02-01' });
    expect(inv.statusCode).toBe(409);
    expect(inv.json().erreur).toBe('La date de fin précède la date de début.');
    const r = await appel(sylvain, 'POST', '/api/demandes', conge);
    expect(r.statusCode).toBe(200);
    expect(r.json().donnees.leaveRequests).toEqual([{ id: 1, ...conge, status: 'en attente' }]);
    // l'éditeur dépose pour un membre de son équipe, pas pour un inconnu
    expect((await appel(cadre, 'POST', '/api/demandes', { ...conge, name: 'Carol' })).statusCode).toBe(200);
    expect((await appel(cadre, 'POST', '/api/demandes', { ...conge, name: 'Inconnu' })).statusCode).toBe(403);
    const j = (await appel(cadre, 'GET', '/api/planning/journal')).json().journal;
    expect(j.map((l: { texte: string }) => l.texte)).toContain(
      'Demande déposée : Sylvain — Congé annuel du 01/03/2027 au 05/03/2027',
    );
  });

  it('décision : éditeur de la profession, une seule fois ; retrait tant qu’en attente', async () => {
    await appel(sylvain, 'POST', '/api/demandes', conge);
    await appel(sylvain, 'POST', '/api/demandes', { ...conge, debut: '2027-04-05', fin: '2027-04-06' });
    const d = { decision: 'refusé' };
    expect((await appel(sylvain, 'POST', '/api/demandes/1/decision', d)).statusCode).toBe(403);
    expect((await appel(marRef, 'POST', '/api/demandes/1/decision', d)).statusCode).toBe(403);
    expect((await appel(cadre, 'POST', '/api/demandes/9/decision', d)).statusCode).toBe(404);
    const r = await appel(cadre, 'POST', '/api/demandes/1/decision', d);
    expect(r.statusCode).toBe(200);
    expect(r.json().donnees.leaveRequests[0].status).toBe('refusé');
    expect((await appel(cadre, 'POST', '/api/demandes/1/decision', d)).statusCode).toBe(409);
    // retrait
    expect((await appel(carol, 'DELETE', '/api/demandes/2')).statusCode).toBe(403);
    expect((await appel(sylvain, 'DELETE', '/api/demandes/1')).statusCode).toBe(409);
    expect((await appel(sylvain, 'DELETE', '/api/demandes/9')).statusCode).toBe(404);
    const ret = await appel(sylvain, 'DELETE', '/api/demandes/2');
    expect(ret.statusCode).toBe(200);
    expect(ret.json().donnees.leaveRequests).toHaveLength(1);
  });

  it('validation d’un congé qui laisse des postes sans IADE : 409 puis confirmation', async () => {
    const toutes: DemandeAbsence[] = IADE_TEAM.map((p, i) => ({
      id: i + 1,
      role: 'iade',
      name: p.name,
      type: 'Congé annuel',
      debut: '2027-03-08',
      fin: '2027-03-12',
      status: i === 0 ? 'en attente' : 'validé',
    }));
    await db.insert(planningDonnees).values({ cle: 'leaveRequests', valeur: toutes });
    const r = await appel(cadre, 'POST', '/api/demandes/1/decision', { decision: 'validé' });
    expect(r.statusCode).toBe(409);
    expect(r.json().details.confirmation).toBe(true);
    expect(r.json().details.postes.length).toBeGreaterThan(0);
    const ok = await appel(cadre, 'POST', '/api/demandes/1/decision', { decision: 'validé', forcer: true });
    expect(ok.statusCode).toBe(200);
    expect(ok.json().donnees.leaveRequests[0].status).toBe('validé');
  });

  it('échanges : profession du compte, contrôle des créneaux, validation par l’éditeur', async () => {
    // Deux IADE qui travaillent le même jour ouvré, à des horaires différents
    const P = creerPlanning(ETAT_VIDE);
    let jour = '2027-03-01';
    let a = '';
    let b = '';
    for (let i = 0; i < 60 && !a; i++, jour = isoShift(jour, 1)) {
      const sa = P.iadeScheduledCode('Sylvain', jour);
      const sb = P.iadeScheduledCode('Alex', jour);
      if (sa && sb && sa !== sb) [a, b] = [sa, sb];
    }
    jour = isoShift(jour, -1);
    expect(a).not.toBe('');
    const x = { from: 'Sylvain', dateFrom: jour, codeFrom: a, to: 'Alex', dateTo: jour, codeTo: b };
    expect((await appel(bloc, 'POST', '/api/echanges', x)).statusCode).toBe(403);
    expect((await appel(carol, 'POST', '/api/echanges', x)).statusCode).toBe(403);
    expect((await appel(sylvain, 'POST', '/api/echanges', { ...x, to: 'Inconnu' })).statusCode).toBe(409);
    const faux = await appel(sylvain, 'POST', '/api/echanges', { ...x, codeFrom: b, codeTo: a });
    expect(faux.statusCode).toBe(409);
    expect(faux.json().erreur).toMatch(/est prévu\(e\) en/);
    const r = await appel(sylvain, 'POST', '/api/echanges', x);
    expect(r.statusCode).toBe(200);
    expect(r.json().donnees.exchanges[0]).toMatchObject({
      id: 1,
      role: 'iade',
      status: 'en attente',
      motif: '',
      accord: 'attendu',
    });
    // déposé par Sylvain lui-même : Alex doit accepter avant que le cadre valide
    const tot = await appel(cadre, 'POST', '/api/echanges/1/decision', { decision: 'validé' });
    expect(tot.statusCode).toBe(409);
    expect(tot.json().erreur).toBe("En attente de l'accord de Alex.");
    expect((await appel(carol, 'POST', '/api/echanges/1/reponse', { accepte: true })).statusCode).toBe(403);
    expect((await appel(alex, 'POST', '/api/echanges/9/reponse', { accepte: true })).statusCode).toBe(404);
    const oui = await appel(alex, 'POST', '/api/echanges/1/reponse', { accepte: true });
    expect(oui.json().donnees.exchanges[0].accord).toBe('accepté');
    expect((await appel(alex, 'POST', '/api/echanges/1/reponse', { accepte: false })).statusCode).toBe(409);
    expect((await appel(marRef, 'POST', '/api/echanges/1/decision', { decision: 'validé' })).statusCode).toBe(
      403,
    );
    expect((await appel(cadre, 'POST', '/api/echanges/2/decision', { decision: 'validé' })).statusCode).toBe(
      404,
    );
    const v = await appel(cadre, 'POST', '/api/echanges/1/decision', { decision: 'validé' });
    expect(v.json().donnees.exchanges[0].status).toBe('validé');
    expect((await appel(cadre, 'POST', '/api/echanges/1/decision', { decision: 'refusé' })).statusCode).toBe(
      409,
    );
    // un MAR ne peut proposer qu'un échange MAR (Wolter n'a pas d'astreinte ce jour-là)
    const m = await appel(wolter, 'POST', '/api/echanges', {
      from: 'Wolter',
      dateFrom: '2027-03-02',
      codeFrom: 'astreinteOp',
      to: 'Mas',
      dateTo: '2027-03-03',
      codeTo: 'salle',
    });
    expect(m.statusCode).toBe(409);
    expect(m.json().erreur).toMatch(/n'est pas affecté\(e\) en Astreinte op/);

    // Bourse : Sylvain ouvre un créneau à tous, Alex le reprend, le cadre valide
    let j2 = isoShift(jour, 1);
    let a2 = '';
    let b2 = '';
    for (let i = 0; i < 60 && !a2; i++, j2 = isoShift(j2, 1)) {
      const sa = P.iadeScheduledCode('Sylvain', j2);
      const sb = P.iadeScheduledCode('Alex', j2);
      if (sa && sb && sa !== sb) [a2, b2] = [sa, sb];
    }
    j2 = isoShift(j2, -1);
    const offre = { ouvert: true, from: 'Sylvain', dateFrom: j2, codeFrom: a2 };
    expect((await appel(carol, 'POST', '/api/echanges', offre)).statusCode).toBe(403);
    expect((await appel(sylvain, 'POST', '/api/echanges', { ...offre, codeFrom: b2 })).statusCode).toBe(409);
    const o = await appel(sylvain, 'POST', '/api/echanges', offre);
    expect(o.statusCode).toBe(200);
    expect(o.json().donnees.exchanges[1]).toMatchObject({ id: 2, ouvert: true, accord: 'attendu' });
    const reprise = { dateTo: j2, codeTo: b2 };
    expect((await appel(wolter, 'POST', '/api/echanges/2/reprise', reprise)).statusCode).toBe(403);
    expect((await appel(alex, 'POST', '/api/echanges/9/reprise', reprise)).statusCode).toBe(404);
    expect(
      (await appel(alex, 'POST', '/api/echanges/2/reprise', { ...reprise, codeTo: a2 })).statusCode,
    ).toBe(409);
    const pris = await appel(alex, 'POST', '/api/echanges/2/reprise', reprise);
    expect(pris.json().donnees.exchanges[1]).toMatchObject({ to: 'Alex', accord: 'accepté' });
    expect((await appel(carol, 'POST', '/api/echanges/2/reprise', reprise)).statusCode).toBe(409);
    // retrait : l'auteur ou le cadre, tant que ce n'est pas décidé
    expect((await appel(alex, 'DELETE', '/api/echanges/2')).statusCode).toBe(403);
    expect((await appel(sylvain, 'DELETE', '/api/echanges/9')).statusCode).toBe(404);
    expect((await appel(sylvain, 'DELETE', '/api/echanges/1')).statusCode).toBe(409);
    const retrait = await appel(sylvain, 'DELETE', '/api/echanges/2');
    expect(retrait.json().donnees.exchanges).toHaveLength(1);
  });

  it('souhaits : recueil, dépôt, décision et paramètres', async () => {
    const s = { name: 'Sylvain', date: '2026-11-17', type: 'Échange envisagé' };
    expect((await appel(bloc, 'POST', '/api/souhaits', s)).statusCode).toBe(403);
    expect((await appel(carol, 'POST', '/api/souhaits', s)).statusCode).toBe(403);
    const hors = await appel(sylvain, 'POST', '/api/souhaits', { ...s, date: '2026-12-01' });
    expect(hors.statusCode).toBe(409);
    expect(hors.json().erreur).toBe('Les souhaits portent sur novembre 2026 uniquement.');
    const r = await appel(sylvain, 'POST', '/api/souhaits', s);
    expect(r.statusCode).toBe(200);
    expect(r.json().donnees.souhaits[0]).toMatchObject({
      id: 1,
      role: 'iade',
      status: 'en attente',
      comment: '',
    });
    expect(
      (await appel(marRef, 'POST', '/api/souhaits/1/decision', { decision: 'accepté' })).statusCode,
    ).toBe(403);
    expect((await appel(cadre, 'POST', '/api/souhaits/5/decision', { decision: 'accepté' })).statusCode).toBe(
      404,
    );
    const a = await appel(cadre, 'POST', '/api/souhaits/1/decision', { decision: 'accepté' });
    expect(a.json().donnees.souhaits[0].status).toBe('accepté');
    expect((await appel(cadre, 'POST', '/api/souhaits/1/decision', { decision: 'refusé' })).statusCode).toBe(
      409,
    );
    // MAR : souhait d'un MAR, décidé par le référent
    const w = await appel(wolter, 'POST', '/api/souhaits', {
      ...s,
      name: 'Wolter',
      type: 'Privilégier consultation matin',
    });
    expect(w.json().donnees.souhaits[1]).toMatchObject({ id: 2, role: 'mar' });
    expect((await appel(marRef, 'POST', '/api/souhaits/2/decision', { decision: 'refusé' })).statusCode).toBe(
      200,
    );
    // paramètres : cadres IADE et MAR référent ; clôture effective pour les lecteurs seulement
    expect((await appel(sylvain, 'PUT', '/api/souhaits/config', { max: 5 })).statusCode).toBe(403);
    expect((await appel(cadre, 'PUT', '/api/souhaits/config', { mois: '2026-13' })).statusCode).toBe(400);
    const c = await appel(marRef, 'PUT', '/api/souhaits/config', { mois: '2027-01', deadline: '2026-09-30' });
    expect(c.json().donnees.souhaitsCfg).toEqual({ mois: '2027-01', deadline: '2026-09-30', max: 3 });
    const clos = await appel(sylvain, 'POST', '/api/souhaits', { ...s, date: '2027-01-12' });
    expect(clos.json().erreur).toBe('Le recueil est clôturé.');
    expect((await appel(cadre, 'POST', '/api/souhaits', { ...s, date: '2027-01-12' })).statusCode).toBe(200);
  });
});
