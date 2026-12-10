/** Sessions côté serveur : jeton aléatoire dans un cookie httpOnly, seule son empreinte SHA-256 est en base. */
import { createHash, randomBytes } from 'node:crypto';
import { and, eq, gt, lte } from 'drizzle-orm';
import type { Base } from '../db/client.js';
import { personnes, sessions, type Personne } from '../db/schema.js';

export const COOKIE_SESSION = 'session';
export const DUREE_SESSION_MS = 12 * 60 * 60 * 1000;

const empreinte = (jeton: string): string => createHash('sha256').update(jeton).digest('hex');

export async function ouvrirSession(db: Base, personneId: number, maintenant = Date.now()): Promise<string> {
  const jeton = randomBytes(32).toString('base64url');
  await db.delete(sessions).where(lte(sessions.expireLe, maintenant));
  await db
    .insert(sessions)
    .values({ id: empreinte(jeton), personneId, expireLe: maintenant + DUREE_SESSION_MS });
  return jeton;
}

export async function personneDeSession(
  db: Base,
  jeton: string,
  maintenant = Date.now(),
): Promise<Personne | null> {
  const [ligne] = await db
    .select({ personne: personnes })
    .from(sessions)
    .innerJoin(personnes, eq(personnes.id, sessions.personneId))
    .where(and(eq(sessions.id, empreinte(jeton)), gt(sessions.expireLe, maintenant)));
  return ligne?.personne ?? null;
}

export async function fermerSession(db: Base, jeton: string): Promise<void> {
  await db.delete(sessions).where(eq(sessions.id, empreinte(jeton)));
}

export async function fermerSessionsDe(db: Base, personneId: number): Promise<void> {
  await db.delete(sessions).where(eq(sessions.personneId, personneId));
}
