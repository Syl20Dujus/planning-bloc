// Fige le comportement de l'ancien js/12-comptes.js (mot de passe temporaire, empreinte SHA-256) dans une fixture JSON.
// Usage : node tools/caracterisation/comptes-legacy.mjs <chemin vers js/12-comptes.js> [sortie.json]
// js/12 ne fait que déclarer des fonctions au chargement : il s'exécute seul dans une VM Node, avec un
// `crypto.getRandomValues` déterministe pour rejouer `genTempPassword`.
import { readFileSync, writeFileSync } from 'node:fs';
import { webcrypto } from 'node:crypto';
import vm from 'node:vm';

const [src, dst = 'packages/domain/src/comptes/__fixtures__/comptes-legacy.json'] = process.argv.slice(2);
if (!src) {
  console.error('Usage : node tools/caracterisation/comptes-legacy.mjs <js/12-comptes.js> [sortie.json]');
  process.exit(1);
}

// Suites de 8 valeurs pseudo-aléatoires fixes (générateur congruentiel), plus quelques cas limites.
let graine = 12345;
const suivant = () => (graine = (Math.imul(graine, 1103515245) + 12345) >>> 0);
const tirages = Array.from({ length: 20 }, () => Array.from({ length: 8 }, suivant));
tirages.push([0, 0, 0, 0, 0, 0, 0, 0], [31, 32, 33, 63, 64, 4294967295, 7, 8]);

let courant = [];
const crypto = {
  subtle: webcrypto.subtle,
  getRandomValues: (tab) => {
    courant.forEach((v, i) => (tab[i] = v));
    return tab;
  },
};
const ctx = vm.createContext({ crypto, TextEncoder });
vm.runInContext(readFileSync(src, 'utf8'), ctx, { filename: '12-comptes.js' });

const genTempPassword = tirages.map((t) => {
  courant = t;
  return [t, ctx.genTempPassword()];
});
const motsDePasse = ['demo', 'Demo', '', 'é à ç', 'Mot de passe très long 0123456789'];
const hashPassword = [];
for (const pw of motsDePasse)
  hashPassword.push([pw, await vm.runInContext(`hashPassword(${JSON.stringify(pw)})`, ctx)]);

const sortie = {
  genTempPassword,
  hashPassword,
  DEMO_PW_HASH: vm.runInContext('DEMO_PW_HASH', ctx),
  ACCES_DEMO_HASH: vm.runInContext('ACCES_DEMO_HASH', ctx),
};
writeFileSync(dst, JSON.stringify(sortie, null, 1) + '\n');
console.log('Fixture écrite :', dst);
