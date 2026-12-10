/**
 * Amorce une base vide : crée les fiches des équipes de référence (sans coordonnées) et donne un mot de passe
 * temporaire aux éditeurs, affiché une seule fois ici, à changer à la première connexion.
 * Usage : pnpm --filter @planning/api amorcer
 */
import { lireConfig } from '../config.js';
import { amorcer } from '../db/amorcage.js';
import { ouvrirBase } from '../db/client.js';

const config = lireConfig();
const acces = await amorcer(await ouvrirBase(config.DATABASE_FILE));
console.log(
  `Base amorcée (${config.DATABASE_FILE}). Mots de passe temporaires des éditeurs, à changer à la connexion :`,
);
for (const a of acces) console.log(`  ${a.identifiant} : ${a.motDePasseTemporaire}`);
