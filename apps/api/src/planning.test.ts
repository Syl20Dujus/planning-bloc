/** Routes du planning (étape 5b) : lecture, affectations, programmation, gabarit, journal, droits. */
import { beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { parityFromDate, parseIsoDate } from '@planning/domain';
import { appDeTest, connecter, creerPersonne } from './test-outils.js';

const LUNDI = '2026-12-07';

describe('planning', () => {
  let app: FastifyInstance;
  let editeur: string;
  let lecteur: string;

  beforeEach(async () => {
    const t = await appDeTest();
    app = t.app;
    await creerPersonne(t.db, { identifiant: 'cadre', mode: 'editeur_iade1' });
    await creerPersonne(t.db, { identifiant: 'iade', mode: 'lecteur_iade' });
    editeur = await connecter(app, 'cadre');
    lecteur = await connecter(app, 'iade');
  });

  const appel = (cookie: string, method: 'GET' | 'POST' | 'DELETE', url: string, payload?: unknown) =>
    app.inject({ method, url, headers: { cookie }, ...(payload ? { payload: payload as object } : {}) });

  it('lecture : connexion requise, état vide au départ', async () => {
    expect((await app.inject({ method: 'GET', url: '/api/planning' })).statusCode).toBe(401);
    const r = await appel(lecteur, 'GET', '/api/planning');
    expect(r.statusCode).toBe(200);
    expect(r.json()).toEqual({ donnees: { overrides: [], casesGabarit: {} } });
  });

  it('affectation : réservée aux éditeurs, validée, enregistrée et journalisée', async () => {
    const corps = { iso: LUNDI, demi: 'matin', roomId: 's1', champ: 'chir', valeur: 'Bassil' };
    expect((await appel(lecteur, 'POST', '/api/planning/affectations', corps)).statusCode).toBe(403);
    const invalide = await appel(editeur, 'POST', '/api/planning/affectations', { ...corps, roomId: 'zz' });
    expect(invalide.statusCode).toBe(400);
    const r = await appel(editeur, 'POST', '/api/planning/affectations', corps);
    expect(r.statusCode).toBe(200);
    const o = r.json().donnees.overrides;
    expect(o).toHaveLength(1);
    expect(o[0]).toMatchObject({
      id: 1,
      roomId: 's1',
      weekday: 'lundi',
      parity: parityFromDate(parseIsoDate(LUNDI)),
      chir: 'Bassil',
      manual: true,
    });
    // relu par un lecteur
    expect((await appel(lecteur, 'GET', '/api/planning')).json().donnees.overrides).toEqual(o);
    // journal : éditeurs seulement, sans identifiant de personne
    expect((await appel(lecteur, 'GET', '/api/planning/journal')).statusCode).toBe(403);
    const j = (await appel(editeur, 'GET', '/api/planning/journal')).json().journal;
    expect(j).toHaveLength(1);
    expect(j[0]).toMatchObject({
      cat: 'chir',
      role: expect.any(String),
      texte: expect.stringContaining('Bassil'),
    });
    expect(j[0]).not.toHaveProperty('personneId');
  });

  it('affectation impossible (week-end) : 409 ; sans effet : rien d’enregistré', async () => {
    const r = await appel(editeur, 'POST', '/api/planning/affectations', {
      iso: '2026-12-05',
      demi: 'matin',
      roomId: 's1',
      champ: 'chir',
      valeur: 'X',
    });
    expect(r.statusCode).toBe(409);
    expect(r.json().erreur).toMatch(/week-end/);
    // même chirurgien qu'au gabarit : aucune ligne de journal, rien d'enregistré
    const r2 = await appel(editeur, 'POST', '/api/planning/affectations', {
      iso: LUNDI,
      demi: 'matin',
      roomId: 's1',
      champ: 'chir',
      valeur: (await lireCase()).chir,
    });
    expect(r2.statusCode).toBe(200);
    expect(r2.json().donnees.overrides).toEqual([]);
  });

  async function lireCase() {
    const { creerPlanning, ETAT_VIDE } = await import('@planning/domain');
    return creerPlanning(ETAT_VIDE).getRoomDataForDate(LUNDI, 'lundi', 'matin', 'bloc').s1!;
  }

  it('affectations successives : identifiants croissants, suppression', async () => {
    const base = { iso: LUNDI, demi: 'matin', champ: 'chir', valeur: 'Bassil' };
    await Promise.all([
      appel(editeur, 'POST', '/api/planning/affectations', { ...base, roomId: 's1' }),
      appel(editeur, 'POST', '/api/planning/affectations', { ...base, roomId: 's2' }),
    ]);
    const o = (await appel(lecteur, 'GET', '/api/planning')).json().donnees.overrides;
    expect(o.map((x: { id: number }) => x.id).sort()).toEqual([1, 2]);
    expect((await appel(lecteur, 'DELETE', '/api/planning/modifications/1')).statusCode).toBe(403);
    expect((await appel(editeur, 'DELETE', '/api/planning/modifications/99')).statusCode).toBe(404);
    const d = await appel(editeur, 'DELETE', '/api/planning/modifications/1');
    expect(d.statusCode).toBe(200);
    expect(d.json().donnees.overrides.map((x: { id: number }) => x.id)).toEqual([2]);
  });

  it('programmation : ajout d’une modification récurrente', async () => {
    const corps = {
      roomId: 's2',
      weekday: 'mardi',
      demi: 'matin',
      parity: 'paire',
      effectiveFrom: '2026-12-08',
      chir: 'Nouveau',
    };
    expect((await appel(lecteur, 'POST', '/api/planning/modifications', corps)).statusCode).toBe(403);
    expect(
      (await appel(editeur, 'POST', '/api/planning/modifications', { ...corps, chir: ' ' })).statusCode,
    ).toBe(400);
    const r = await appel(editeur, 'POST', '/api/planning/modifications', corps);
    expect(r.statusCode).toBe(200);
    expect(r.json().donnees.overrides[0]).toMatchObject({ id: 1, chir: 'Nouveau', staff: '—' });
  });

  it('gabarit : modification de case, validation, droits', async () => {
    const corps = {
      parity: 'impaire',
      day: 'lundi',
      demi: 'matin',
      roomId: 's1',
      action: { type: 'personnel', valeur: 'IADE 3' },
    };
    expect((await appel(lecteur, 'POST', '/api/planning/gabarit', corps)).statusCode).toBe(403);
    expect(
      (await appel(editeur, 'POST', '/api/planning/gabarit', { ...corps, day: 'samedi' })).statusCode,
    ).toBe(400);
    expect(
      (
        await appel(editeur, 'POST', '/api/planning/gabarit', {
          ...corps,
          action: { type: 'basculer', valeur: 'x' },
        })
      ).statusCode,
    ).toBe(400);
    const r = await appel(editeur, 'POST', '/api/planning/gabarit', corps);
    expect(r.statusCode).toBe(200);
    expect(r.json().donnees.casesGabarit['impaire|lundi|matin|s1']).toMatchObject({
      staff: 'IADE 3',
      staffType: 'iade',
    });
    const b = await appel(editeur, 'POST', '/api/planning/gabarit', {
      ...corps,
      action: { type: 'basculer' },
    });
    expect(b.json().donnees.casesGabarit['impaire|lundi|matin|s1']).toMatchObject({ staff: 'MAR 1' });
    const j = (await appel(editeur, 'GET', '/api/planning/journal')).json().journal;
    expect(j.map((l: { cat: string }) => l.cat)).toEqual(['iade', 'iade']);
    expect(j[0].texte).toMatch(/basculé en MAR/);
  });
});
