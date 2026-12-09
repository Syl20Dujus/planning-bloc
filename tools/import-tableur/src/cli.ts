/**
 * pnpm --filter @planning/import-tableur planning2027 <classeur.xlsx> <sortie.json>
 * pnpm --filter @planning/import-tableur mar2027 <classeur.xlsx> <sortie.json> ["Planning MAR 2027 (JJ/MM/AAAA)"]
 * Seuls des comptes sont affichés, jamais les données (noms).
 */
import { writeFileSync } from 'node:fs';
import { lireClasseur } from './classeur.js';
import { convertirMar2027 } from './mar2027.js';
import { convertirPlanning2027 } from './planning2027.js';

const [commande, src, dst, etiquette] = process.argv.slice(2);
if (!src || !dst || (commande !== 'planning2027' && commande !== 'mar2027')) {
  console.error('Usage : cli.ts planning2027|mar2027 <classeur.xlsx> <sortie.json> [source]');
  process.exit(1);
}

const wb = await lireClasseur(src);
if (commande === 'planning2027') {
  const { sortie, bilan: b } = convertirPlanning2027(wb);
  writeFileSync(dst, JSON.stringify(sortie), 'utf8');
  console.log(
    `${b.onglets} onglets mois, ${b.jours} jours (${b.premier} → ${b.dernier}), ` +
      `${b.demiJourneesPm} demi-journées d'après-midi différentes, ${b.nonLues} cellules non lues`,
  );
} else {
  const { sortie, inconnus } = convertirMar2027(wb, etiquette);
  writeFileSync(dst, JSON.stringify(sortie), 'utf8');
  const jours = Object.keys(sortie.d);
  console.log(
    `${jours.length} jours ${jours.reduce((a, b) => (a < b ? a : b), '9')} -> ${jours.reduce((a, b) => (a > b ? a : b), '')}` +
      ` | noms hors liste MAR : ${inconnus.length}`,
  );
}
