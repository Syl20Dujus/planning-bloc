// Fige le comportement de l'ancien js/07-conges.js (congés payés, congé d'été, souhaits) et du dépôt d'échange
// (js/03-salles.js), pour l'étape 6a.
// Usage : node tools/caracterisation/demandes-legacy.mjs <dossier js/ de l'ancienne appli> [sortie.json]
//
// Les fichiers 01 → 10 et 13 sont exécutés tels quels dans une VM Node, sur le scénario SYNTHÉTIQUE déjà figé par
// planning-legacy.mjs, complété de quelques congés d'été fictifs (`congesEte`) : aucune donnée réelle.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';

const [dir, dst = 'packages/domain/src/demandes/__fixtures__/demandes-legacy.json'] = process.argv.slice(2);
if (!dir) {
  console.error('Usage : node tools/caracterisation/demandes-legacy.mjs <dossier js/> [sortie.json]');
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

// Congés d'été fictifs ajoutés au scénario (prénoms de l'équipe type, dates inventées).
const congesEte = [
  {
    id: 101,
    role: 'iade',
    name: 'Sylvain',
    type: 'Congé annuel',
    debut: '2027-07-05',
    fin: '2027-07-16',
    status: 'validé',
  },
  {
    id: 102,
    role: 'iade',
    name: 'Alex',
    type: 'Congé annuel',
    debut: '2027-07-05',
    fin: '2027-07-09',
    status: 'validé',
  },
  {
    id: 103,
    role: 'iade',
    name: 'Alex',
    type: 'Congé annuel',
    debut: '2027-07-12',
    fin: '2027-07-13',
    status: 'en attente',
  },
  {
    id: 104,
    role: 'iade',
    name: 'Cindy',
    type: 'Congé annuel',
    debut: '2027-04-26',
    fin: '2027-05-07',
    status: 'validé',
  },
  {
    id: 105,
    role: 'iade',
    name: 'Nadia',
    type: 'Congé annuel',
    debut: '2027-10-25',
    fin: '2027-11-05',
    status: 'validé',
  },
  {
    id: 106,
    role: 'iade',
    name: 'Philippe',
    type: 'Congé annuel',
    debut: '2027-08-02',
    fin: '2027-08-13',
    status: 'refusé',
  },
  {
    id: 107,
    role: 'iade',
    name: 'Christine',
    type: 'Congé annuel',
    debut: '2027-06-14',
    fin: '2027-06-25',
    status: 'validé',
  },
  {
    id: 108,
    role: 'iade',
    name: 'Carol',
    type: 'Congé annuel',
    debut: '2027-08-09',
    fin: '2027-08-13',
    status: 'validé',
  },
  {
    id: 109,
    role: 'iade',
    name: 'Carol',
    type: 'Congé annuel',
    debut: '2027-08-17',
    fin: '2027-08-20',
    status: 'validé',
  },
];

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
ctx.__congesEte = congesEte;

const sondes = `
;globalThis.__out = (() => {
  const S = __scenario;
  LEAVE_REQUESTS = S.LEAVE_REQUESTS.concat(__congesEte); CHIR_VACANCES = S.CHIR_VACANCES; SOUHAITS = S.SOUHAITS;
  MAR_EXTRA = S.MAR_EXTRA; EXCHANGES = S.EXCHANGES; OVERRIDES = S.OVERRIDES; PAIE.fiche = S.PAIE_FICHE;
  R26R = S.j6.R26R; REEL26 = S.j6.REEL26; reelFusion2027(S.j7);
  autoStampNow = () => 'fixe'; autoIadeReset();
  applyMarReferenceData();
  const out = {};
  const D = iso => parseIsoDate(iso);
  out.equipe = IADE_TEAM.map(p => ({name: p.name, repos: p.repos, flexRepos: p.flexRepos, dateEntree: p.dateEntree || ''}));

  // 1. Jours ouvrables jusqu'à la reprise, jours ouvrés décomptés
  const plages = [['2027-01-04','2027-01-08'], ['2027-01-11','2027-01-11'], ['2027-04-30','2027-05-07'],
    ['2027-05-03','2027-05-14'], ['2027-07-05','2027-07-16'], ['2027-12-20','2027-12-31'], ['2026-08-03','2026-08-14']];
  out.extendToReturn = []; out.joursOuvrables = []; out.countJoursOuvres = [];
  for (const [d, f] of plages) {
    out.extendToReturn.push([d, f, null, extendToReturn(f)]);
    out.joursOuvrables.push([d, f, null, joursOuvrables(d, f)]);
    out.countJoursOuvres.push([d, f, null, countJoursOuvres(undefined, d, f)]);
    for (const p of IADE_TEAM) {
      out.extendToReturn.push([d, f, p.name, extendToReturn(f, p)]);
      out.joursOuvrables.push([d, f, p.name, joursOuvrables(d, f, p)]);
      out.countJoursOuvres.push([d, f, p.name, countJoursOuvres(p, d, f)]);
    }
  }

  // 2. Congés payés : période, droits acquis, jours pris (validés, en attente)
  const refs = ['2026-03-15', '2026-06-01', '2026-07-20', '2027-01-15', '2027-05-31', '2027-09-30'];
  out.cpReferencePeriod = refs.map(r => { const p = cpReferencePeriod(D(r)); return [r, toIso(p.start), toIso(p.end), p.label]; });
  out.cpAcquis = []; out.cpPris = [];
  const entrees = [undefined, '2026-09-01', '2025-12-15', '2027-02-10'];
  for (const r of refs) {
    for (const e of entrees) out.cpAcquis.push([r, e || null, cpAcquisPeriode({name: 'X', repos: [], dateEntree: e}, D(r))]);
    for (const p of IADE_TEAM) {
      out.cpAcquis.push([r, p.name, cpAcquisPeriode(p, D(r))]);
      out.cpPris.push([r, p.name, cpPrisPeriode(p, 'validé', D(r)), cpPrisPeriode(p, 'en attente', D(r))]);
    }
  }

  // 3. Congé principal d'été
  out.summerBlock = [];
  for (const y of [2026, 2027]) for (const p of IADE_TEAM) out.summerBlock.push([y, p.name, summerBlock(p, y)]);

  // 4. Dépôt d'un souhait : messages d'erreur (submitSouhait)
  SOUHAITS_CFG = {mois: '2027-01', deadline: '2099-12-31', max: 3};
  SOUHAITS = S.SOUHAITS.map((x, i) => Object.assign({id: 900 + i, role: 'iade'}, x));
  const v = (id, val) => { document.getElementById(id).value = val; };
  const essais = [
    ['lecteur_iade', 'Carol', '', 'Repos souhaité'],
    ['lecteur_iade', 'Carol', '2027-02-03', 'Repos souhaité'],
    ['lecteur_iade', 'Carol', '2027-01-13', 'Repos souhaité'],
    ['lecteur_iade', 'Carol', '2027-01-16', 'Repos souhaité'],
    ['lecteur_iade', 'Alex', '2027-01-20', 'Repos souhaité'],
    ['lecteur_iade', 'Alex', '2027-01-21', 'Éviter un horaire long (18H / 20H)'],
    ['lecteur_iade', 'Alex', '2027-01-22', 'Échange envisagé'],
    ['lecteur_iade', 'Alex', '2027-01-25', 'Repos souhaité'],
    ['lecteur_iade', 'Christine', '2027-01-26', 'Repos souhaité'],
    ['lecteur_mar', 'Wolter', '2027-01-09', 'Repos souhaité'],
    ['lecteur_mar', 'Wolter', '2027-01-11', 'Privilégier consultation matin'],
  ];
  for (const p of IADE_TEAM) {
    const k = p.repos[0];
    if (!k || p.flexRepos) continue;
    const idx = {lundi: 4, mardi: 5, mercredi: 6, jeudi: 7, vendredi: 8}[k];
    essais.push(['lecteur_iade', p.name, '2027-01-0' + idx, 'Repos souhaité']);
  }
  out.souhaits = essais.map(([role, name, date, type]) => {
    state.role = role;
    v('shPerson', name); v('shDate', date); v('shType', type); v('shComment', '');
    const err = document.getElementById('shError');
    err.textContent = ''; err.style.display = 'none';
    const avant = SOUHAITS.length;
    submitSouhait();
    return [role, name, date, type, err.style.display === 'block' ? err.textContent : null, SOUHAITS.length - avant];
  });
  // Recueil clôturé : refusé au lecteur, accepté pour l'éditeur
  SOUHAITS_CFG = {mois: '2027-01', deadline: '2020-01-01', max: 3};
  out.souhaitsClos = ['lecteur_iade', 'editeur_iade1'].map(role => {
    state.role = role;
    v('shPerson', 'Natacha'); v('shDate', '2027-01-28'); v('shType', 'Échange envisagé');
    const err = document.getElementById('shError'); err.textContent = ''; err.style.display = 'none';
    submitSouhait();
    return [role, err.style.display === 'block' ? err.textContent : null];
  });
  out.congesEte = __congesEte;
  return out;
})();
`;
vm.runInContext(sondes, ctx, { filename: 'sondes.js' });
const sorties = JSON.parse(JSON.stringify(ctx.__out));
writeFileSync(dst, JSON.stringify({ sorties }) + '\n');
console.log(`Écrit : ${dst}`);
