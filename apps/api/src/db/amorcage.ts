/** Amorçage d'une base vide : fiches des équipes de référence, mot de passe temporaire pour les éditeurs. */
import { webcrypto } from 'node:crypto';
import {
  LONGUEUR_MOT_DE_PASSE_TEMPORAIRE,
  comptesDeReference,
  estEditeur,
  motDePasseTemporaire,
} from '@planning/domain';
import type { Base } from './client.js';
import { personnes } from './schema.js';
import { hacher } from '../auth/mots-de-passe.js';

export async function amorcer(db: Base): Promise<{ identifiant: string; motDePasseTemporaire: string }[]> {
  const existantes = await db.select({ id: personnes.id }).from(personnes).limit(1);
  if (existantes.length) throw new Error('La base contient déjà des personnes : amorçage annulé.');
  const acces: { identifiant: string; motDePasseTemporaire: string }[] = [];
  for (const c of comptesDeReference()) {
    let motDePasseHash: string | null = null;
    if (estEditeur(c.mode)) {
      const temporaire = motDePasseTemporaire(
        webcrypto.getRandomValues(new Uint32Array(LONGUEUR_MOT_DE_PASSE_TEMPORAIRE)),
      );
      motDePasseHash = await hacher(temporaire);
      acces.push({ identifiant: c.identifiant, motDePasseTemporaire: temporaire });
    }
    await db
      .insert(personnes)
      .values({ ...c, motDePasseHash, doitChangerMotDePasse: motDePasseHash !== null });
  }
  return acces;
}
