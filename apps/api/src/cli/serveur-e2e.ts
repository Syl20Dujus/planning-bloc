/**
 * Serveur des tests de bout en bout (Playwright) : base SQLite en mémoire, amorcée avec les équipes de référence,
 * plus deux comptes de test dont les mots de passe (fictifs) viennent de l'environnement :
 * - E2E_EDITEUR / E2E_MDP_TEMPORAIRE : éditeur avec un mot de passe temporaire à changer ;
 * - E2E_LECTEUR / E2E_MDP_LECTEUR : lecteur au mot de passe déjà personnel.
 * Usage : pnpm --filter @planning/api e2e (lancé par apps/web/playwright.config.ts).
 */
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { buildApp } from '../app.js';
import { hacher } from '../auth/mots-de-passe.js';
import { amorcer } from '../db/amorcage.js';
import { ouvrirBase } from '../db/client.js';
import { personnes } from '../db/schema.js';

const env = z
  .object({
    API_PORT: z.coerce.number().int().positive().default(3100),
    E2E_EDITEUR: z.string().min(1),
    E2E_MDP_TEMPORAIRE: z.string().min(1),
    E2E_LECTEUR: z.string().min(1),
    E2E_MDP_LECTEUR: z.string().min(1),
  })
  .parse(process.env);

const db = await ouvrirBase(':memory:');
await amorcer(db);
const fixer = async (identifiant: string, motDePasse: string, doitChangerMotDePasse: boolean) => {
  const r = await db
    .update(personnes)
    .set({ motDePasseHash: await hacher(motDePasse), doitChangerMotDePasse })
    .where(eq(personnes.identifiant, identifiant))
    .returning({ id: personnes.id });
  if (!r.length) throw new Error(`Compte de test introuvable : ${identifiant}`);
};
await fixer(env.E2E_EDITEUR, env.E2E_MDP_TEMPORAIRE, true);
await fixer(env.E2E_LECTEUR, env.E2E_MDP_LECTEUR, false);

const app = buildApp({ db, logger: false });
await app.listen({ port: env.API_PORT, host: 'localhost' });
console.log(`API de test prête sur le port ${env.API_PORT}`);
