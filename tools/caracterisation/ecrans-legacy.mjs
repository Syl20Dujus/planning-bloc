// Fige le comportement de l'ancien js/10-planning-mois.js (données du planning du mois) et des règles d'onglets
// de js/09-ecrans.js (updateTabVisibility) et js/06-paie.js (onglet Alertes), pour l'étape 5.
// Usage : node tools/caracterisation/ecrans-legacy.mjs <dossier js/ de l'ancienne appli> [sortie.json]
//
// Les fichiers 01 → 10 et 13 sont exécutés tels quels dans une VM Node, sur le scénario SYNTHÉTIQUE déjà figé par
// planning-legacy.mjs (packages/domain/src/planning/__fixtures__/planning-legacy.json) : aucune donnée réelle.
// Le DOM est remplacé par un bouchon minimal qui ne retient que l'affichage des onglets.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';

const [dir, dst = 'packages/domain/src/ecrans/__fixtures__/ecrans-legacy.json'] = process.argv.slice(2);
if (!dir) {
  console.error('Usage : node tools/caracterisation/ecrans-legacy.mjs <dossier js/> [sortie.json]');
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
const ONGLETS = [
  'bloc',
  'crori',
  'endo',
  'marextra',
  'vueglobale',
  'planningmois',
  'reel2026',
  'planningtypes',
  'monplanning',
  'dashboard',
  'perso',
  'compta',
  'conges',
  'echanges',
  'souhaits',
  'conformite',
  'alertes',
  'historique',
  'legende',
  'equipe',
  'equipemar',
  'chirurgiens',
  'competences',
  'competencesmar',
  'droits',
  'programmation',
];
// Identifiant HTML des boutons d'onglet (index.html) ; les autres boutons n'en ont pas.
const IDS = {
  marextra: 'tabMarExtra',
  reel2026: 'tabReel2026',
  planningtypes: 'tabPlanningTypes',
  dashboard: 'tabDashboard',
  compta: 'tabCompta',
  conges: 'tabConges',
  souhaits: 'tabSouhaits',
  conformite: 'tabConformite',
  alertes: 'tabAlertes',
  historique: 'tabHistorique',
  equipe: 'tabEquipeIade',
  equipemar: 'tabEquipeMar',
  chirurgiens: 'tabChirurgiens',
  competences: 'tabCompetencesIade',
  competencesmar: 'tabCompetencesMar',
  droits: 'tabDroits',
  programmation: 'tabProgrammation',
};
// Onglets masqués au chargement (style="display:none;" dans index.html)
const MASQUES = ['marextra', 'reel2026', 'planningtypes', 'compta', 'alertes', 'historique', 'programmation'];

const fx = JSON.parse(readFileSync('packages/domain/src/planning/__fixtures__/planning-legacy.json', 'utf8'));

const elements = new Map();
const element = () => ({
  style: { display: '' },
  disabled: false,
  dataset: {},
  value: 'C',
  classList: { toggle() {}, add() {}, remove() {} },
  querySelectorAll: () => [],
  appendChild() {},
  insertAdjacentHTML() {},
  set innerHTML(_v) {},
  set textContent(_v) {},
});
const boutons = ONGLETS.map((t) => {
  const b = element();
  b.dataset.tab = t;
  b.style.display = MASQUES.includes(t) ? 'none' : '';
  if (IDS[t]) elements.set(IDS[t], b);
  return b;
});
const document = {
  getElementById: (id) => {
    if (!elements.has(id)) elements.set(id, element());
    return elements.get(id);
  },
  querySelectorAll: (sel) => (sel.includes('button') ? boutons : []),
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
ctx.__boutons = boutons;
ctx.__ONGLETS = ONGLETS;
ctx.__MASQUES = MASQUES;

const sondes = `
;globalThis.__out = (() => {
  const S = __scenario;
  LEAVE_REQUESTS = S.LEAVE_REQUESTS; CHIR_VACANCES = S.CHIR_VACANCES; SOUHAITS = S.SOUHAITS; MAR_EXTRA = S.MAR_EXTRA;
  EXCHANGES = S.EXCHANGES; OVERRIDES = S.OVERRIDES; PAIE.fiche = S.PAIE_FICHE;
  R26R = S.j6.R26R; REEL26 = S.j6.REEL26; reelFusion2027(S.j7);
  autoStampNow = () => 'fixe'; autoIadeReset();
  applyMarReferenceData();
  const out = {};

  // 1. Planning du mois : données (pmData), pour un éditeur et un lecteur
  const mois = [[2026, 1], [2026, 11], [2027, 0], [2027, 1], [2027, 11], [2028, 0]];
  out.pmData = [];
  for (const role of ['editeur_iade1', 'lecteur_iade'])
    for (const [y, m] of mois)
      for (const team of ['iade', 'mar']) {
        if (role !== 'editeur_iade1' && team === 'mar') continue;
        state.role = role;
        out.pmData.push([role, y, m, team, pmData(y, m, team)]);
      }
  out.pmRoomAbbr = ['Salle 1', 'Salle 12', 'Coro ETO', 'Coro 2', 'Coro 3 (rythmo)', 'Endos 1', 'Autre'].map(l => [l, pmRoomAbbr(l)]);
  out.marStatuts = MAR_TEAM.map(m => [m.name, m.statut]);
  out.marVacations = MAR_VACATIONS.map(v => ({key: v.key, label: v.label, group: v.group}));

  // 2. Onglets visibles selon le rôle (updateTabVisibility, puis la règle de l'onglet Alertes)
  out.onglets = Object.keys(MODE_LABELS).map(role => {
    state.role = role; state.tab = 'bloc';
    __boutons.forEach(b => { b.style.display = __MASQUES.includes(b.dataset.tab) ? 'none' : ''; });
    updateTabVisibility();
    document.getElementById('alertDot');
    const canSee = isEditorIade() || isEditorMar() || isEditorBloc();
    document.getElementById('tabAlertes').style.display = canSee ? '' : 'none';
    return [role, __boutons.filter(b => b.style.display !== 'none').map(b => b.dataset.tab)];
  });
  return out;
})();
`;
vm.runInContext(sondes, ctx, { filename: 'sondes.js' });
const sorties = JSON.parse(JSON.stringify(ctx.__out));
writeFileSync(dst, JSON.stringify({ sorties }) + '\n');
console.log(`Écrit : ${dst}`);
