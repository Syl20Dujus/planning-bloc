// Fige le comportement des exports de l'ancienne appli pour l'étape 6d : formats (js/11 : PDF, ZIP, CRC-32, .xlsx,
// agenda ICS / CSV) et documents (relevé PDF de js/06, fiche horaire PDF de js/05, planning du mois en PDF et en
// tableur, planning global du mois de js/10).
// Usage : node tools/caracterisation/exports-legacy.mjs <dossier js/ de l'ancienne appli> [sortie.json] [dossier des fichiers]
//
// Même scénario SYNTHÉTIQUE que paie-legacy.mjs (planning-legacy.json + ajouts fictifs de paie-legacy.json) : aucune
// donnée réelle. Horloge figée au 15/03/2027 10:00 (heure de Paris). Les fichiers binaires sont figés par leur
// empreinte SHA-256 et leur taille ; le troisième argument les écrit aussi sur disque pour comparer en cas d'écart.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';

const [dir, dst = 'packages/domain/src/exports/__fixtures__/exports-legacy.json', dump] =
  process.argv.slice(2);
if (!dir) {
  console.error(
    'Usage : node tools/caracterisation/exports-legacy.mjs <dossier js/> [sortie.json] [dossier]',
  );
  process.exit(1);
}
const FICHIERS = [
  '01-donnees.js',
  '02-calendrier.js',
  '03-salles.js',
  '04-repartition.js',
  '05-reel2026.js',
  '06-paie.js',
  '07-conges.js',
  '08-mar.js',
  '09-ecrans.js',
  '10-planning-mois.js',
  '11-exports.js',
  '13-sauvegarde.js',
];

const fx = JSON.parse(readFileSync('packages/domain/src/planning/__fixtures__/planning-legacy.json', 'utf8'));
const ajouts = JSON.parse(readFileSync('packages/domain/src/paie/__fixtures__/paie-legacy.json', 'utf8'))
  .sorties.ajouts;

const elements = new Map();
const element = () => ({
  style: { display: '' },
  disabled: false,
  dataset: {},
  value: '',
  textContent: '',
  innerHTML: '',
  options: [],
  classList: { toggle() {}, add() {}, remove() {} },
  querySelectorAll: () => [],
  appendChild() {},
  insertBefore() {},
  insertAdjacentHTML() {},
  addEventListener() {},
});
const document = {
  getElementById: (id) => {
    if (!elements.has(id)) elements.set(id, element());
    return elements.get(id);
  },
  querySelectorAll: () => [],
  createElement: element,
  addEventListener() {},
};
const ctx = vm.createContext({
  console,
  document,
  window: {},
  localStorage: { getItem: () => null, setItem() {} },
  setTimeout: () => 0,
  clearTimeout: () => {},
  TextEncoder,
  Uint8Array,
  DataView,
  ArrayBuffer,
});
ctx.__now = ajouts.maintenant;
vm.runInContext(
  `{ const R = Date; globalThis.Date = class extends R {
      constructor(...a) { if (a.length) super(...a); else super(__now); }
      static now() { return new R(__now).getTime(); }
    }; }`,
  ctx,
);
for (const f of FICHIERS) vm.runInContext(readFileSync(join(dir, f), 'utf8'), ctx, { filename: f });
vm.runInContext('var loggedInUser = null;', ctx);
ctx.__scenario = JSON.parse(JSON.stringify(fx.scenario));
ctx.__ajouts = ajouts;
document.getElementById('zoneScolaire').value = 'C';

const sondes = `
;globalThis.__out = (() => {
  const S = __scenario, A = __ajouts;
  LEAVE_REQUESTS = S.LEAVE_REQUESTS.concat(A.demandes); CHIR_VACANCES = S.CHIR_VACANCES; SOUHAITS = S.SOUHAITS;
  MAR_EXTRA = S.MAR_EXTRA; EXCHANGES = S.EXCHANGES; OVERRIDES = S.OVERRIDES; PAIE.fiche = S.PAIE_FICHE;
  R26R = S.j6.R26R; REEL26 = S.j6.REEL26; reelFusion2027(S.j7);
  autoStampNow = () => 'fixe'; autoIadeReset();
  applyMarReferenceData();
  Object.keys(OT_DEPART.soldes).forEach(k => delete OT_DEPART.soldes[k]);
  Object.assign(OT_DEPART.soldes, A.soldesDepart);
  OT_LEDGER = A.ecritures.slice();
  IADE_TEAM.forEach(p => { if (A.reprises[p.name] !== undefined) p.anciennetePrecedente = A.reprises[p.name]; });
  state.role = 'editeur_iade1';
  const out = {}, bin = {};
  const enc = new TextEncoder();

  // 1. Formats
  out.crc = ['', 'a', 'Planning bloc — été', 'x'.repeat(1000)].map(t => [t.length, crc32(enc.encode(t))]);
  out.xlsxCol = [0, 1, 25, 26, 27, 51, 52, 701, 702].map(n => [n, xlsxCol(n)]);
  bin.zipStore = zipStore('planning-sylvain.ics', 'BEGIN:VCALENDAR\\r\\nX: été\\r\\nEND:VCALENDAR\\r\\n');
  bin.zipFiles = zipFiles([{name:'a.txt', data:'premier'}, {name:'dossier/b.xml', data:'<b>é</b>'}, {name:'c.bin', data:new Uint8Array([0, 255, 7])}]);
  bin.xlsx = xlsxBuild([
    {name:'Feuille <1>', cols:[20, 5.4, 12], merges:['A1:C1'], freeze:{x:1, y:2},
      rows:[{h:26, cells:[{v:'Titre & "test"', s:{bold:true, size:15, align:'left'}}, null, null]},
            {cells:[{v:'Nom', s:{fill:'#E4EEF7', bold:true, border:true}}, {v:'L\\n1', s:{fill:'#D5DAD6', color:'#5C6E6C', wrap:true}}, {v:'', s:{border:true}}]},
            {h:19, cells:[{v:'Sylvain', s:{bold:true, align:'left', border:true}}, {v:3.25, s:{num:true}}, {v:''}, {v:undefined}]}]},
    {name:'Vide', cols:[10], rows:[]},
  ]);
  const w = pdfWriter();
  w.page(); w.text(50, 'Relevé (parenthèses) \\\\ — 15 €, œuvre “x” ✓', 10, true); w.down(12);
  w.rule(50, 545); w.rule(50, 260, 6); for (let i = 0; i < 80; i++){ w.need(13); w.text(60, 'ligne ' + i, 8.5); w.down(12); }
  bin.pdfWriter = w.bytes();
  const c = pdfCanvas(842, 595);
  c.page(); c.rect(10, 10, 100, 20, '#E4EEF7'); c.line(0, 0, 842, 595, '#8FA39E', .35);
  ['', 'c', 'r'].forEach((al, i) => c.text(400, 50 + i * 20, 'Été 2027 — iljI.,: mwMW 0123', 9, i === 1, i ? '#B3202A' : undefined, al));
  out.largeurs = ['Été 2027 — iljI.,: mwMW 0123', 'SALLE 11', 'abc def'].map(t => [t, c.width(t, 9, false), c.width(t, 7.5, true)]);
  bin.pdfCanvas = c.bytes();

  // 2. Agenda
  const iades = IADE_TEAM.map(p => p.name), mars = MAR_TEAM.map(p => p.name);
  const users = [['Sylvain', 'iade'], ['Nadia', 'iade'], [iades[iades.length - 1], 'iade'], ['Inconnu', 'iade'], [mars[0], 'mar'], [mars[1], 'mar'], [mars[2], 'mar']];
  const departs = ['2026-12-28', '2027-03-29', '2028-01-03'];
  out.agenda = [];
  for (const [name, roleType] of users) for (const lundi of departs) {
    const ev = buildExportEvents({name, roleType}, lundi, 8);
    out.agenda.push({name, roleType, lundi, ev, ics: buildIcs({name, roleType}, ev), csv: buildCsv(ev)});
  }

  // 3. Documents
  out.mois = [[2027, 0], [2027, 2], [2028, 0], [2028, 1]];
  for (const [y, m] of out.mois) {
    const ym = paieYm(y, m);
    bin['releve-' + ym] = buildRelevePdf(IADE_TEAM.filter(p => ['Sylvain', 'Nadia', 'Christine'].includes(p.name)), y, m);
    bin['fiche-' + ym] = buildFichePdf(y, m);
    bin['mois-' + ym] = buildPlanningMoisPdf(y, m, false);
    bin['mois-detail-' + ym] = buildPlanningMoisPdf(y, m, true);
    bin['mois-' + ym + '-xlsx'] = buildPlanningMoisXlsx(y, m, false);
    bin['mois-detail-' + ym + '-xlsx'] = buildPlanningMoisXlsx(y, m, true);
  }
  for (const [y, m] of [[2027, 0], [2028, 0]]) bin['global-' + paieYm(y, m)] = buildPlanningGlobalPdf(y, m);
  // relevé d'un mois clôturé (avec régularisations en attente sur la clôture suivante)
  paieClose(2028, 0);
  LEAVE_REQUESTS = LEAVE_REQUESTS.concat([A.demandeTardive]);
  bin['releve-cloture-2028-01'] = buildRelevePdf(IADE_TEAM.filter(p => ['Sylvain', 'Cindy'].includes(p.name)), 2028, 0);
  bin['releve-apres-2028-02'] = buildRelevePdf(IADE_TEAM.filter(p => ['Cindy'].includes(p.name)), 2028, 1);
  out.clotureJanvier2028 = PAIE.clotures['2028-01'];
  return {out, bin};
})();
`;
vm.runInContext(sondes, ctx, { filename: 'sondes.js' });
const { out, bin } = ctx.__out;
const fichiers = {};
for (const [nom, octets] of Object.entries(bin)) {
  const b = Buffer.from(octets);
  fichiers[nom] = { sha256: createHash('sha256').update(b).digest('hex'), taille: b.length };
  if (b.length < 4000) fichiers[nom].base64 = b.toString('base64');
  if (dump) {
    mkdirSync(dump, { recursive: true });
    writeFileSync(join(dump, nom), b);
  }
}
const sorties = JSON.parse(JSON.stringify(out));
writeFileSync(dst, JSON.stringify({ sorties, fichiers }) + '\n');
console.log(`Écrit : ${dst} (${Object.keys(fichiers).length} fichiers)`);
