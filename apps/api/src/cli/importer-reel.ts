/**
 * Charge le planning réel en base : `data/reel2026.json` de l'ancienne appli, complété au besoin de `reel2027.json`
 * (sortie de l'import des tableurs, `tools/import-tableur`). Remplace le réel déjà chargé.
 * Usage : pnpm --filter @planning/api reel:importer <reel2026.json> [reel2027.json]
 * Les fichiers contiennent des noms : seuls des comptes sont affichés.
 */
import { readFileSync } from 'node:fs';
import { reelDepuisFichiers, type FichierReel2026, type FichierReel2027 } from '@planning/domain';
import { lireConfig } from '../config.js';
import { ouvrirBase } from '../db/client.js';
import { creerMagasin } from '../routes/donnees.js';

const [f26, f27] = process.argv.slice(2);
if (!f26) {
  console.error('Usage : pnpm --filter @planning/api reel:importer <reel2026.json> [reel2027.json]');
  process.exit(1);
}
const lire = (f: string) => JSON.parse(readFileSync(f, 'utf8')) as Record<string, unknown>;
const j6 = lire(f26);
if (!j6.R26R || !j6.REEL26) throw new Error(`${f26} : clés R26R et REEL26 attendues (data/reel2026.json).`);
const j7 = f27 ? lire(f27) : undefined;
if (j7 && (!j7.R27 || !j7.REEL27)) throw new Error(`${f27} : clés R27 et REEL27 attendues (reel2027.json).`);

const r = reelDepuisFichiers(j6 as unknown as FichierReel2026, j7 as unknown as FichierReel2027 | undefined);
const config = lireConfig();
await creerMagasin(await ouvrirBase(config.DATABASE_FILE)).ecrireReel(r);
const jours = Object.keys(r.reelJours).sort();
console.log(
  `Planning réel chargé (${config.DATABASE_FILE}) : ${Object.keys(r.reel.d).length} jours de salles, ` +
    `${jours.length} jours de fiche (${jours[0] ?? '—'} → ${jours[jours.length - 1] ?? '—'}).`,
);
