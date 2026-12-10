/** Configuration lue dans l'environnement (fichier .env chargé par `node --env-file`), validée par Zod. */
import { z } from 'zod';

const schema = z.object({
  API_PORT: z.coerce.number().int().positive().default(3000),
  /** Fichier SQLite (créé au besoin), ou `:memory:` pour les tests. */
  DATABASE_FILE: z.string().min(1).default('data/planning.db'),
  /** Cookie de session réservé à HTTPS : à activer dès que l'appli est servie en HTTPS. */
  COOKIE_SECURE: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
});

export type Config = z.infer<typeof schema>;

export function lireConfig(env: NodeJS.ProcessEnv = process.env): Config {
  return schema.parse(env);
}
