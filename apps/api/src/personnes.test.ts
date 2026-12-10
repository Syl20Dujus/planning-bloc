import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type { Base } from './db/client.js';
import { amorcer } from './db/amorcage.js';
import { appDeTest, connecter, creerPersonne } from './test-outils.js';

let app: FastifyInstance;
let db: Base;
let editeur: string;
let lecteur: string;
let idLecteur: number;
let idEditeur: number;
beforeAll(async () => {
  ({ app, db } = await appDeTest());
  idEditeur = (await creerPersonne(db, { identifiant: 'cadre', nom: 'Cadre', mode: 'editeur_iade1' })).id;
  idLecteur = (
    await creerPersonne(db, {
      identifiant: 'lect',
      nom: 'Lect',
      telephone: '00',
      courriel: 'lect@exemple.test',
    })
  ).id;
  editeur = await connecter(app, 'cadre');
  lecteur = await connecter(app, 'lect');
});
afterAll(() => app.close());

const req = (
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE' | 'PUT',
  url: string,
  cookie?: string,
  payload?: object,
) => app.inject({ method, url, ...(cookie ? { headers: { cookie } } : {}), ...(payload ? { payload } : {}) });

describe('lecture', () => {
  it('401 sans connexion', async () => {
    expect((await req('GET', '/api/personnes')).statusCode).toBe(401);
  });
  it('un lecteur voit l’équipe mais pas les coordonnées des autres', async () => {
    const liste = (await req('GET', '/api/personnes', lecteur)).json().personnes;
    const cadre = liste.find((p: { identifiant: string }) => p.identifiant === 'cadre');
    const moi = liste.find((p: { identifiant: string }) => p.identifiant === 'lect');
    expect(cadre).not.toHaveProperty('telephone');
    expect(moi).toMatchObject({ telephone: '00', courriel: 'lect@exemple.test' });
    expect(JSON.stringify(liste)).not.toContain('argon2');
  });
  it('un éditeur voit les coordonnées', async () => {
    const p = (await req('GET', `/api/personnes/${idLecteur}`, editeur)).json().personne;
    expect(p).toMatchObject({ courriel: 'lect@exemple.test', adresse: '' });
  });
  it('404 / 400 sur identifiant de fiche', async () => {
    expect((await req('GET', '/api/personnes/9999', editeur)).statusCode).toBe(404);
    expect((await req('GET', '/api/personnes/abc', editeur)).statusCode).toBe(400);
  });
});

describe('modification (éditeurs seulement)', () => {
  it('un lecteur ne modifie rien', async () => {
    expect((await req('PATCH', `/api/personnes/${idLecteur}`, lecteur, { telephone: '1' })).statusCode).toBe(
      403,
    );
    expect(
      (await req('POST', '/api/personnes', lecteur, { nom: 'X', categorie: 'iade', identifiant: 'x' }))
        .statusCode,
    ).toBe(403);
  });
  it('création : mode lecteur par défaut, identifiant unique sans casse', async () => {
    const res = await req('POST', '/api/personnes', editeur, {
      nom: 'Martin',
      categorie: 'mar',
      identifiant: 'Martin',
    });
    expect(res.statusCode).toBe(201);
    expect(res.json().personne).toMatchObject({
      mode: 'lecteur_mar',
      identifiant: 'martin',
      aMotDePasse: false,
    });
    expect(
      (await req('POST', '/api/personnes', editeur, { nom: 'M2', categorie: 'mar', identifiant: 'MARTIN' }))
        .statusCode,
    ).toBe(409);
  });
  it('création refusée : mode d’une autre équipe, courriel ou date invalides', async () => {
    const base = { nom: 'Y', categorie: 'bloc', identifiant: 'y' };
    expect((await req('POST', '/api/personnes', editeur, { ...base, mode: 'editeur_mar' })).statusCode).toBe(
      400,
    );
    expect(
      (await req('POST', '/api/personnes', editeur, { ...base, courriel: 'pas-un-courriel' })).statusCode,
    ).toBe(400);
    expect(
      (await req('POST', '/api/personnes', editeur, { ...base, dateEntree: '2026-13-40' })).statusCode,
    ).toBe(400);
  });
  it('modifie les coordonnées, la date d’entrée, la reprise d’ancienneté et le mode', async () => {
    const res = await req('PATCH', `/api/personnes/${idLecteur}`, editeur, {
      telephone: '01',
      adresse: 'adresse de test',
      dateEntree: '2021-11-01',
      anciennetePrecedente: 2.5,
      mode: 'editeur_iade2',
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().personne).toMatchObject({
      telephone: '01',
      mode: 'editeur_iade2',
      modeLibelle: 'Éditeur Cadre IADE 2',
    });
    expect(
      (await req('PATCH', `/api/personnes/${idLecteur}`, editeur, { mode: 'lecteur_iade' })).statusCode,
    ).toBe(200);
  });
  it('refuse champ inconnu, mode d’une autre équipe, identifiant pris ; corps vide = sans effet', async () => {
    expect(
      (await req('PATCH', `/api/personnes/${idLecteur}`, editeur, { motDePasseHash: 'x' })).statusCode,
    ).toBe(400);
    expect(
      (await req('PATCH', `/api/personnes/${idLecteur}`, editeur, { mode: 'lecteur_bloc' })).statusCode,
    ).toBe(400);
    expect(
      (await req('PATCH', `/api/personnes/${idLecteur}`, editeur, { identifiant: 'cadre' })).statusCode,
    ).toBe(409);
    expect(
      (await req('PATCH', `/api/personnes/${idLecteur}`, editeur, { identifiant: 'lect' })).statusCode,
    ).toBe(200);
    expect((await req('PATCH', `/api/personnes/${idLecteur}`, editeur, {})).json().personne.identifiant).toBe(
      'lect',
    );
  });
  it('le dernier éditeur ne peut ni perdre ses droits ni être retiré', async () => {
    expect(
      (await req('PATCH', `/api/personnes/${idEditeur}`, editeur, { mode: 'lecteur_iade' })).statusCode,
    ).toBe(409);
    expect((await req('DELETE', `/api/personnes/${idEditeur}`, editeur)).statusCode).toBe(409);
  });
});

describe('retrait', () => {
  it('retire une personne ; jamais le MAR Remplaçant', async () => {
    const r = (
      await req('POST', '/api/personnes', editeur, {
        nom: 'MAR Remplaçant',
        categorie: 'mar',
        identifiant: 'mar.remplacant',
      })
    ).json();
    expect((await req('DELETE', `/api/personnes/${r.personne.id}`, editeur)).statusCode).toBe(409);
    const t = (
      await req('POST', '/api/personnes', editeur, { nom: 'Temp', categorie: 'iade', identifiant: 'temp' })
    ).json();
    expect((await req('DELETE', `/api/personnes/${t.personne.id}`, editeur)).statusCode).toBe(204);
    expect((await req('GET', `/api/personnes/${t.personne.id}`, editeur)).statusCode).toBe(404);
  });
});

describe('mots de passe gérés par un éditeur', () => {
  it('réinitialisation : exige un courriel, donne un mot de passe temporaire à changer', async () => {
    const sans = (
      await req('POST', '/api/personnes', editeur, { nom: 'Sans', categorie: 'iade', identifiant: 'sans' })
    ).json();
    expect(
      (await req('POST', `/api/personnes/${sans.personne.id}/reinitialiser-mot-de-passe`, editeur))
        .statusCode,
    ).toBe(409);

    const res = await req('POST', `/api/personnes/${idLecteur}/reinitialiser-mot-de-passe`, editeur);
    expect(res.statusCode).toBe(200);
    const temp: string = res.json().motDePasseTemporaire;
    expect(temp).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);
    expect((await req('GET', '/api/auth/moi', lecteur)).statusCode).toBe(401); // sessions fermées

    const cookie = await connecter(app, 'lect', temp);
    expect((await req('GET', '/api/auth/moi', cookie)).json().personne.doitChangerMotDePasse).toBe(true);
    expect((await req('GET', '/api/personnes', cookie)).statusCode).toBe(403);
    expect(
      (await req('POST', '/api/auth/mot-de-passe', cookie, { actuel: temp, nouveau: 'mon-nouveau-mdp' }))
        .statusCode,
    ).toBe(204);
    lecteur = await connecter(app, 'lect', 'mon-nouveau-mdp');
    expect((await req('GET', '/api/personnes', lecteur)).statusCode).toBe(200);
  });
  it('mot de passe saisi par un éditeur : à changer par la personne, pas par l’éditeur lui-même', async () => {
    expect(
      (await req('PUT', `/api/personnes/${idLecteur}/mot-de-passe`, editeur, { motDePasse: 'court' }))
        .statusCode,
    ).toBe(400);
    expect(
      (
        await req('PUT', `/api/personnes/${idLecteur}/mot-de-passe`, editeur, {
          motDePasse: 'donne-par-cadre',
        })
      ).statusCode,
    ).toBe(204);
    const c = await connecter(app, 'lect', 'donne-par-cadre');
    expect((await req('GET', '/api/auth/moi', c)).json().personne.doitChangerMotDePasse).toBe(true);

    expect(
      (await req('PUT', `/api/personnes/${idEditeur}/mot-de-passe`, editeur, { motDePasse: 'cadre-nouveau' }))
        .statusCode,
    ).toBe(204);
    const e = await connecter(app, 'cadre', 'cadre-nouveau');
    expect((await req('GET', '/api/auth/moi', e)).json().personne.doitChangerMotDePasse).toBe(false);
  });
});

describe('amorçage', () => {
  it('crée les équipes de référence ; seuls les éditeurs reçoivent un mot de passe temporaire', async () => {
    const { db: vide, app: autre } = await appDeTest();
    const acces = await amorcer(vide);
    expect(acces.map((a) => a.identifiant).sort()).toEqual(['alex', 'cadre.bloc', 'sylvain']);
    const a = acces[0]!;
    const cookie = await connecter(autre, a.identifiant, a.motDePasseTemporaire);
    expect(
      (await autre.inject({ method: 'GET', url: '/api/auth/moi', headers: { cookie } })).json().personne
        .doitChangerMotDePasse,
    ).toBe(true);
    await expect(amorcer(vide)).rejects.toThrow(/déjà/);
    await autre.close();
  });
});
