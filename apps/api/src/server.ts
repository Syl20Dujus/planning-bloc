import { buildApp } from './app.js';
import { lireConfig } from './config.js';
import { ouvrirBase } from './db/client.js';

const config = lireConfig();
const db = await ouvrirBase(config.DATABASE_FILE);
const app = buildApp({ db, logger: true, cookieSecurise: config.COOKIE_SECURE });

app.listen({ port: config.API_PORT, host: 'localhost' }).catch((err: unknown) => {
  app.log.error(err);
  process.exit(1);
});
