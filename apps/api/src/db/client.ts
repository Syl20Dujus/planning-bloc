/** Ouverture de la base SQLite (fichier) et application des migrations versionnées de `drizzle/`. */
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createClient } from '@libsql/client';
import { drizzle } from 'drizzle-orm/libsql';
import { migrate } from 'drizzle-orm/libsql/migrator';
import * as schema from './schema.js';

const DOSSIER_MIGRATIONS = fileURLToPath(new URL('../../drizzle', import.meta.url));

export type Base = ReturnType<typeof drizzle<typeof schema>>;

export async function ouvrirBase(fichier: string): Promise<Base> {
  let url = ':memory:';
  if (fichier !== ':memory:') {
    const chemin = resolve(fichier);
    mkdirSync(dirname(chemin), { recursive: true });
    url = pathToFileURL(chemin).href;
  }
  const client = createClient({ url });
  await client.execute('PRAGMA foreign_keys = ON');
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: DOSSIER_MIGRATIONS });
  return db;
}
