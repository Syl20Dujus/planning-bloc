// Fige le comportement de l'ancien js/08-mar.js (règles MAR, astreintes, jours off, équité, reprise du tableur MAR),
// pour l'étape 6c.
// Usage : node tools/caracterisation/mar-legacy.mjs <dossier js/ de l'ancienne appli> [sortie.json]
//
// Les fichiers 01 → 10 et 13 sont exécutés tels quels dans une VM Node, sur le scénario SYNTHÉTIQUE déjà figé par
// planning-legacy.mjs, complété de vacations MAR et de jours off FICTIFS construits ci-dessous : aucune donnée réelle.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';

const [dir, dst = 'packages/domain/src/mar/__fixtures__/mar-legacy.json'] = process.argv.slice(2);
if (!dir) {
  console.error('Usage : node tools/caracterisation/mar-legacy.mjs <dossier js/> [sortie.json]');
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
  '13-sauvegarde.js',
];

const fx = JSON.parse(readFileSync('packages/domain/src/planning/__fixtures__/planning-legacy.json', 'utf8'));

// DOM minimal : chaque élément garde sa valeur et son texte.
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
});
for (const f of FICHIERS) vm.runInContext(readFileSync(join(dir, f), 'utf8'), ctx, { filename: f });
ctx.__scenario = JSON.parse(JSON.stringify(fx.scenario));

const sondes = `
;globalThis.__out = (() => {
  const S = __scenario;
  LEAVE_REQUESTS = S.LEAVE_REQUESTS; CHIR_VACANCES = S.CHIR_VACANCES; SOUHAITS = S.SOUHAITS;
  EXCHANGES = S.EXCHANGES; OVERRIDES = S.OVERRIDES; PAIE.fiche = S.PAIE_FICHE;
  R26R = S.j6.R26R; REEL26 = S.j6.REEL26; reelFusion2027(S.j7);
  autoStampNow = () => 'fixe'; autoIadeReset();
  applyMarReferenceData();
  const D = iso => parseIsoDate(iso);
  const plus = (iso, n) => { const d = D(iso); d.setDate(d.getDate() + n); return toIso(d); };
  const jours = (s, e) => { const l = []; for (let i = s; i <= e; i = plus(i, 1)) l.push(i); return l; };
  const out = {};

  // Vacations fictives : MAR habilités Cœur (C) ou non (N), pris dans l'équipe type.
  const noms = MAR_NAMES.filter(n => n !== 'MAR Remplaçant');
  const C = noms.filter(isCoeurMar), N = noms.filter(n => !isCoeurMar(n));
  const vide = () => ({astreinteOp:'', astreinte2:'', coroCs:'', csCoro:'', csApresMidi:'', csJournee:'', off:[]});
  const ex = {};
  const pose = (iso, o) => { ex[iso] = Object.assign(vide(), ex[iso] || {}, o); };
  pose('2027-03-08', {astreinteOp: C[0], astreinte2: N[0], csJournee: N[1], _ex: {astreinteOp: N[2]}});
  pose('2027-03-09', {astreinteOp: N[0], astreinte2: N[1], off: [C[1]]});
  pose('2027-03-10', {astreinteOp: C[1], astreinte2: C[1]});
  pose('2027-03-11', {csJournee: C[2], coroCs: N[2], off: [N[3], C[0]]});
  pose('2027-03-13', {astreinteOp: C[0], astreinte2: N[0]});
  pose('2027-03-14', {astreinteOp: C[0], astreinte2: N[0]});
  pose('2027-03-20', {astreinteOp: C[1], astreinte2: N[1]});
  pose('2027-03-21', {astreinteOp: N[1], astreinte2: C[1]});
  pose('2027-03-27', {astreinteOp: C[2]});
  for (const iso of ['2027-03-22', '2027-03-23', '2027-03-24', '2027-03-25']) pose(iso, {csJournee: N[0]});
  pose('2027-03-29', {csJournee: C[0], csApresMidi: N[1], csCoro: N[2]});
  pose('2027-04-03', {astreinteOp: N[2], astreinte2: C[2]});
  pose('2028-03-04', {astreinteOp: C[0], astreinte2: C[1]});
  pose('2028-03-05', {astreinteOp: C[1], astreinte2: C[0]});
  pose('2028-03-08', {astreinteOp: C[0], csJournee: N[0], off: [N[1]]});
  pose('2028-03-11', {astreinte2: N[2]});

  // Lendemain d'astreinte op : un MAR en salle matin et après-midi un jour ouvré, d'astreinte op la veille.
  // Le scénario n'en contient pas : deux modifications ponctuelles fictives le mardi 14/03/2028 (salle 1).
  const ajouts = ['matin', 'apresmidi'].map((demi, i) => ({id: 'mar-' + i, once: true, sector: null, roomId: 's1',
    weekday: 'mardi', demi, parity: parityFromDate(D('2028-03-14')), effectiveFrom: '2028-03-14', chir: 'Bassil',
    staff: C[1], staffType: 'mar'}));
  OVERRIDES = OVERRIDES.concat(ajouts);
  const enSalle = (iso, nom, dm) => ['bloc','crori','endo'].some(sec =>
    Object.values(getRoomDataForDate(iso, dayKeyFromDate(D(iso)), dm, sec)).some(c => cellHasStaff(c, nom)));
  out.lendemains = [];
  for (const [s, e] of [['2027-04-12', '2027-06-30'], ['2027-01-04', '2027-02-26'], ['2028-03-13', '2028-06-30']]) {
    let trouve = null;
    for (const iso of jours(s, e)) {
      if (!dayKeyFromDate(D(iso)) || ferieName(iso)) continue;
      const m = noms.find(n => enSalle(iso, n, 'matin') && enSalle(iso, n, 'apresmidi'));
      if (m) { trouve = [iso, m]; break; }
    }
    if (trouve) { pose(plus(trouve[0], -1), {astreinteOp: trouve[1]}); out.lendemains.push(trouve); }
  }
  MAR_EXTRA = JSON.parse(JSON.stringify(ex));

  // Jours off posés en demande (validés ou non) et autres demandes MAR.
  const demandes = [
    {id: 301, role: 'mar', name: C[1], type: 'Jour off', debut: '2027-03-15', fin: '2027-03-17', status: 'validé'},
    {id: 302, role: 'mar', name: C[1], type: 'Jour off', debut: '2027-03-30', fin: '2027-03-30', status: 'en attente'},
    {id: 303, role: 'mar', name: N[3], type: 'Jour off', debut: '2027-03-31', fin: '2027-04-02', status: 'validé'},
    {id: 304, role: 'mar', name: N[3], type: 'Congé annuel', debut: '2027-02-01', fin: '2027-02-05', status: 'validé'},
    {id: 305, role: 'iade', name: C[1], type: 'Jour off', debut: '2027-02-08', fin: '2027-02-08', status: 'validé'},
  ];
  LEAVE_REQUESTS = LEAVE_REQUESTS.concat(demandes);
  out.scenario = {marExtra: JSON.parse(JSON.stringify(MAR_EXTRA)), demandes, overrides: ajouts};

  out.equipe = MAR_TEAM.map(m => [m.name, m.statut, m.quotite]);
  out.coeur = MAR_NAMES.map(n => [n, isCoeurMar(n)]);
  out.quarterRange = ['2027-01-01', '2027-03-31', '2027-04-01', '2027-08-15', '2027-12-31', '2028-03-08'].map(r => {
    const q = quarterRange(D(r)); return [r, toIso(q.start), toIso(q.end), q.label];
  });
  out.dayChecks = jours('2027-03-01', '2027-04-25').concat(jours('2028-03-01', '2028-03-26')).map(iso => [iso, marDayChecks(iso)]);
  out.weekChecks = ['2027-03-01', '2027-03-08', '2027-03-15', '2027-03-22', '2027-03-29', '2027-04-12', '2028-03-06', '2028-03-13']
    .map(m => [m, marWeekChecks(m)]);
  const periodes = [['2027-01-01', '2027-03-31'], ['2027-03-01', '2027-03-31'], ['2027-04-01', '2027-04-30'], ['2028-01-01', '2028-03-31']];
  out.astreintes = periodes.map(([s, e]) => [s, e, marAstreinteCounts(D(s), D(e))]);
  out.offDays = [];
  for (const [s, e] of periodes) for (const n of MAR_NAMES) out.offDays.push([s, e, n, marOffDays(n, D(s), D(e))]);
  out.workedDays = [];
  for (const [s, e] of [['2027-03-01', '2027-03-31'], ['2028-03-01', '2028-03-31']])
    for (const n of noms) out.workedDays.push([s, e, n, marWorkedDays(n, D(s), D(e))]);
  out.equite = ['2027-03-15', '2028-03-08', '2027-07-01'].map(r => {
    const h = marEquityHtml(D(r));
    return [r, (/moyenne : ([0-9.]+)/.exec(h) || [])[1], [...h.matchAll(/<strong style="color:[^"]*;">([^<]+)<\\/strong>/g)].map(x => x[1])];
  });

  // Samedi ↔ dimanche : pré-remplissage du jour voisin.
  out.miroir = [];
  const cas = [
    ['2027-05-08', {'2027-05-08': {astreinteOp: C[0], astreinte2: N[0]}}],
    ['2027-05-09', {'2027-05-09': {astreinteOp: C[0]}, '2027-05-08': {astreinte2: N[1]}}],
    ['2027-05-15', {'2027-05-15': {astreinte2: N[0]}, '2027-05-16': {astreinteOp: C[2], astreinte2: C[1]}}],
    ['2027-05-12', {'2027-05-12': {astreinteOp: C[0], astreinte2: N[0]}}],
  ];
  for (const [iso, base] of cas) {
    MAR_EXTRA = {};
    for (const [k, v] of Object.entries(base)) MAR_EXTRA[k] = Object.assign(vide(), v);
    mirrorWeekend(iso);
    out.miroir.push([iso, base, JSON.parse(JSON.stringify(MAR_EXTRA))]);
  }

  // Reprise du tableur « Planning MAR 2027 » : ne remplit que les cases vides, une fois par source.
  MAR_EXTRA = JSON.parse(JSON.stringify(ex));
  MAR27 = {src: 'fictif-1', d: {
    '2027-03-08': {astreinteOp: N[3], csCoro: N[1], off: [C[2], N[3]]},
    '2027-03-11': {off: [N[3]]},
    '2027-05-03': {astreinte2: C[0], off: []},
  }};
  const n1 = marAppliquer2027();
  const apres1 = JSON.parse(JSON.stringify(MAR_EXTRA));
  const n2 = marAppliquer2027();
  MAR27 = {src: 'fictif-2', d: {'2027-03-08': {csApresMidi: C[1]}}};
  const n3 = marAppliquer2027();
  out.reprise = {mar27: {src: 'fictif-1', d: {
    '2027-03-08': {astreinteOp: N[3], csCoro: N[1], off: [C[2], N[3]]},
    '2027-03-11': {off: [N[3]]},
    '2027-05-03': {astreinte2: C[0], off: []},
  }}, n1, apres1, n2, n3, apres3: JSON.parse(JSON.stringify(MAR_EXTRA))};
  return out;
})();
`;
vm.runInContext(sondes, ctx);
writeFileSync(dst, JSON.stringify(ctx.__out) + '\n');
console.log(`Écrit ${dst}`);
