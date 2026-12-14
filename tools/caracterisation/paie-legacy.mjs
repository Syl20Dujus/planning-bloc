// Fige le comportement de l'ancien js/06-paie.js (ancienneté, heures sup. / compl., résumé de paie, clôture,
// régularisations, visas, relevé, export CSV) pour l'étape 6b, et la fiche horaire après le réel (étape 7f).
// Usage : node tools/caracterisation/paie-legacy.mjs <dossier js/ de l'ancienne appli> [sortie.json]
//
// Les fichiers 01 → 10 et 13 sont exécutés tels quels dans une VM Node, sur le scénario SYNTHÉTIQUE déjà figé par
// planning-legacy.mjs, complété d'écritures d'heures, de soldes de départ, de reprises d'ancienneté et d'affectations
// hors roulement fictifs : aucune donnée réelle. Les soldes de départ réels de l'ancienne appli (`OT_DEPART`) sont
// remplacés par des valeurs inventées avant toute sonde. L'horloge est figée au 15/03/2027 10:00.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';

const [dir, dst = 'packages/domain/src/paie/__fixtures__/paie-legacy.json'] = process.argv.slice(2);
if (!dir) {
  console.error('Usage : node tools/caracterisation/paie-legacy.mjs <dossier js/> [sortie.json]');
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

// Données fictives ajoutées au scénario.
const ajouts = {
  maintenant: '2027-03-15T10:00:00+01:00', // instant explicite : heure de Paris, quel que soit le fuseau de la machine
  soldesDepart: { Sylvain: '+12:30', Nadia: '-6:15', Alex: '-0:45', Cindy: '+3:00', Thibault: '0:00' },
  ecritures: [
    { id: 'e1', name: 'Sylvain', date: '2027-01-12', kind: 'credit', heures: 5, note: 'fictif' },
    { id: 'e2', name: 'Sylvain', date: '2027-01-14', kind: 'credit', heures: 6.5, note: '' },
    { id: 'e3', name: 'Sylvain', date: '2027-02-03', kind: 'paiement', heures: 10, note: 'bulletin' },
    { id: 'e4', name: 'Sylvain', date: '2027-03-01', kind: 'recup', heures: 7.25, note: '' },
    { id: 'e5', name: 'Nadia', date: '2027-01-20', kind: 'credit', heures: 4, note: '' },
    { id: 'e6', name: 'Nadia', date: '2027-02-10', kind: 'credit', heures: 9, note: '' },
    { id: 'e7', name: 'Nadia', date: '2027-02-11', kind: 'paiement', heures: 2, note: '' },
    { id: 'e8', name: 'Alex', date: '2026-09-15', kind: 'credit', heures: 3, note: 'avant le départ' },
    { id: 'e9', name: 'Alex', date: '2027-01-05', kind: 'recup', heures: 20, note: 'trop' },
    { id: 'e10', name: 'Christine', date: '2027-01-07', kind: 'credit', heures: 12, note: '' },
    { id: 'e11', name: 'Christine', date: '2027-01-08', kind: 'paiement', heures: 15, note: '' },
    { id: 'e12', name: 'Christine', date: '2028-01-12', kind: 'credit', heures: 3, note: '' },
    { id: 'e13', name: 'Cindy', date: '2028-01-18', kind: 'credit', heures: 2, note: '' },
    { id: 'e14', name: 'Cindy', date: '2028-02-08', kind: 'recup', heures: 1, note: '' },
  ],
  demandes: [
    {
      id: 201,
      role: 'iade',
      name: 'Sylvain',
      type: 'Capitalisation heures en plus',
      debut: '2027-02-15',
      fin: '2027-02-15',
      status: 'validé',
      heures: 3,
    },
    {
      id: 202,
      role: 'iade',
      name: 'Nadia',
      type: 'Récupération heures supplémentaires',
      debut: '2027-03-02',
      fin: '2027-03-02',
      status: 'validé',
      heures: 4,
    },
    {
      id: 203,
      role: 'iade',
      name: 'Sylvain',
      type: 'Congé annuel',
      debut: '2028-01-10',
      fin: '2028-01-14',
      status: 'validé',
    },
    {
      id: 204,
      role: 'iade',
      name: 'Alex',
      type: 'Arrêt maladie',
      debut: '2028-01-20',
      fin: '2028-01-26',
      status: 'validé',
    },
    {
      id: 205,
      role: 'iade',
      name: 'Cindy',
      type: 'Formation',
      debut: '2028-02-03',
      fin: '2028-02-03',
      status: 'validé',
    },
    {
      id: 206,
      role: 'iade',
      name: 'Nadia',
      type: 'Récupération jour férié',
      debut: '2028-01-03',
      fin: '2028-01-03',
      status: 'validé',
    },
    {
      id: 207,
      role: 'iade',
      name: 'Christine',
      type: 'Congé événement familial',
      debut: '2028-02-14',
      fin: '2028-02-15',
      status: 'validé',
    },
  ],
  // Demande validée après la clôture de janvier 2028 : produit des régularisations
  demandeTardive: {
    id: 208,
    role: 'iade',
    name: 'Cindy',
    type: 'Congé annuel',
    debut: '2028-01-24',
    fin: '2028-01-28',
    status: 'validé',
  },
  reprises: { Nadia: '3', Christine: '1.5', Carol: '0' },
};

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
  const out = {};
  const D = iso => parseIsoDate(iso);
  out.equipe = IADE_TEAM.map(p => ({name: p.name, contrat: p.contrat, flexRepos: !!p.flexRepos, dateEntree: p.dateEntree || '', anciennetePrecedente: p.anciennetePrecedente}));

  // 1. Ancienneté
  const entrees = ['2000-02-29', '2010-03-15', '2010-03-16', '2017-03-14', '2024-12-31', '2027-03-15'];
  const refs = ['2027-03-15', '2028-02-28', '2028-02-29', '2030-01-01'];
  out.anciennete = [];
  for (const e of entrees) for (const r of refs) out.anciennete.push([e, r, ancienneteAnnees(e, D(r)), toIso(nextAnniversary(e, D(r)))]);
  out.paliers = [];
  for (let a = 0; a <= 32; a++) out.paliers.push([a, congesAnciennete(a), primeAnciennete(a)]);
  out.entreeEffective = IADE_TEAM.map(p => [p.name, repriseMois(p), effectiveEntree(p)]);
  out.alertes = [30, 60, 400].map(n => [n, upcomingAnciennetéAlerts(n).map(a => Object.assign({}, a, {date: toIso(a.date)}))]);

  out.ferieRecup = [];
  for (const y of [2027, 2028]) for (const p of IADE_TEAM) out.ferieRecup.push([y, p.name, ferieRecupYear(p, y, D('2027-03-15'))]);

  // 2. Heures supplémentaires / complémentaires
  out.mensualise = IADE_TEAM.map(p => [p.name, dueMonthHours(p), isPartTime(p)]);
  out.ecrituresPlanning = IADE_TEAM.map(p => [p.name, otPlanningEntries(p.name)]);
  out.ot = [];
  for (const p of IADE_TEAM) for (const u of [undefined, '2026-09-30', '2027-01-31', '2027-02-28']) {
    const r = otCompute(p, u);
    out.ot.push([p.name, u || null, r]);
  }

  // 3. Résumé mensuel (réel 2027 et planning 2028)
  const mois = [[2026, 0], [2026, 1], [2027, 0], [2027, 1], [2027, 2], [2028, 0], [2028, 1]];
  out.planned = []; out.assimil = []; out.resume = []; out.absences = []; out.live = []; out.releve = [];
  for (const [y, m] of mois) for (const p of IADE_TEAM) {
    out.planned.push([y, m, p.name, plannedMonthHours(p, y, m)]);
    out.assimil.push([y, m, p.name, assimilatedMonthHours(p, y, m)]);
    out.resume.push([y, m, p.name, iadeMonthSummary(p, y, m)]);
    out.absences.push([y, m, p.name, paieAbsences(p, y, m)]);
    out.live.push([y, m, p.name, paieLive(p, y, m, true)]);
    out.releve.push([y, m, p.name, releveDays(p, y, m)]);
  }

  // 3 bis. Fiche horaire après le planning réel (à partir du 3 janvier 2028), déduite du planning du mois (js/10)
  out.fiche2028 = [];
  for (const dd = parseIsoDate('2028-01-03'); toIso(dd) <= '2028-02-27'; dd.setDate(dd.getDate() + 1)) {
    const iso = toIso(dd);
    out.fiche2028.push([iso, IADE_TEAM.map(p => [p.name, ficheDay(p.name, iso)])]);
  }
  out.ficheData2028 = [[2028, 0], [2028, 1]].map(([y, m]) => ficheData(y, m));

  // 4. Clôture, régularisations, visas, réouverture, export CSV
  const etapes = [];
  const photo = (lib) => etapes.push([lib, JSON.parse(JSON.stringify(PAIE.clotures)), paiePendingReguls(), paieLastClosed()]);
  paieClose(2028, 0); photo('clôture janvier 2028');
  paieClose(2028, 0); photo('clôture répétée (sans effet)');
  LEAVE_REQUESTS = LEAVE_REQUESTS.concat([A.demandeTardive]); photo('demande tardive');
  out.rowsJanvier = IADE_TEAM.map(p => [p.name, paieRow(p, 2028, 0)]);
  out.regulsTexte = paiePendingReguls().map(paieRegulText);
  comptaState = {year: 2028, month: 0, view: 'resume'};
  out.csvJanvier = buildComptaCsv();
  paieClose(2028, 1); photo('clôture février 2028 (régularisations reprises)');
  paieReopen(2028, 0); photo('réouverture de janvier refusée (pas la dernière)');
  comptaState = {year: 2028, month: 1, view: 'resume'};
  out.csvFevrier = buildComptaCsv();
  paieReopen(2028, 1); photo('réouverture février 2028');
  paieSetVisa('2028-01', 'Sylvain', true); paieSetVisa('2028-01', 'Nadia', true); paieSetVisa('2028-01', 'Nadia', false);
  out.visas = JSON.parse(JSON.stringify(PAIE.visas));
  out.etapes = etapes;
  comptaState = {year: 2028, month: 2, view: 'resume'};
  out.csvMars = buildComptaCsv();
  out.fmt = [[0, 'h'], [7.5, 'h'], [-2.25, 'h'], [3, 'j'], [1.5, 'j'], [2, '']].map(([v, u]) => [v, u, paieFmtVal(v, u)]);
  out.ajouts = A;
  return out;
})();
`;
vm.runInContext(sondes, ctx, { filename: 'sondes.js' });
const sorties = JSON.parse(JSON.stringify(ctx.__out));
writeFileSync(dst, JSON.stringify({ sorties }) + '\n');
console.log(`Écrit : ${dst}`);
