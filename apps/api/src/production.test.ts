/** Mise en ligne : limite des connexions, appli web servie par l'API, en-têtes de sécurité, copie de la base. */
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { buildApp } from './app.js';
import { creerLimiteConnexion } from './auth/limite-connexion.js';
import { lireConfig } from './config.js';
import { ouvrirBase } from './db/client.js';
import { copiesEnTrop, nomCopie, sauvegarderBase } from './db/sauvegarde-fichier.js';
import { MDP, creerPersonne } from './test-outils.js';

const tmp = mkdtempSync(join(tmpdir(), 'planning-prod-'));
// Sous Windows, les bases ouvertes par les tests restent verrouillées jusqu'à la fin du processus.
afterAll(() => {
  try {
    rmSync(tmp, { recursive: true, force: true });
  } catch {
    /* dossier temporaire : laissé au système */
  }
});

describe('limite des tentatives de connexion', () => {
  it('5 échecs pour un identifiant ou 50 par adresse, pendant 15 minutes ; un succès efface', () => {
    let t = 0;
    const l = creerLimiteConnexion({ maintenant: () => t });
    for (let i = 0; i < 4; i++) l.echec('Nadia', 'a');
    expect(l.attente('nadia', 'b')).toBe(0);
    l.echec(' NADIA ', 'a');
    expect(l.attente('nadia', 'b')).toBe(15);
    t = 14 * 60_000 + 1;
    expect(l.attente('nadia', 'b')).toBe(1);
    t = 15 * 60_000;
    expect(l.attente('nadia', 'b')).toBe(0);
    for (let i = 0; i < 3; i++) l.echec('carol', 'a');
    l.succes('Carol');
    for (let i = 0; i < 4; i++) l.echec('carol', 'a');
    expect(l.attente('carol', 'a')).toBe(0);
    for (let i = 0; i < 50; i++) l.echec(`x${i}`, 'ip');
    expect([l.attente('autre', 'ip'), l.attente('autre', 'ailleurs')]).toEqual([15, 0]);
  });

  it('la route répond 429 après 5 échecs, même avec le bon mot de passe', async () => {
    const db = await ouvrirBase(':memory:');
    const app = buildApp({ db });
    await creerPersonne(db, { identifiant: 'Nadia' });
    const essai = (motDePasse: string) =>
      app.inject({
        method: 'POST',
        url: '/api/auth/connexion',
        payload: { identifiant: 'Nadia', motDePasse },
      });
    for (let i = 0; i < 5; i++) expect((await essai('mauvais')).statusCode).toBe(401);
    const res = await essai(MDP);
    expect(res.statusCode).toBe(429);
    expect(res.json().erreur).toBe('Trop de tentatives de connexion : réessayez dans 15 minutes.');
  });
});

describe('appli web servie par l’API', () => {
  it('fichiers, retour à index.html, 404 JSON sous /api, en-têtes de sécurité', async () => {
    const web = join(tmp, 'web');
    rmSync(web, { recursive: true, force: true });
    mkdirSync(web, { recursive: true });
    writeFileSync(join(web, 'index.html'), '<!doctype html><title>Planning</title>');
    writeFileSync(join(web, 'app.js'), 'console.log(1)');
    const app = buildApp({ db: await ouvrirBase(':memory:'), dossierWeb: web, derriereProxy: true });
    const racine = await app.inject('/');
    expect(racine.body).toContain('<title>Planning</title>');
    expect(racine.headers['content-security-policy']).toContain("default-src 'self'");
    expect(racine.headers['x-frame-options']).toBe('DENY');
    expect((await app.inject('/app.js')).body).toBe('console.log(1)');
    expect((await app.inject('/historique')).body).toContain('<title>Planning</title>');
    const api = await app.inject('/api/inconnu');
    expect([api.statusCode, api.json()]).toEqual([404, { erreur: 'Introuvable' }]);
    expect((await app.inject({ method: 'POST', url: '/ailleurs' })).statusCode).toBe(404);
    expect((await app.inject('/api/aujourdhui')).headers['x-content-type-options']).toBe('nosniff');
  });

  it('refuse de démarrer sans appli construite', async () => {
    const db = await ouvrirBase(':memory:');
    expect(() => buildApp({ db, dossierWeb: join(tmp, 'absent') })).toThrow(/index\.html introuvable/);
  });
});

describe('configuration', () => {
  it('valeurs de production', () => {
    const c = lireConfig({
      API_HOST: '0.0.0.0',
      TRUST_PROXY: 'true',
      WEB_DIR: '../web/dist',
      COOKIE_SECURE: 'true',
    });
    expect([c.API_HOST, c.TRUST_PROXY, c.WEB_DIR, c.COOKIE_SECURE]).toEqual([
      '0.0.0.0',
      true,
      '../web/dist',
      true,
    ]);
    const d = lireConfig({});
    expect([d.API_HOST, d.TRUST_PROXY, d.WEB_DIR]).toEqual(['localhost', false, undefined]);
  });
});

describe('copie de la base', () => {
  it('nom daté, copie lisible, anciennes copies supprimées', async () => {
    expect(nomCopie(new Date(2027, 0, 4, 3, 5))).toBe('planning-2027-01-04-0305.db');
    expect(
      copiesEnTrop(['planning-2027-01-02-0300.db', 'autre.txt', 'planning-2027-01-01-0300.db'], 1),
    ).toEqual(['planning-2027-01-01-0300.db']);
    const base = join(tmp, 'planning.db');
    const db = await ouvrirBase(base);
    await creerPersonne(db, { identifiant: 'Nadia' });
    const dossier = join(tmp, 'sauvegardes');
    await sauvegarderBase(base, dossier, 2, new Date(2027, 0, 1, 3, 0));
    await sauvegarderBase(base, dossier, 2, new Date(2027, 0, 2, 3, 0));
    const r = await sauvegarderBase(base, dossier, 2, new Date(2027, 0, 3, 3, 0));
    expect(r.supprimees).toEqual(['planning-2027-01-01-0300.db']);
    expect(readdirSync(dossier).sort()).toEqual([
      'planning-2027-01-02-0300.db',
      'planning-2027-01-03-0300.db',
    ]);
    const copie = await ouvrirBase(r.copie);
    expect((await copie.query.personnes.findMany()).map((p) => p.identifiant)).toEqual(['Nadia']);
  });
});
