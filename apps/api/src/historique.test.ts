/**
 * Historique et sauvegarde (étape 6d) : journal filtré selon le mode (IADE et MAR réservés à leurs éditeurs),
 * sauvegarde JSON pour les cadres IADE, sans coordonnées ni empreintes de mot de passe.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from './app.js';
import { ouvrirBase, type Base } from './db/client.js';
import { journal } from './db/schema.js';
import { connecter, creerPersonne } from './test-outils.js';

describe('historique et sauvegarde', () => {
  let app: FastifyInstance;
  let db: Base;
  let cadre: string;
  let marRef: string;
  let bloc: string;
  let lecteur: string;

  beforeEach(async () => {
    db = await ouvrirBase(':memory:');
    app = buildApp({ db, maintenant: () => new Date('2027-03-15T09:00:00Z') });
    await creerPersonne(db, {
      identifiant: 'cadre',
      nom: 'Cadre',
      mode: 'editeur_iade1',
      telephone: '0600000000',
    });
    await creerPersonne(db, { identifiant: 'ref', nom: 'Référent', categorie: 'mar', mode: 'editeur_mar' });
    await creerPersonne(db, { identifiant: 'bloc', nom: 'Bloc', categorie: 'bloc', mode: 'editeur_bloc' });
    await creerPersonne(db, { identifiant: 'iade', nom: 'Iade', mode: 'lecteur_iade' });
    [cadre, marRef, bloc, lecteur] = (await Promise.all(
      ['cadre', 'ref', 'bloc', 'iade'].map((i) => connecter(app, i)),
    )) as [string, string, string, string];
    await db.insert(journal).values([
      { role: 'Cadre IADE 1', cat: 'iade', texte: 'ligne iade', horodatage: '2027-03-14 08:00:00' },
      { role: 'MAR référent', cat: 'mar', texte: 'ligne mar', horodatage: '2027-03-14 09:00:00' },
      { role: 'Cadre de bloc', cat: 'chir', texte: 'ligne chir', horodatage: '2027-03-14 10:00:00' },
      { role: 'Cadre IADE 1', cat: 'general', texte: 'ligne générale', horodatage: '2027-03-14 11:00:00' },
    ]);
  });

  const lire = (cookie: string | null, url: string) =>
    app.inject({ method: 'GET', url, ...(cookie ? { headers: { cookie } } : {}) });
  const textes = async (cookie: string, url = '/api/historique') =>
    (await lire(cookie, url)).json().entrees.map((e: { text: string }) => e.text);

  it('historique : catégories selon le mode, filtres, plus récent d’abord', async () => {
    expect((await lire(null, '/api/historique')).statusCode).toBe(401);
    expect((await lire(lecteur, '/api/historique')).statusCode).toBe(403);
    expect(await textes(cadre)).toEqual(['ligne générale', 'ligne chir', 'ligne iade']);
    expect(await textes(marRef)).toEqual(['ligne générale', 'ligne chir', 'ligne mar']);
    expect(await textes(bloc)).toEqual(['ligne générale', 'ligne chir']);
    expect(await textes(cadre, '/api/historique?filtre=iade')).toEqual(['ligne iade']);
    // filtre non proposé au mode : retour à « Tout »
    const r = (await lire(bloc, '/api/historique?filtre=iade')).json();
    expect(r.filtre).toBe('tout');
    expect(r.filtres.map((f: [string]) => f[0])).toEqual(['tout', 'chir']);
    expect(r.entrees[0]).toEqual({
      id: 4,
      ts: '2027-03-14T11:00:00Z',
      role: 'Cadre IADE 1',
      cat: 'general',
      text: 'ligne générale',
    });
  });

  it('sauvegarde : cadres IADE, sans coordonnées ni mots de passe', async () => {
    expect((await lire(marRef, '/api/sauvegarde')).statusCode).toBe(403);
    expect((await lire(lecteur, '/api/sauvegarde')).statusCode).toBe(403);
    const r = await lire(cadre, '/api/sauvegarde');
    expect(r.statusCode).toBe(200);
    expect(r.headers['content-disposition']).toBe(
      'attachment; filename="sauvegarde-planning-2027-03-15.json"',
    );
    const s = r.json();
    expect([s.format, s.version, s.exporteLe, s.exportePar]).toEqual([
      'planning-bloc/sauvegarde',
      1,
      '2027-03-15T09:00:00.000Z',
      'Cadre',
    ]);
    expect(Object.keys(s.donnees)).toContain('overrides');
    expect(s.paie.ecritures).toEqual([]);
    expect(s.journal).toHaveLength(4);
    expect(s.equipe.map((p: { identifiant: string }) => p.identifiant).sort()).toEqual([
      'bloc',
      'cadre',
      'iade',
      'ref',
    ]);
    expect(r.body).not.toContain('0600000000');
    expect(r.body).not.toMatch(/argon2|motDePasse/);
  });

  const envoyer = (cookie: string, url: string, payload?: unknown) =>
    app.inject({
      method: 'POST',
      url,
      headers: { cookie },
      ...(payload === undefined ? {} : { payload: payload as object }),
    });

  it('restauration : planning et paie remis, copie d’avant, annulation', async () => {
    const fichier = (await lire(cadre, '/api/sauvegarde')).json();
    const souhait = { id: 's1', name: 'Iade', date: '2027-04-01', type: 'repos' };
    const ecriture = { id: 'e1', name: 'Iade', date: '2027-02-01', heures: 2 };
    const restaurable = {
      ...fichier,
      donnees: { ...fichier.donnees, souhaits: [souhait] },
      paie: { ...fichier.paie, ecritures: [ecriture] },
    };
    // droits, fichier refusé
    expect((await envoyer(marRef, '/api/sauvegarde/restauration', restaurable)).statusCode).toBe(403);
    expect((await lire(lecteur, '/api/sauvegarde/restauration')).statusCode).toBe(403);
    const refus = await envoyer(cadre, '/api/sauvegarde/restauration', { ...restaurable, format: 'autre' });
    expect([refus.statusCode, refus.json().erreur ?? refus.json().message]).toEqual([
      400,
      'Ce fichier n’est pas une sauvegarde du planning.',
    ]);
    expect((await lire(cadre, '/api/sauvegarde/restauration')).json()).toEqual({ copie: null });
    expect((await envoyer(cadre, '/api/sauvegarde/restauration/annulation')).statusCode).toBe(409);

    const r = await envoyer(cadre, '/api/sauvegarde/restauration', restaurable);
    expect(r.statusCode).toBe(200);
    const copie = { le: '2027-03-15T09:00:00.000Z', par: 'Cadre', exporteLe: '2027-03-15T09:00:00.000Z' };
    expect(r.json().copie).toEqual(copie);
    expect(r.json().donnees.souhaits).toEqual([souhait]);
    expect((await lire(cadre, '/api/planning')).json().donnees.souhaits).toEqual([souhait]);
    expect((await lire(cadre, '/api/sauvegarde')).json().paie.ecritures).toEqual([ecriture]);
    expect((await lire(cadre, '/api/sauvegarde/restauration')).json()).toEqual({ copie });
    expect((await textes(cadre))[0]).toBe(
      'Sauvegarde du 15/03/2027 restaurée (planning et paie ; état précédent conservé)',
    );

    const a = await envoyer(cadre, '/api/sauvegarde/restauration/annulation');
    expect(a.statusCode).toBe(200);
    expect(a.json().donnees.souhaits).toEqual([]);
    expect((await lire(cadre, '/api/sauvegarde')).json().paie.ecritures).toEqual([]);
    expect((await lire(cadre, '/api/sauvegarde/restauration')).json()).toEqual({ copie: null });
    expect((await textes(cadre))[0]).toMatch(/^Restauration de la sauvegarde du 15\/03\/2027 annulée/);
  });
});
