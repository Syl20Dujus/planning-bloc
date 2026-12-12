/**
 * Routes MAR (étape 6c) : vacations hors salles, jours OFF, statut et quotité. Droits : vacations et OFF pour le MAR
 * référent et les cadres IADE ; profils pour le MAR référent seul ; journal en base.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from './app.js';
import { ouvrirBase, type Base } from './db/client.js';
import { connecter, creerPersonne } from './test-outils.js';

describe('MAR', () => {
  let app: FastifyInstance;
  let db: Base;
  let cadre: string;
  let marRef: string;
  let marLecteur: string;
  let bloc: string;

  beforeEach(async () => {
    db = await ouvrirBase(':memory:');
    app = buildApp({ db });
    await creerPersonne(db, { identifiant: 'cadre', nom: 'Cadre', mode: 'editeur_iade1' });
    await creerPersonne(db, { identifiant: 'ref', nom: 'Référent', categorie: 'mar', mode: 'editeur_mar' });
    await creerPersonne(db, { identifiant: 'landi', nom: 'Landi', categorie: 'mar', mode: 'lecteur_mar' });
    await creerPersonne(db, {
      identifiant: 'bloc',
      nom: 'Cadre de bloc',
      categorie: 'bloc',
      mode: 'editeur_bloc',
    });
    [cadre, marRef, marLecteur, bloc] = (await Promise.all(
      ['cadre', 'ref', 'landi', 'bloc'].map((i) => connecter(app, i)),
    )) as [string, string, string, string];
  });

  const appel = (cookie: string, method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown) =>
    app.inject({ method, url, headers: { cookie }, ...(payload ? { payload: payload as object } : {}) });

  it('vacations : référent et cadres IADE, week-end pré-rempli, journal', async () => {
    const v = { date: '2027-06-05', cle: 'astreinteOp', valeur: 'Landi' };
    expect(
      (await app.inject({ method: 'POST', url: '/api/planning/mar/vacations', payload: v })).statusCode,
    ).toBe(401);
    expect((await appel(marLecteur, 'POST', '/api/planning/mar/vacations', v)).statusCode).toBe(403);
    expect((await appel(bloc, 'POST', '/api/planning/mar/vacations', v)).statusCode).toBe(403);
    expect(
      (await appel(marRef, 'POST', '/api/planning/mar/vacations', { ...v, cle: 'garde' })).statusCode,
    ).toBe(400);
    const r = await appel(marRef, 'POST', '/api/planning/mar/vacations', v);
    expect(r.statusCode).toBe(200);
    const m = r.json().donnees.marExtra;
    expect(m['2027-06-05'].astreinteOp).toBe('Landi');
    expect(m['2027-06-06'].astreinte2).toBe('Landi');
    // même valeur : rien ne change ; un cadre IADE peut aussi modifier
    expect((await appel(cadre, 'POST', '/api/planning/mar/vacations', v)).json().donnees.marExtra).toEqual(m);
    const c = await appel(cadre, 'POST', '/api/planning/mar/vacations', { ...v, valeur: '' });
    expect(c.json().donnees.marExtra['2027-06-05'].astreinteOp).toBe('');
    const j = (await appel(cadre, 'GET', '/api/planning/journal')).json();
    expect(JSON.stringify(j)).toContain('Astreinte op le 05/06/2027 : non attribué → Landi');
  });

  it('jours OFF : MAR connus seulement', async () => {
    const r = await appel(marRef, 'PUT', '/api/planning/mar/off', {
      date: '2027-06-07',
      off: ['Landi', 'Wolter'],
    });
    expect(r.json().donnees.marExtra['2027-06-07'].off).toEqual(['Landi', 'Wolter']);
    expect(
      (await appel(marRef, 'PUT', '/api/planning/mar/off', { date: '2027-06-07', off: ['Inconnu'] }))
        .statusCode,
    ).toBe(400);
    expect(
      (await appel(marLecteur, 'PUT', '/api/planning/mar/off', { date: '2027-06-07', off: [] })).statusCode,
    ).toBe(403);
    const same = await appel(cadre, 'PUT', '/api/planning/mar/off', {
      date: '2027-06-07',
      off: ['Wolter', 'Landi'],
    });
    expect(same.json().donnees.marExtra['2027-06-07'].off).toEqual(['Landi', 'Wolter']);
  });

  it('statut et quotité : MAR référent seulement', async () => {
    const p = { name: 'Landi', statut: 'assistant', quotite: 80 };
    expect((await appel(cadre, 'PUT', '/api/planning/mar/profils', p)).statusCode).toBe(403);
    expect((await appel(marRef, 'PUT', '/api/planning/mar/profils', { ...p, quotite: 120 })).statusCode).toBe(
      400,
    );
    const r = await appel(marRef, 'PUT', '/api/planning/mar/profils', p);
    expect(r.json().donnees.marProfils).toEqual({ Landi: { statut: 'assistant', quotite: 80 } });
    expect((await appel(marRef, 'PUT', '/api/planning/mar/profils', p)).json().donnees.marProfils).toEqual({
      Landi: { statut: 'assistant', quotite: 80 },
    });
    expect((await appel(marLecteur, 'GET', '/api/planning')).json().donnees.marProfils.Landi.quotite).toBe(
      80,
    );
  });
});
