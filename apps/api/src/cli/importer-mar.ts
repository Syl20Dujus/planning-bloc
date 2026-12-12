/**
 * Reprend en base les vacations MAR du tableur « Planning MAR 2027 » (`mar2027.json`, sortie de
 * `tools/import-tableur`) : astreintes, consultations et OFF. Comme l'ancienne appli, ne remplit que les cases vides
 * et ne reprend pas deux fois une date de la même source. Journalisé.
 * Usage : pnpm --filter @planning/api mar:importer <mar2027.json>
 * Le fichier contient des noms : seuls des comptes sont affichés.
 */
import { readFileSync } from 'node:fs';
import { marAppliquer2027, type FichierMar2027 } from '@planning/domain';
import { lireConfig } from '../config.js';
import { ouvrirBase } from '../db/client.js';
import { creerMagasin } from '../routes/donnees.js';

const [f] = process.argv.slice(2);
if (!f) {
  console.error('Usage : pnpm --filter @planning/api mar:importer <mar2027.json>');
  process.exit(1);
}
const j = JSON.parse(readFileSync(f, 'utf8')) as Partial<FichierMar2027>;
if (!j.src || !j.d) throw new Error(`${f} : clés src et d attendues (mar2027.json).`);
const fichier = j as FichierMar2027;

const config = lireConfig();
const magasin = creerMagasin(await ouvrirBase(config.DATABASE_FILE));
const n = await magasin.enSerie(async () => {
  const donnees = await magasin.lire();
  const r = marAppliquer2027(donnees.marExtra, fichier);
  if (r.n)
    await magasin.ecrire(donnees, { marExtra: r.marExtra }, null, [
      { cat: 'mar', text: `Vacations MAR reprises du tableur « ${fichier.src} » : ${r.n} jour(s)` },
    ]);
  return r.n;
});
console.log(
  `Vacations MAR (${config.DATABASE_FILE}) : ${n} jour(s) repris sur ${Object.keys(fichier.d).length} ` +
    `(source « ${fichier.src} »).`,
);
