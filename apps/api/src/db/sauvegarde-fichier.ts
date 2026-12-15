/**
 * Copie de la base SQLite par `VACUUM INTO` : instantané cohérent, sans arrêter l'API. Les copies sont nommées
 * `planning-AAAA-MM-JJ-HHMM.db` ; seules les `garder` plus récentes sont conservées.
 */
import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createClient } from '@libsql/client';

const MOTIF = /^planning-\d{4}-\d{2}-\d{2}-\d{4}\.db$/;

export function nomCopie(d: Date): string {
  const z = (n: number) => String(n).padStart(2, '0');
  return `planning-${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}.db`;
}

/** Fichiers de copie à supprimer pour n'en garder que `garder` (les noms se trient par date). */
export function copiesEnTrop(fichiers: readonly string[], garder: number): string[] {
  const copies = fichiers.filter((f) => MOTIF.test(f)).sort();
  return copies.slice(0, Math.max(0, copies.length - garder));
}

export async function sauvegarderBase(
  base: string,
  dossier: string,
  garder: number,
  maintenant = new Date(),
): Promise<{ copie: string; supprimees: string[] }> {
  const d = resolve(dossier);
  mkdirSync(d, { recursive: true });
  const copie = join(d, nomCopie(maintenant));
  rmSync(copie, { force: true });
  const client = createClient({ url: `file:${resolve(base).replace(/\\/g, '/')}` });
  try {
    await client.execute({ sql: 'VACUUM INTO ?', args: [copie] });
  } finally {
    client.close();
  }
  const supprimees = copiesEnTrop(readdirSync(d), garder);
  for (const f of supprimees) rmSync(join(d, f));
  return { copie, supprimees };
}
