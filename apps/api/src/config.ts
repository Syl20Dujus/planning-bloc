/** Configuration lue dans l'environnement (fichier .env chargé par `node --env-file`), validée par Zod. */
import { z } from 'zod';

const schema = z.object({
  API_PORT: z.coerce.number().int().positive().default(3000),
  /** Fichier SQLite (créé au besoin), ou `:memory:` pour les tests. */
  DATABASE_FILE: z.string().min(1).default('data/planning.db'),
  /** Adresse d'écoute : `localhost` en développement, `0.0.0.0` si le proxy est sur une autre machine. */
  API_HOST: z.string().min(1).default('localhost'),
  /** `true` derrière Caddy ou un tunnel : l'adresse du client est lue dans X-Forwarded-For. */
  TRUST_PROXY: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  /** Dossier de l'appli web construite, servie par l'API (production). Vide : l'API seule. */
  WEB_DIR: z.string().optional(),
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
