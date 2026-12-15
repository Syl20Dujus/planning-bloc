/**
 * Copie datée de la base (production : tâche planifiée quotidienne, voir docs/mise-en-ligne.md).
 * Usage : pnpm --filter @planning/api sauvegarder [dossier] [nombre à garder]
 * Par défaut : `data/sauvegardes`, 30 copies. Le dossier contient des données personnelles : à recopier hors du
 * serveur, jamais dans le dépôt.
 */
import { lireConfig } from '../config.js';
import { sauvegarderBase } from '../db/sauvegarde-fichier.js';

const [dossier = 'data/sauvegardes', garder = '30'] = process.argv.slice(2);
const n = Number(garder);
if (!Number.isInteger(n) || n < 1) {
  console.error('Usage : pnpm --filter @planning/api sauvegarder [dossier] [nombre à garder ≥ 1]');
  process.exit(1);
}
const config = lireConfig();
if (config.DATABASE_FILE === ':memory:') throw new Error('Base en mémoire : rien à sauvegarder.');
const r = await sauvegarderBase(config.DATABASE_FILE, dossier, n);
console.log(
  `Copie : ${r.copie}${r.supprimees.length ? ` (${r.supprimees.length} ancienne(s) supprimée(s))` : ''}`,
);
