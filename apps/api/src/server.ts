import { buildApp } from './app.js';
import { lireConfig } from './config.js';
import { ouvrirBase } from './db/client.js';

const config = lireConfig();
const db = await ouvrirBase(config.DATABASE_FILE);
const app = buildApp({
  db,
  logger: true,
  cookieSecurise: config.COOKIE_SECURE,
  derriereProxy: config.TRUST_PROXY,
  ...(config.WEB_DIR ? { dossierWeb: config.WEB_DIR } : {}),
});

app.listen({ port: config.API_PORT, host: config.API_HOST }).catch((err: unknown) => {
  app.log.error(err);
  process.exit(1);
});
