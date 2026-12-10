/** Aides de test : application sur base en mémoire, personnes de test, connexion. */
import type { FastifyInstance } from 'fastify';
import { buildApp } from './app.js';
import { ouvrirBase, type Base } from './db/client.js';
import { personnes } from './db/schema.js';
import { hacher } from './auth/mots-de-passe.js';

export const MDP = 'motdepasse-de-test';

export async function appDeTest(): Promise<{ app: FastifyInstance; db: Base }> {
  const db = await ouvrirBase(':memory:');
  return { app: buildApp({ db }), db };
}

export async function creerPersonne(
  db: Base,
  valeurs: Partial<typeof personnes.$inferInsert> & Pick<typeof personnes.$inferInsert, 'identifiant'>,
) {
  const [p] = await db
    .insert(personnes)
    .values({
      nom: valeurs.identifiant,
      categorie: 'iade',
      mode: 'lecteur_iade',
      motDePasseHash: await hacher(MDP),
      ...valeurs,
    })
    .returning();
  if (!p) throw new Error('insertion impossible');
  return p;
}

/** Ouvre une session et renvoie l'en-tête Cookie à rejouer. */
export async function connecter(
  app: FastifyInstance,
  identifiant: string,
  motDePasse = MDP,
): Promise<string> {
  const res = await app.inject({
    method: 'POST',
    url: '/api/auth/connexion',
    payload: { identifiant, motDePasse },
  });
  if (res.statusCode !== 200) throw new Error(`connexion refusée (${res.statusCode}) : ${res.body}`);
  const c = res.cookies.find((x) => x.name === 'session');
  return `session=${c?.value ?? ''}`;
}
