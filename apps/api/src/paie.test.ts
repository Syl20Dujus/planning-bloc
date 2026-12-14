/**
 * Routes de la paie (étape 6b) : planning réel, écritures du compteur d'heures, soldes de départ, clôture et
 * réouverture, visas, corrections de la fiche horaire. Droits : cadres IADE pour tout modifier ; un IADE lecteur ne
 * reçoit que ses propres données ; les autres comptes ne reçoivent rien.
 */
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { eq } from 'drizzle-orm';
import { PAIE_VIDE, reelDepuisFichiers } from '@planning/domain';
import { buildApp } from './app.js';
import { ouvrirBase, type Base } from './db/client.js';
import { personnes } from './db/schema.js';
import { creerMagasin } from './routes/donnees.js';
import { vuePaie } from './routes/paie.js';
import { connecter, creerPersonne } from './test-outils.js';

const scenario = JSON.parse(
  readFileSync(
    new URL('../../../packages/domain/src/planning/__fixtures__/planning-legacy.json', import.meta.url),
    'utf8',
  ),
).scenario;

describe('paie', () => {
  let app: FastifyInstance;
  let db: Base;
  let cadre: string;
  let sylvain: string;
  let marRef: string;

  beforeEach(async () => {
    db = await ouvrirBase(':memory:');
    app = buildApp({ db, maintenant: () => new Date('2027-03-15T10:00:00') });
    await creerPersonne(db, { identifiant: 'cadre', nom: 'Cadre', mode: 'editeur_iade1' });
    await creerPersonne(db, { identifiant: 'sylvain', nom: 'Sylvain' });
    await creerPersonne(db, { identifiant: 'ref', nom: 'Référent', categorie: 'mar', mode: 'editeur_mar' });
    await db.update(personnes).set({ anciennetePrecedente: 2 }).where(eq(personnes.nom, 'Sylvain'));
    [cadre, sylvain, marRef] = (await Promise.all(
      ['cadre', 'sylvain', 'ref'].map((i) => connecter(app, i)),
    )) as [string, string, string];
  });

  const appel = (cookie: string, method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, payload?: unknown) =>
    app.inject({ method, url, headers: { cookie }, ...(payload ? { payload: payload as object } : {}) });
  const ecriture = { name: 'Sylvain', date: '2027-03-02', kind: 'credit', heures: 5, note: 'garde' };

  it('écritures et soldes : cadres IADE seulement, journalisés', async () => {
    expect((await app.inject({ method: 'GET', url: '/api/paie' })).statusCode).toBe(401);
    expect((await appel(sylvain, 'POST', '/api/paie/ecritures', ecriture)).statusCode).toBe(403);
    expect((await appel(marRef, 'POST', '/api/paie/ecritures', ecriture)).statusCode).toBe(403);
    expect((await appel(cadre, 'POST', '/api/paie/ecritures', { ...ecriture, heures: -1 })).statusCode).toBe(
      400,
    );
    const inc = await appel(cadre, 'POST', '/api/paie/ecritures', { ...ecriture, name: 'Inconnu' });
    expect(inc.statusCode).toBe(409);
    const r = await appel(cadre, 'POST', '/api/paie/ecritures', ecriture);
    expect(r.statusCode).toBe(200);
    expect(r.json().paie.ecritures).toEqual([{ id: 1, ...ecriture }]);
    expect(r.json().entrees.Sylvain).toEqual({ dateEntree: '2021-11-01', anciennetePrecedente: 2 });
    await appel(cadre, 'POST', '/api/paie/ecritures', { ...ecriture, name: 'Alex' });
    const s = await appel(cadre, 'PUT', '/api/paie/soldes-depart', { name: 'Sylvain', solde: '12:30' });
    expect(s.json().paie.soldesDepart).toEqual({ Sylvain: '+12:30' });
    expect(
      (await appel(cadre, 'PUT', '/api/paie/soldes-depart', { name: 'Sylvain', solde: 'x' })).statusCode,
    ).toBe(409);
    await appel(cadre, 'PUT', '/api/paie/soldes-depart', { name: 'Alex', solde: '-1:00' });
    // le lecteur ne voit que ses propres données ; le MAR, rien
    const vu = (await appel(sylvain, 'GET', '/api/paie')).json();
    expect(vu.paie.ecritures.map((e: { name: string }) => e.name)).toEqual(['Sylvain']);
    expect(vu.paie.soldesDepart).toEqual({ Sylvain: '+12:30' });
    expect(Object.keys(vu.entrees)).toEqual(['Sylvain']);
    const mar = (await appel(marRef, 'GET', '/api/paie')).json();
    expect(mar.paie).toEqual(PAIE_VIDE);
    expect(mar.entrees).toEqual({});
    // suppression
    expect((await appel(cadre, 'DELETE', '/api/paie/ecritures/9')).statusCode).toBe(409);
    const d = await appel(cadre, 'DELETE', '/api/paie/ecritures/1');
    expect(d.json().paie.ecritures.map((e: { id: number }) => e.id)).toEqual([2]);
    const j = (await appel(cadre, 'GET', '/api/planning/journal')).json().journal;
    expect(j.map((l: { texte: string }) => l.texte)).toEqual(
      expect.arrayContaining([
        'Heures en plus : Sylvain — 5 h le 02/03/2027 (garde)',
        'Solde de départ des heures : Sylvain — +12:30',
        'Écriture supprimée : Heures en plus — Sylvain, 5 h le 02/03/2027',
      ]),
    );
  });

  it('clôture, régularisations reprises, réouverture de la dernière, visas', async () => {
    expect((await appel(sylvain, 'POST', '/api/paie/clotures', { ym: '2028-01' })).statusCode).toBe(403);
    expect((await appel(cadre, 'POST', '/api/paie/clotures', { ym: '2028-13' })).statusCode).toBe(400);
    const c = await appel(cadre, 'POST', '/api/paie/clotures', { ym: '2028-01' });
    expect(c.statusCode).toBe(200);
    const cl = c.json().paie.clotures['2028-01'];
    expect(cl.by).toBe('Cadre');
    expect(cl.at).toBe(new Date('2027-03-15T10:00:00').toISOString());
    expect(cl.snap.Sylvain.due).toBe(151.67);
    expect((await appel(cadre, 'POST', '/api/paie/clotures', { ym: '2028-01' })).statusCode).toBe(409);
    // congé validé après la clôture : régularisation reprise par la clôture suivante
    await appel(cadre, 'POST', '/api/demandes', {
      role: 'iade',
      name: 'Sylvain',
      type: 'Congé annuel',
      debut: '2028-01-24',
      fin: '2028-01-28',
    });
    await appel(cadre, 'POST', '/api/demandes/1/decision', { decision: 'validé', forcer: true });
    const f = await appel(cadre, 'POST', '/api/paie/clotures', { ym: '2028-02' });
    expect(f.json().paie.clotures['2028-02'].reguls.map((r: { k: string }) => r.k)).toEqual(
      expect.arrayContaining(['worked', 'assimil', 'cp']),
    );
    expect((await appel(cadre, 'DELETE', '/api/paie/clotures/2028-01')).statusCode).toBe(409);
    const o = await appel(cadre, 'DELETE', '/api/paie/clotures/2028-02');
    expect(Object.keys(o.json().paie.clotures)).toEqual(['2028-01']);
    // visas
    expect(
      (await appel(cadre, 'PUT', '/api/paie/visas', { ym: '2028-01', name: 'X', vise: true })).statusCode,
    ).toBe(409);
    const v = await appel(cadre, 'PUT', '/api/paie/visas', { ym: '2028-01', name: 'Sylvain', vise: true });
    expect(v.json().paie.visas).toEqual({ '2028-01': { Sylvain: '2027-03-15' } });
    expect((await appel(sylvain, 'GET', '/api/paie')).json().paie).toEqual({
      ecritures: [],
      soldesDepart: {},
      clotures: {},
      visas: { '2028-01': { Sylvain: '2027-03-15' } },
    });
  });

  it('corrections de la fiche horaire', async () => {
    const corr = { date: '2027-02-03', name: 'Sylvain', saisie: '7:45-18:30' };
    expect((await appel(sylvain, 'PUT', '/api/planning/fiche', corr)).statusCode).toBe(403);
    expect((await appel(cadre, 'PUT', '/api/planning/fiche', { ...corr, name: 'Zoé' })).statusCode).toBe(409);
    expect((await appel(cadre, 'PUT', '/api/planning/fiche', { ...corr, saisie: '??' })).statusCode).toBe(
      409,
    );
    const r = await appel(cadre, 'PUT', '/api/planning/fiche', corr);
    expect(r.json().donnees.ficheCorrections).toEqual({ '2027-02-03|Sylvain': { t: 'W', a: 465, d: 1110 } });
    expect(
      (await appel(cadre, 'PUT', '/api/planning/fiche', { ...corr, date: '2027-02-04', saisie: '' })).json()
        .donnees.ficheCorrections,
    ).toEqual({ '2027-02-03|Sylvain': { t: 'W', a: 465, d: 1110 } });
    await appel(cadre, 'POST', '/api/paie/clotures', { ym: '2027-02' });
    const clos = await appel(cadre, 'PUT', '/api/planning/fiche', { ...corr, saisie: 'CA' });
    expect(clos.statusCode).toBe(409);
    expect(clos.json().erreur).toBe('Mois clôturé : la fiche horaire ne se corrige plus.');
  });

  it('planning réel : vide par défaut, chargé en base et relu', async () => {
    expect((await appel(sylvain, 'GET', '/api/reel')).json().reel.reelJours).toEqual({});
    const r = reelDepuisFichiers(scenario.j6, scenario.j7);
    await creerMagasin(db).ecrireReel(r);
    const app2 = buildApp({ db });
    const c2 = await connecter(app2, 'sylvain');
    const lu = (await app2.inject({ method: 'GET', url: '/api/reel', headers: { cookie: c2 } })).json().reel;
    expect(Object.keys(lu.reelJours).length).toBe(Object.keys(r.reelJours).length);
    expect(reelDepuisFichiers(scenario.j6).reelJours).toEqual(scenario.j6.REEL26.days);
  });

  it('vue de la paie selon le compte', () => {
    const paie = {
      ...PAIE_VIDE,
      soldesDepart: { Alex: '+1:00' },
      visas: { '2028-01': { Alex: '2028-02-01' } },
    };
    expect(vuePaie(paie, { mode: 'lecteur_iade', nom: 'Sylvain' })).toEqual({
      ecritures: [],
      soldesDepart: {},
      clotures: {},
      visas: { '2028-01': {} },
    });
    expect(vuePaie(paie, { mode: 'editeur_iade2', nom: 'X' })).toBe(paie);
    expect(vuePaie(paie, { mode: 'editeur_bloc', nom: 'X' })).toBe(PAIE_VIDE);
  });
});
