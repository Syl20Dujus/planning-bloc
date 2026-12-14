/** Équipe chirurgicale (étape 8b) : congés et spécialités, éditeurs seulement, journal en base. */
import { beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from './app.js';
import { ouvrirBase, type Base } from './db/client.js';
import { journal } from './db/schema.js';
import { connecter, creerPersonne } from './test-outils.js';

describe('équipe chirurgicale', () => {
  let app: FastifyInstance;
  let db: Base;
  let bloc: string;
  let lecteur: string;

  beforeEach(async () => {
    db = await ouvrirBase(':memory:');
    app = buildApp({ db });
    await creerPersonne(db, {
      identifiant: 'bloc',
      nom: 'Cadre de bloc',
      categorie: 'bloc',
      mode: 'editeur_bloc',
    });
    await creerPersonne(db, { identifiant: 'iade', nom: 'Iade', mode: 'lecteur_iade' });
    [bloc, lecteur] = (await Promise.all(['bloc', 'iade'].map((i) => connecter(app, i)))) as [string, string];
  });

  const appel = (cookie: string, method: 'POST' | 'PUT' | 'DELETE', url: string, payload?: unknown) =>
    app.inject({ method, url, headers: { cookie }, ...(payload ? { payload: payload as object } : {}) });
  const textes = async () => (await db.select().from(journal)).map((l) => l.texte);

  it('congé : ajouté, refusé si incohérent, annulé ; journal', async () => {
    const v = { name: 'Bassil', debut: '2028-03-06', fin: '2028-03-10' };
    expect((await appel(lecteur, 'POST', '/api/planning/chirurgiens/conges', v)).statusCode).toBe(403);
    const r = await appel(bloc, 'POST', '/api/planning/chirurgiens/conges', v);
    expect(r.statusCode).toBe(200);
    expect(r.json().donnees.chirVacances).toEqual([{ id: '1', ...v }]);
    const refus = await appel(bloc, 'POST', '/api/planning/chirurgiens/conges', { ...v, fin: '2028-03-01' });
    expect([refus.statusCode, refus.json().erreur]).toEqual([400, 'La fin du congé précède son début.']);
    expect((await appel(bloc, 'DELETE', '/api/planning/chirurgiens/conges/9')).statusCode).toBe(400);
    const a = await appel(bloc, 'DELETE', '/api/planning/chirurgiens/conges/1');
    expect(a.json().donnees.chirVacances).toEqual([]);
    expect(await textes()).toEqual([
      'Congé chirurgien : Dr Bassil du 06/03/2028 au 10/03/2028 — créneaux fermés',
      'Congé chirurgien annulé : Dr Bassil — créneaux rouverts',
    ]);
  });

  it('spécialité : changée une fois, sans effet si identique, valeur contrôlée', async () => {
    const url = '/api/planning/chirurgiens/specialite';
    expect((await appel(lecteur, 'PUT', url, { name: 'Bassil', specialite: 'ortho' })).statusCode).toBe(403);
    expect((await appel(bloc, 'PUT', url, { name: 'Bassil', specialite: 'inconnue' })).statusCode).toBe(400);
    const r = await appel(bloc, 'PUT', url, { name: 'Bassil', specialite: 'ortho' });
    expect(r.json().donnees.specialitesChir).toEqual({ Bassil: 'ortho' });
    await appel(bloc, 'PUT', url, { name: 'Bassil', specialite: 'ortho' });
    expect(await textes()).toEqual(['Spécialité de Dr Bassil : Orthopédie']);
  });
});
