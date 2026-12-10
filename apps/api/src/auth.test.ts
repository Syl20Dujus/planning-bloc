import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { eq } from 'drizzle-orm';
import legacy from '../../../packages/domain/src/comptes/__fixtures__/comptes-legacy.json';
import type { Base } from './db/client.js';
import { personnes, sessions } from './db/schema.js';
import { estArgon2, verifier } from './auth/mots-de-passe.js';
import { personneDeSession, ouvrirSession, DUREE_SESSION_MS } from './auth/sessions.js';
import { MDP, appDeTest, connecter, creerPersonne } from './test-outils.js';

let app: FastifyInstance;
let db: Base;
beforeAll(async () => {
  ({ app, db } = await appDeTest());
  await creerPersonne(db, {
    identifiant: 'nadia',
    telephone: 'tél. de test',
    courriel: 'nadia@exemple.test',
  });
});
afterAll(() => app.close());

const connexion = (identifiant: string, motDePasse: string) =>
  app.inject({ method: 'POST', url: '/api/auth/connexion', payload: { identifiant, motDePasse } });

describe('connexion', () => {
  it('ouvre une session : cookie httpOnly, SameSite strict, sans empreinte dans la réponse', async () => {
    const res = await connexion('Nadia', MDP);
    expect(res.statusCode).toBe(200);
    const c = res.cookies.find((x) => x.name === 'session');
    expect(c).toMatchObject({ httpOnly: true, sameSite: 'Strict', path: '/' });
    expect(res.json().personne).toMatchObject({
      identifiant: 'nadia',
      modeLibelle: 'Lecteur IADE',
      aMotDePasse: true,
    });
    expect(res.body).not.toContain('argon2');
    const [s] = await db.select().from(sessions);
    expect(s?.id).not.toBe(c?.value);
  });
  it('même réponse pour un mauvais mot de passe et un identifiant inconnu', async () => {
    const a = await connexion('nadia', 'mauvais');
    const b = await connexion('inconnu', 'mauvais');
    expect(a.statusCode).toBe(401);
    expect(b.statusCode).toBe(401);
    expect(a.json()).toEqual(b.json());
  });
  it('compte sans mot de passe : connexion impossible', async () => {
    await creerPersonne(db, { identifiant: 'sansmdp', motDePasseHash: null });
    expect((await connexion('sansmdp', MDP)).statusCode).toBe(401);
  });
  it('corps invalide → 400 avec le détail des champs', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/connexion',
      payload: { identifiant: '' },
    });
    expect(res.statusCode).toBe(400);
    expect(
      res
        .json()
        .details.map((d: { champ: string }) => d.champ)
        .sort(),
    ).toEqual(['identifiant', 'motDePasse']);
  });
});

describe('session courante et déconnexion', () => {
  it('moi : 401 sans cookie, la personne avec', async () => {
    expect((await app.inject({ method: 'GET', url: '/api/auth/moi' })).statusCode).toBe(401);
    const cookie = await connecter(app, 'nadia');
    const res = await app.inject({ method: 'GET', url: '/api/auth/moi', headers: { cookie } });
    expect(res.json().personne).toMatchObject({ identifiant: 'nadia', courriel: 'nadia@exemple.test' });
  });
  it('cookie inconnu = non connecté', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/auth/moi',
      headers: { cookie: 'session=faux' },
    });
    expect(res.statusCode).toBe(401);
  });
  it('déconnexion : la session ne sert plus', async () => {
    const cookie = await connecter(app, 'nadia');
    const res = await app.inject({ method: 'POST', url: '/api/auth/deconnexion', headers: { cookie } });
    expect(res.statusCode).toBe(204);
    expect((await app.inject({ method: 'GET', url: '/api/auth/moi', headers: { cookie } })).statusCode).toBe(
      401,
    );
    expect((await app.inject({ method: 'POST', url: '/api/auth/deconnexion' })).statusCode).toBe(204);
  });
  it('une session expirée ne sert plus', async () => {
    const [p] = await db.select().from(personnes).where(eq(personnes.identifiant, 'nadia'));
    const jeton = await ouvrirSession(db, p!.id, 0);
    expect(await personneDeSession(db, jeton, DUREE_SESSION_MS - 1)).not.toBeNull();
    expect(await personneDeSession(db, jeton, DUREE_SESSION_MS)).toBeNull();
  });
});

describe('changement de son mot de passe', () => {
  it('exige le mot de passe actuel et 8 caractères, puis ferme les autres sessions', async () => {
    await creerPersonne(db, { identifiant: 'carol' });
    const ancienne = await connecter(app, 'carol');
    const changer = (payload: object) =>
      app.inject({ method: 'POST', url: '/api/auth/mot-de-passe', headers: { cookie: ancienne }, payload });
    expect((await changer({ actuel: 'faux', nouveau: 'nouveau-mdp' })).statusCode).toBe(403);
    expect((await changer({ actuel: MDP, nouveau: 'court' })).statusCode).toBe(400);
    const res = await changer({ actuel: MDP, nouveau: 'nouveau-mdp' });
    expect(res.statusCode).toBe(204);
    expect(
      (await app.inject({ method: 'GET', url: '/api/auth/moi', headers: { cookie: ancienne } })).statusCode,
    ).toBe(401);
    const nouvelle = `session=${res.cookies.find((c) => c.name === 'session')?.value}`;
    expect(
      (await app.inject({ method: 'GET', url: '/api/auth/moi', headers: { cookie: nouvelle } })).statusCode,
    ).toBe(200);
    await connecter(app, 'carol', 'nouveau-mdp');
  });
  it('401 sans session', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/auth/mot-de-passe', payload: {} });
    expect(res.statusCode).toBe(401);
  });
});

describe('empreintes de l’ancienne appli (SHA-256)', () => {
  const [pw, empreinte] = (legacy.hashPassword as [string, string][]).find(([p]) => p.length >= 8)!;
  it('acceptée une fois puis convertie en argon2id', async () => {
    await creerPersonne(db, { identifiant: 'philippe', motDePasseHash: empreinte });
    expect((await connexion('philippe', 'mauvais')).statusCode).toBe(401);
    await connecter(app, 'philippe', pw);
    const [p] = await db.select().from(personnes).where(eq(personnes.identifiant, 'philippe'));
    expect(estArgon2(p!.motDePasseHash!)).toBe(true);
    await connecter(app, 'philippe', pw);
  });
  it('les empreintes de démonstration n’ouvrent jamais de session', async () => {
    await creerPersonne(db, { identifiant: 'demo', motDePasseHash: legacy.DEMO_PW_HASH });
    expect((await connexion('demo', 'demo')).statusCode).toBe(401);
    expect(await verifier(legacy.ACCES_DEMO_HASH, 'Demo')).toBe(false);
  });
});
