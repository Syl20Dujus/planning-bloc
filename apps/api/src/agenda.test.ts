/** Abonnement à l'agenda (étape 7c) : lien privé par personne, révocable, flux .ics public par jeton. */
import { beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from './app.js';
import { ouvrirBase, type Base } from './db/client.js';
import { connecter, creerPersonne } from './test-outils.js';

describe('abonnement agenda', () => {
  let app: FastifyInstance;
  let db: Base;
  let nadia: string;

  beforeEach(async () => {
    db = await ouvrirBase(':memory:');
    app = buildApp({ db, maintenant: () => new Date('2027-03-15T09:00:00Z') });
    await creerPersonne(db, { identifiant: 'nadia', nom: 'Nadia' });
    await creerPersonne(db, { identifiant: 'bloc', nom: 'Bloc', categorie: 'bloc', mode: 'editeur_bloc' });
    nadia = await connecter(app, 'nadia');
  });

  const lien = (cookie: string, method: 'GET' | 'POST' | 'DELETE' = 'GET') =>
    app.inject({ method, url: '/api/agenda/lien', headers: { cookie } });
  const flux = (jeton: string) => app.inject({ method: 'GET', url: `/api/agenda/${jeton}.ics` });

  it('connexion requise pour gérer son lien', async () => {
    expect((await app.inject({ method: 'GET', url: '/api/agenda/lien' })).statusCode).toBe(401);
    expect((await app.inject({ method: 'POST', url: '/api/agenda/lien' })).statusCode).toBe(401);
  });

  it('création, flux .ics, renouvellement qui révoque l’ancien lien, suppression', async () => {
    expect((await lien(nadia)).json()).toEqual({ actif: false });
    const cree = await lien(nadia, 'POST');
    expect(cree.statusCode).toBe(200);
    const { jeton, creeLe } = cree.json() as { jeton: string; creeLe: string };
    expect(jeton).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(creeLe).toBe('2027-03-15T09:00:00.000Z');
    expect((await lien(nadia)).json()).toEqual({ actif: true, creeLe });

    const ics = await flux(jeton);
    expect(ics.statusCode).toBe(200);
    expect(ics.headers['content-type']).toBe('text/calendar; charset=utf-8');
    expect(ics.headers['cache-control']).toBe('private, max-age=900');
    expect(ics.body).toContain('BEGIN:VCALENDAR');
    expect(ics.body).toContain('X-WR-CALNAME:Planning bloc — Nadia');
    expect(ics.body).toContain('BEGIN:VEVENT');
    // 2 semaines passées : premier jour du flux le lundi 1er mars 2027
    expect(ics.body).toMatch(/DTSTART;VALUE=DATE:2027030[1-5]|DTSTART:2027030[1-5]/);

    const autre = (await lien(nadia, 'POST')).json() as { jeton: string };
    expect(autre.jeton).not.toBe(jeton);
    expect((await flux(jeton)).statusCode).toBe(404);
    expect((await flux(autre.jeton)).statusCode).toBe(200);

    expect((await lien(nadia, 'DELETE')).statusCode).toBe(204);
    expect((await lien(nadia)).json()).toEqual({ actif: false });
    expect((await flux(autre.jeton)).statusCode).toBe(404);
  });

  it('jeton mal formé ou inconnu : 404 ; personne hors équipes : agenda vide', async () => {
    expect((await app.inject({ method: 'GET', url: '/api/agenda/abc.ics' })).statusCode).toBe(404);
    expect((await flux('x'.repeat(43))).statusCode).toBe(404);
    const bloc = await connecter(app, 'bloc');
    const { jeton } = (await lien(bloc, 'POST')).json() as { jeton: string };
    const ics = await flux(jeton);
    expect(ics.statusCode).toBe(200);
    expect(ics.body).not.toContain('BEGIN:VEVENT');
  });
});
