/**
 * Mots de passe : argon2id côté serveur. Les empreintes SHA-256 de l'ancienne appli (hachage dans le navigateur)
 * restent acceptées le temps d'une connexion, puis sont remplacées par une empreinte argon2id.
 */
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { hash, verify } from '@node-rs/argon2';
import { empreinteHeriteeAcceptee } from '@planning/domain';

export const hacher = (motDePasse: string): Promise<string> => hash(motDePasse);

export const estArgon2 = (empreinte: string): boolean => empreinte.startsWith('$argon2');

/** Empreinte argon2 d'un secret jetable : vérifiée quand l'identifiant est inconnu, pour un temps de réponse égal. */
const EMPREINTE_LEURRE = hash(randomBytes(32).toString('hex'));

export async function verifier(empreinte: string | null, motDePasse: string): Promise<boolean> {
  if (empreinte && estArgon2(empreinte)) return verify(empreinte, motDePasse);
  if (empreinte && empreinteHeriteeAcceptee(empreinte)) {
    const calcul = createHash('sha256').update(motDePasse, 'utf8').digest();
    return timingSafeEqual(calcul, Buffer.from(empreinte, 'hex'));
  }
  await verify(await EMPREINTE_LEURRE, motDePasse);
  return false;
}
