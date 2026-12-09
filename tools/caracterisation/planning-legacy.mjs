// Fige le comportement des anciens js/03-salles.js, js/04-repartition.js et js/05-reel2026.js (tests de caractérisation).
// Usage : node tools/caracterisation/planning-legacy.mjs <dossier js/ de l'ancienne appli> [sortie.json]
//
// Les fichiers 01 → 08, 10 et 13 sont exécutés tels quels dans une VM Node (03 → 05 lisent des globaux définis
// plus loin : congés, souhaits, vacations MAR, journal). L'état de départ est un scénario SYNTHÉTIQUE (congés,
// échanges, modifications, vacances de chirurgiens, planning « réel » fictif) : aucune donnée réelle du tableur
// (absences, arrêts maladie…) n'entre dans le dépôt. Le scénario est écrit dans la fixture avec les sorties.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';

const [dir, dst = 'packages/domain/src/planning/__fixtures__/planning-legacy.json'] = process.argv.slice(2);
if (!dir) {
  console.error('Usage : node tools/caracterisation/planning-legacy.mjs <dossier js/> [sortie.json]');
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
  '10-planning-mois.js',
  '13-sauvegarde.js',
];

// ---------------------------------------------------------------- scénario synthétique
const iso = (d) => d.toISOString().slice(0, 10);
const jours = (debut, fin) => {
  const out = [];
  for (let d = new Date(debut + 'T12:00:00Z'); iso(d) <= fin; d.setUTCDate(d.getUTCDate() + 1))
    out.push(iso(d));
  return out;
};
const ouvres = (debut, fin) =>
  jours(debut, fin).filter((j) => {
    const w = new Date(j + 'T12:00:00Z').getUTCDay();
    return w > 0 && w < 6;
  });
// Générateur pseudo-aléatoire stable
let graine = 12345;
const alea = () => (graine = (Math.imul(graine, 1103515245) + 12345) >>> 0) / 4294967296;
const pick = (a) => a[Math.floor(alea() * a.length)];

const IADE = [
  'Philippe',
  'Sylvain',
  'Nadia',
  'Carol',
  'Alex',
  'Nathalie',
  'Jean Yves',
  'Christine',
  'Raphaël',
  'Cindy',
  'Sébastien',
  'Thibault',
  'Natacha',
];
const TABLEUR = { Raphaël: 'RAPHAEL', Cindy: 'CYNDIE', 'Jean Yves': 'JEAN-YVES' };
const CHIRS = [
  'BASSIL',
  'TOURNÉ',
  'BERGES',
  'RIZK',
  'MUNETON',
  'LANFREY',
  'MAURICE',
  'BARDOU',
  'PERU',
  'MONASSIER',
  'CABROL',
  'DIAZ',
  'Salle fermée',
  '',
];
const SALLES = [
  's1',
  's2',
  's3',
  's4',
  's5',
  's6',
  's7',
  's8',
  's9',
  's10',
  's11',
  's12',
  'coro1',
  'coro2',
  'coro3',
  'coroeto',
  'endos1',
  'endos2',
];
const HORS = ['18H', '16H', '20H', '14H', '11H45', 'MAT', '18H sup', '14 H', 'AM', '', '5H'];

function reelSynthetique() {
  const s = [''],
    idx = new Map([['', 0]]);
  const id = (t) => {
    if (!idx.has(t)) {
      idx.set(t, s.length);
      s.push(t);
    }
    return idx.get(t);
  };
  const d = {},
    pm = {},
    days = {};
  for (const j of ouvres('2026-01-05', '2026-04-30')) {
    const salles = {},
      r = [],
      x = {};
    const presents = IADE.filter(() => alea() < 0.75);
    for (const sid of SALLES) {
      if (alea() < 0.15) continue;
      const chir = pick(CHIRS);
      const type = alea() < 0.6 ? 1 : alea() < 0.8 ? 2 : 0;
      const staff =
        type === 1
          ? alea() < 0.85
            ? pick(presents.length ? presents : IADE)
            : '—'
          : type === 2
            ? alea() < 0.5
              ? 'MAR 3'
              : 'Wolter'
            : '';
      const v = [id(chir), id(staff), id(type === 1 ? pick(HORS) : ''), type];
      if (alea() < 0.1) v.push([[id(pick(IADE)), id(pick(['14H', 'AM', '11H45', '']))]]);
      salles[sid] = v;
      if (alea() < 0.08)
        (pm[j] ??= {})[sid] = alea() < 0.3 ? 0 : [id(pick(CHIRS)), id(pick(IADE)), id('11H45'), 1];
    }
    d[j] = salles;
    presents.forEach((n, i) => {
      const nom = (TABLEUR[n] ?? n).toUpperCase();
      const h = pick(['18h', '18 H', '16H', '14H', '11H45', '20H', '18H SUP', '16H30', '7H']);
      r.push([i, alea() < 0.3 ? '' : pick(CHIRS), 0, alea() < 0.1 ? 'XX' + nom + ' ' + h : nom + ' ' + h]);
    });
    for (const n of IADE.filter((m) => !presents.includes(m))) {
      const nom = (TABLEUR[n] ?? n).toUpperCase();
      const cat = pick(['OFF', 'OFF', 'CA', 'REC', 'AM', 'SS', 'RF', 'CA']);
      const txt =
        cat === 'REC'
          ? pick([nom, nom + ' 4H30', nom + ' 12/05', nom + ' 3 H'])
          : cat === 'CA' && alea() < 0.2
            ? nom + ' DC'
            : nom;
      (x[cat] ??= []).push(txt);
      if (alea() < 0.05) (x.OFF ??= []).push(nom);
    }
    days[j] = { p: 1, r, x };
  }
  // fichier 2027 fictif (fusionné par reelFusion2027) : quelques jours de décembre 2027
  const s7 = [''],
    id7 = (t) => {
      let k = s7.indexOf(t);
      if (k < 0) {
        k = s7.length;
        s7.push(t);
      }
      return k;
    };
  const d7 = {},
    pm7 = {},
    days7 = {};
  for (const j of ouvres('2027-12-06', '2027-12-17')) {
    d7[j] = {};
    for (const sid of SALLES) {
      if (alea() < 0.2) continue;
      d7[j][sid] = [
        id7(pick(CHIRS)),
        id7(pick(IADE.concat(['MAR 1', 'MAR 2', '—']))),
        id7(pick(['18H', '14H', ''])),
        alea() < 0.7 ? 1 : 2,
      ];
      if (alea() < 0.2)
        (pm7[j] ??= {})[sid] =
          alea() < 0.3 ? 0 : [id7(pick(CHIRS)), id7(pick(IADE)), id7('11H45'), 1, [[id7('Alex'), id7('AM')]]];
    }
    days7[j] = {
      p: 1,
      r: IADE.slice(0, 8).map((n, i) => [
        i,
        '',
        0,
        (TABLEUR[n] ?? n).toUpperCase() + ' ' + pick(['18H', '14H', '16H']),
      ]),
      x: { OFF: [TABLEUR.Cindy], RF: ['NADIA'] },
    };
  }
  return {
    j6: { R26R: { s, d, pm }, REEL26: { cols: {}, days, leave: [] } },
    j7: { R27: { s: s7, d: d7, pm: pm7 }, REEL27: { days: days7 } },
  };
}

const scenario = {
  LEAVE_REQUESTS: [
    {
      id: 1,
      role: 'iade',
      name: 'Sylvain',
      type: 'Congé annuel',
      debut: '2027-01-11',
      fin: '2027-01-15',
      status: 'validé',
    },
    {
      id: 2,
      role: 'iade',
      name: 'Alex',
      type: 'Arrêt maladie',
      debut: '2027-01-19',
      fin: '2027-01-20',
      status: 'validé',
    },
    {
      id: 3,
      role: 'iade',
      name: 'Cindy',
      type: 'Congé annuel',
      debut: '2027-01-25',
      fin: '2027-02-05',
      status: 'en attente',
    },
    {
      id: 4,
      role: 'iade',
      name: 'Philippe',
      type: 'Formation',
      debut: '2027-01-07',
      fin: '2027-01-07',
      status: 'validé',
    },
    {
      id: 5,
      role: 'iade',
      name: 'Nadia',
      type: 'Capitalisation heures en plus',
      debut: '2027-01-06',
      fin: '2027-01-08',
      status: 'validé',
    },
    {
      id: 6,
      role: 'iade',
      name: 'Thibault',
      type: 'Congé annuel',
      debut: '2027-01-04',
      fin: '2027-01-05',
      status: 'refusé',
    },
    {
      id: 7,
      role: 'mar',
      name: 'Wolter',
      type: 'Demande de ne pas travailler',
      debut: '2027-01-05',
      fin: '2027-01-06',
      status: 'en attente',
    },
    {
      id: 8,
      role: 'mar',
      name: 'Chessa',
      type: 'Souhaite ne pas travailler',
      debut: '2027-01-05',
      fin: '2027-01-05',
      status: 'validé',
    },
    {
      id: 9,
      role: 'mar',
      name: 'Guinot',
      type: 'Jour off',
      debut: '2027-01-07',
      fin: '2027-01-07',
      status: 'validé',
    },
    {
      id: 10,
      role: 'iade',
      name: 'Raphaël',
      type: 'Récupération heures supplémentaires',
      debut: '2026-02-10',
      fin: '2026-02-12',
      status: 'validé',
    },
    {
      id: 11,
      role: 'iade',
      name: 'Jean Yves',
      type: 'Congé annuel',
      debut: '2027-02-08',
      fin: '2027-02-12',
      status: 'en attente',
    },
  ],
  CHIR_VACANCES: [
    { name: 'Berges', debut: '2027-01-11', fin: '2027-01-15' },
    { name: 'Rizk', debut: '2027-01-11', fin: '2027-01-15' },
    { name: 'Muneton', debut: '2027-01-11', fin: '2027-01-15' },
    { name: 'Nicolau', debut: '2027-01-11', fin: '2027-01-15' },
    { name: 'Pelissier', debut: '2027-01-11', fin: '2027-01-15' },
    { name: 'Bardou', debut: '2027-01-18', fin: '2027-01-22' },
    { name: 'Monassier', debut: '2027-01-04', fin: '2027-01-08' },
  ],
  SOUHAITS: [
    { name: 'Carol', date: '2027-01-13', type: 'Repos souhaité', status: 'accepté' },
    { name: 'Natacha', date: '2027-01-21', type: 'Repos souhaité', status: 'en attente' },
    { name: 'Sébastien', date: '2027-01-06', type: 'Repos souhaité', status: 'accepté' },
  ],
  MAR_EXTRA: {
    '2027-01-05': {
      astreinteOp: 'Wolter',
      astreinte2: 'Chessa',
      coroCs: 'Guinot',
      csCoro: '',
      csApresMidi: 'Landi',
      csJournee: '',
      off: ['Mas', 'Perez'],
    },
    '2027-01-12': {
      astreinteOp: 'Mas',
      astreinte2: '',
      coroCs: '',
      csCoro: 'Perez',
      csApresMidi: '',
      csJournee: 'Wolter',
      off: ['Chessa'],
    },
  },
  EXCHANGES: [
    {
      id: 1,
      role: 'iade',
      status: 'validé',
      from: 'Nadia',
      to: 'Jean Yves',
      dateFrom: '2027-01-06',
      codeFrom: '18H',
      dateTo: '2027-01-06',
      codeTo: '14H',
    },
    {
      id: 2,
      role: 'iade',
      status: 'validé',
      from: 'Philippe',
      to: 'Raphaël',
      dateFrom: '2027-01-12',
      codeFrom: '18H',
      dateTo: '2027-01-14',
      codeTo: '18H',
    },
    {
      id: 3,
      role: 'iade',
      status: 'en attente',
      from: 'Carol',
      to: 'Alex',
      dateFrom: '2027-01-18',
      codeFrom: '18H',
      dateTo: '2027-01-18',
      codeTo: '16H',
    },
    {
      id: 4,
      role: 'mar',
      status: 'validé',
      from: 'Wolter',
      to: 'Mas',
      dateFrom: '2027-01-05',
      codeFrom: 'astreinteOp',
      dateTo: '2027-01-12',
      codeTo: 'salle',
    },
    { id: 5, role: 'iade', status: 'validé', title: 'Ancien échange', detail: 'libre' },
  ],
  OVERRIDES: [
    {
      id: 1,
      sector: null,
      roomId: 's3',
      weekday: 'lundi',
      demi: 'matin',
      parity: 'impaire',
      effectiveFrom: '2026-11-02',
      chir: 'Berges',
      staff: 'Sylvain',
      staffType: 'iade',
    },
    {
      id: 2,
      sector: null,
      roomId: 's1',
      weekday: 'mardi',
      demi: 'matin',
      parity: 'impaire',
      effectiveFrom: '2027-01-05',
      chir: 'Bassil',
      staff: 'IADE 7',
      staffType: 'iade',
      manual: true,
    },
    {
      id: 3,
      sector: null,
      roomId: 's9',
      weekday: 'jeudi',
      demi: 'apresmidi',
      parity: 'paire',
      effectiveFrom: '2027-01-14',
      chir: 'Salle fermée',
      staff: '—',
      staffType: 'mar',
    },
    {
      id: 4,
      once: true,
      manual: true,
      sector: null,
      roomId: 's2',
      weekday: 'mercredi',
      demi: 'matin',
      parity: 'paire',
      effectiveFrom: '2027-01-13',
      chir: 'Bassil',
      staff: 'Thibault',
      staffType: 'iade',
    },
    {
      id: 5,
      sector: null,
      roomId: 's6',
      weekday: 'vendredi',
      demi: 'matin',
      parity: 'paire',
      effectiveFrom: '2027-01-15',
      chir: 'Maurice',
      staff: 'Wolter',
      staffType: 'mar',
      manual: true,
    },
  ],
  PAIE_FICHE: {
    '2026-02-03|Sylvain': { t: 'W', a: 465, d: 1080 },
    '2026-02-04|Sylvain': { t: 'X' },
    '2026-02-05|Nadia': { t: 'CA' },
    '2026-02-06|Nadia': { t: 'REC', h: 3 },
    '2026-03-02|Alex': { t: 'REPOS' },
  },
  ...reelSynthetique(),
};

// ---------------------------------------------------------------- exécution de l'ancien code
const ctx = vm.createContext({ console, setTimeout: () => 0, clearTimeout: () => {} });
for (const f of FICHIERS) vm.runInContext(readFileSync(join(dir, f), 'utf8'), ctx, { filename: f });
ctx.__scenario = JSON.parse(JSON.stringify(scenario));

const sondes = `
;globalThis.__out = (() => {
  const S = __scenario;
  LEAVE_REQUESTS = S.LEAVE_REQUESTS; CHIR_VACANCES = S.CHIR_VACANCES; SOUHAITS = S.SOUHAITS; MAR_EXTRA = S.MAR_EXTRA;
  EXCHANGES = S.EXCHANGES; OVERRIDES = S.OVERRIDES; PAIE.fiche = S.PAIE_FICHE;
  R26R = S.j6.R26R; REEL26 = S.j6.REEL26; reelFusion2027(S.j7);
  let id = 1000; nextId = () => ++id;
  const journal = []; logChange = (cat, text) => journal.push([cat, text]);
  // Le cache est invalidé à chaque action de l'utilisateur dans l'appli : ici, une fois pour toutes.
  autoStampNow = () => 'fixe'; autoIadeReset();
  const out = {};
  const plain = v => JSON.parse(JSON.stringify(v, (k, x) => x instanceof Set ? [...x] : x));
  const W = (d, f) => { const o = []; for(const x = parseIsoDate(d); toIso(x) <= f; x.setDate(x.getDate() + 1)) o.push(toIso(x)); return o; };
  const SECS = ['bloc','crori','endo'], DEMIS = ['matin','apresmidi'];
  const dk = iso => dayKeyFromDate(parseIsoDate(iso));

  // 1. Lecture des salles (gabarit, modifications, échanges, répartition automatique, réel, vacances chirurgiens)
  const datesSalles = W('2027-01-04', '2027-01-24').concat(['2026-02-03','2026-02-04','2026-03-10','2026-04-06','2027-05-06','2027-12-07','2027-12-08','2028-01-03']);
  out.roomData = datesSalles.map(iso => [iso, SECS.map(sec => DEMIS.map(dm => getRoomDataForDate(iso, dk(iso) || 'lundi', dm, sec)))]);
  out.roomDataNoAuto = ['2027-01-05','2027-01-12'].map(iso => [iso, getRoomDataForDate(iso, dk(iso), 'matin', 'bloc', true)]);
  out.roomDataSamedi = getRoomDataForDate('2027-01-09', 'samedi', 'matin', 'bloc');

  // 2. Répartition automatique
  const lundis = W('2027-01-04', '2027-03-01').filter(i => dk(i) === 'lundi');
  out.autoWeeks = lundis.map(m => [m, autoIadeWeek(m)]);
  out.autoInputs = ['2027-01-04','2027-01-13','2026-12-07','2027-11-11'].map(i => [i, plain(autoIadeDayInputs(i, dk(i)))]);
  out.autoIssues = lundis.map(m => [m, autoIadeWeekIssues(m)]);
  out.autoStats = autoIadeStats('2026-12-01', '2027-02-28');
  out.dayNeeds = W('2027-01-04','2027-01-17').concat(['2026-03-10','2027-11-11']).map(i => [i, dayNeeds(i)]);
  out.volant = W('2027-01-01','2027-01-31').map(i => [i, volantDay(i)]);
  out.volantPlan = volantPlan(2027);
  out.roulSim = roulSimulate(2027);
  out.leaveImpact = [LEAVE_REQUESTS[2], LEAVE_REQUESTS[10], LEAVE_REQUESTS[0], {role:'mar', type:'Jour off', debut:'2027-01-01', fin:'2027-01-02'}, {role:'iade', type:'Congé annuel', debut:'2026-01-01', fin:'2026-01-05'}].map(r => leaveImpact(r));
  autoIadeReset();

  // 3. Horaires et statuts des IADE
  const iades = IADE_TEAM.map(p => p.name);
  const datesH = W('2027-01-04','2027-01-24').concat(['2026-02-03','2026-12-07','2026-12-08']);
  out.codes = datesH.map(i => [i, iades.map(n => [iadeCode(n, i, dk(i)), plannedIadeCode(n, i, dk(i)), baseIadeCode(n, i, dk(i)) ?? null, iadeScheduledCode(n, i), flexCode(i, dk(i))])]);
  out.horsPeriode = ['Natacha','Nouvelle IADE','Carol','Nathalie','Alex'].map(n => [n, ['2026-06-01','2026-12-05','2027-01-04'].map(i => iadeHorsPeriode(n, i)), iadeHorsMois(n, 2026, 11), iadeHorsMois(n, 2027, 0)]);
  out.weekHours = IADE_TEAM.map(p => [p.name, plannedWeekHours(p, '2027-01-04'), plannedWeekHours(p, '2027-01-11')]);
  out.unplaced = IADE_TEAM.map(p => [p.name, iadeWeekUnplaced(p, '2027-01-06'), iadeWeekUnplaced(p, '2027-01-13')]);
  out.dayStatus = ['2027-01-05','2027-01-06','2027-01-12','2027-01-13'].map(i => [i, IADE_TEAM.map(p => [iadeDayStatus(p, i, dk(i), 'matin'), iadeDayStatus(p, i, dk(i), 'apresmidi'), iadeDayStatus(p, i, dk(i))])]);
  out.restGap = datesH.map(i => [i, IADE_TEAM.map(p => restGapHours(p, i))]);
  out.issueIndex = ['2027-01-05','2027-01-13','2026-03-10'].map(i => [i, plain(issueDayIndex(i))]);

  // 4. Repères éditeur et remplaçants
  out.cellIssues = W('2027-01-04','2027-01-15').concat(['2026-03-10']).map(i => [i, SECS.flatMap(sec => DEMIS.map(dm => { const data = getRoomDataForDate(i, dk(i) || 'lundi', dm, sec); return Object.keys(data).map(rid => cellIssues(i, dk(i), dm, rid, data[rid])); }))]);
  out.cellIssuesExtra = [
    cellIssues('2027-01-05', 'mardi', 'matin', 's1', {chir:'Bassil', staff:'Wolter'}),
    cellIssues('2027-01-05', 'mardi', 'matin', 's1', {chir:'Bassil', staff:'Mas'}),
    cellIssues('2027-01-06', 'mercredi', 'apresmidi', 's3', {chir:'Berges', staff:'Nadia'}),
    cellIssues('2027-01-06', 'mercredi', 'apresmidi', 's3', {chir:'Berges', staff:'Natacha'}),
    cellIssues('2027-01-06', 'mercredi', 'matin', 's3', {chir:'Berges', staff:'Philippe'}),
    cellIssues('2027-01-11', 'lundi', 'matin', 's11', {chir:'Monassier', staff:'Sylvain'}),
    cellIssues('2026-12-07', 'lundi', 'matin', 's3', {chir:'Berges', staff:'IADE 2'}),
    cellIssues('2027-01-07', 'jeudi', 'matin', 's3', {chir:'Berges', staff:'Christine'}),
    cellIssues('2027-01-07', 'jeudi', 'apresmidi', 's3', {chir:'Berges', staff:'Thibault', hor:'11H45'}),
    cellIssues('2027-01-07', 'jeudi', 'matin', 's3', {chir:'Berges', staff:'—', staffType:'mar'}),
    cellIssues('2027-01-07', 'jeudi', 'matin', 's3', {chir:'Berges', staff:'—'}),
    cellIssues('2027-01-07', 'jeudi', 'matin', 's3', {chir:'Berges', staff:'', reel:true, staffType:'iade', hor:'18H'}),
    cellIssues('2027-01-07', 'jeudi', 'matin', 's3', {chir:'Berges', staff:'', reel:true}),
    cellIssues('2027-01-07', 'jeudi', 'matin', 's3', {chir:'Fermé', staff:'X'}),
    cellIssues('2027-01-07', 'jeudi', 'matin', 's3', {chir:'Berges', staff:'X', ferie:true}),
  ];
  const ctxs = [['iade','2027-01-05','mardi','matin','s3'],['iade','2027-01-06','mercredi','apresmidi','s7'],['mar','2027-01-05','mardi','matin','s1'],['mar','2027-01-07','jeudi','apresmidi','coro1'],['iade','2027-01-12','mardi','matin','s4'],['iade','2027-01-13','mercredi','matin','s5']];
  out.suggest = ctxs.map(([t, i, k, dm, rid]) => { const sec = ROOMS.find(r => r.id === rid).sector; const cell = getRoomDataForDate(i, k, dm, sec)[rid]; return suggestReplacements(t, {roomId:rid, dayKey:k, demi:dm, iso:i, cell}); });
  out.weekLoad = ['Sylvain','Wolter','Nadia'].map(n => [n, weekLoad(n, '2027-01-06')]);

  // 5. Échanges
  out.exchangeOn = W('2027-01-04','2027-01-19').map(i => [i, ['Nadia','Jean Yves','Philippe','Raphaël','Carol','Alex','Wolter','Mas'].map(n => [exchangeOn(n, i), exchangeOn(n, i, true)])]);
  out.exchangeMap = ['2027-01-05','2027-01-06','2027-01-12','2027-01-14'].map(i => [i, exchangeStaffMap(i), validatedExchangesOn(i).map(x => x.id)]);
  out.slotLabel = [['mar','astreinteOp'],['mar','salle'],['mar','zz'],['mar',''],['iade','18H'],['iade','zz'],['iade','']].map(([r, c]) => slotLabel(r, c));
  out.exchangeTitle = EXCHANGES.map(exchangeTitle);
  out.exchangeError = [
    ['iade','','','','','',''], ['iade','Nadia','2027-01-20','18H','Nadia','2027-01-20','18H'], ['iade','Nadia','2027-01-20','18H','Alex','2027-01-20','18H'],
    ['iade','Sylvain','2027-01-12','18H','Alex','2027-01-12','16H'], ['iade','Nadia','2027-01-06','18H','Alex','2027-01-07','18H'],
    ['iade','Nadia','2027-01-09','18H','Alex','2027-01-10','18H'], ['iade','Nadia','2027-05-06','18H','Alex','2027-05-06','14H'],
    ['iade','Nadia','2027-01-25','18H','Alex','2027-01-25','16H'], ['iade','Nadia','2027-01-27','14H','Alex','2027-01-27','18H'],
    ['iade','Nadia','2027-01-27','18H','Alex','2027-01-27','14H'], ['iade','Nadia','2027-01-27','18H','Alex','2027-01-29','18H'],
    ['iade','Nadia','2027-01-27','18H','Alex','2027-01-27','18H'], ['iade','Nadia','2027-01-27','18H','Cindy','2027-01-28','18H'],
    ['iade','Nadia','2027-01-27','18H','Philippe','2027-01-26','18H'], ['iade','Thibault','2027-01-27','18H','Raphaël','2027-01-28','18H'],
    ['mar','Guinot','2027-01-05','coroCs','Landi','2027-01-05','csApresMidi'], ['mar','Guinot','2027-01-05','astreinteOp','Landi','2027-01-05','csApresMidi'],
    ['mar','Guinot','2027-01-05','salle','Landi','2027-01-05','astreinte2'], ['mar','Cuignet','2027-01-04','salle','Landi','2027-01-11','salle'],
  ].map(a => exchangeError(...a));
  const gens = ['Nadia','Alex','Sébastien','Philippe','Cindy','Christine'];
  out.exchangeErrorGen = [];
  for(const a of gens) for(const b of gens) for(const [d1, d2] of [['2027-01-27','2027-01-27'],['2027-01-26','2027-01-28'],['2027-01-29','2027-01-26']]){
    const c1 = iadeScheduledCode(a, d1) || '18H', c2 = iadeScheduledCode(b, d2) || '14H';
    out.exchangeErrorGen.push([a, d1, c1, b, d2, c2, exchangeError('iade', a, d1, c1, b, d2, c2)]);
  }
  const ancien = MAR_EXTRA; MAR_EXTRA = JSON.parse(JSON.stringify(ancien));
  applyMarExchange(EXCHANGES[3]); applyMarExchange({role:'mar', from:'Chessa', to:'Perez', codeFrom:'astreinte2', dateFrom:'2027-01-05', codeTo:'csCoro', dateTo:'2027-01-12'}); applyMarExchange({role:'mar', from:'X', to:'Y', codeFrom:'coroCs', dateFrom:'2027-01-20', codeTo:'astreinteOp', dateTo:'2027-01-21'}); applyMarExchange({role:'iade', codeFrom:'18H'});
  out.applyMarExchange = MAR_EXTRA; MAR_EXTRA = ancien;

  // 6. Modifications (récurrentes et ponctuelles)
  const ov0 = OVERRIDES;
  const casOv = [
    () => upsertOverride('s4', 'lundi', 'matin', 'impaire', '2026-12-07', {chir:'Rizk', staff:'IADE 3'}, {chir:'Nicolau'}),
    () => upsertOverride('s4', 'lundi', 'matin', 'impaire', '2026-12-07', {chir:'Rizk', staff:'IADE 3'}, {staff:'Wolter'}),
    () => upsertOverride('s3', 'lundi', 'matin', 'impaire', '2026-11-02', {chir:'Berges', staff:'Sylvain'}, {staff:'—'}),
    () => upsertOverride('s6', 'vendredi', 'matin', 'paire', '2027-01-15', {chir:'Maurice', staff:'Wolter', baseStaff:'MAR 2'}, {staff:'Mas', chir:'Lassave'}),
    () => upsertOverride('s9', 'mardi', 'matin', 'impaire', '2027-01-05', {chir:'Bardou', staff:'MAR 1'}, {chir:'Bardou'}),
    () => { const c = getRoomDataForDate('2027-01-05', 'mardi', 'matin', 'bloc'); const rid = Object.keys(c).find(r => c[r].auto); return upsertOverride(rid, 'mardi', 'matin', 'impaire', '2027-01-05', c[rid], {staff:'Sylvain'}); },
    () => { const c = getRoomDataForDate('2027-01-13', 'mercredi', 'matin', 'bloc'); return upsertOverride('s2', 'mercredi', 'matin', 'paire', '2027-01-13', c.s2, {staff:'IADE 1'}); },
    () => { const c = getRoomDataForDate('2027-01-06', 'mercredi', 'apresmidi', 'bloc'); const rid = Object.keys(c).find(r => c[r].auto); return setIadeOnce('2027-01-06', 'mercredi', 'paire', rid, 'apresmidi', c[rid], c[rid].baseStaff); },
  ];
  out.overrides = casOv.map(f => { OVERRIDES = JSON.parse(JSON.stringify(ov0)); journal.length = 0; autoIadeReset(); f(); return {overrides: OVERRIDES, journal: journal.slice()}; });
  OVERRIDES = ov0; autoIadeReset();

  // 7. Absences, habilitations, cases
  out.leave = ['Sylvain','Alex','Cindy','Nadia','Wolter','Guinot'].map(n => [n, getOnLeave(n), ['2027-01-07','2027-01-12','2027-01-19','2027-01-26'].map(i => getOnLeaveAtDate(n, i))]);
  out.chirVac = [['Berges','2027-01-11'],['Berges','2027-01-16'],['Bassil','2027-01-11']].map(([n, i]) => isChirOnVacanceAtDate(n, i));
  out.skillFor = [['Christine',true,'s7','Bardou'],['Christine',true,'s3','Berges'],['Nadia',true,'s11','Monassier'],['Wolter',false,'s3','Berges'],['Inconnu',true,'s3','Berges'],['Nadia',true,'s1','Rien']].map(([n, b, r, c]) => skillFor(n, b, {roomId:r, chir:c}));
  out.skillForNull = skillFor('Nadia', true, null);
  const cells = [null, {chir:'', staff:''}, {chir:'Fermé', staff:'X'}, {chir:'Berges', staff:'—'}, {chir:'Berges', staff:''}, {chir:'Berges', staff:'IADE 2'}, {chir:'Berges', staff:'Nadia'}, {chir:'Berges', staff:'MAR 1'},
    {chir:'Berges', staff:'—', staffType:'mar'}, {chir:'Berges', staff:'', reel:true}, {chir:'Berges', staff:'', reel:true, staffType:'iade'}, {chir:'Berges', staff:'Wolter', reel:true, staffType:'mar'}, {chir:'Berges', staff:'Natacha + X'}];
  out.cells = cells.map(c => [isOpenSlot(c), c ? isStaffMissing(c) : null, c ? staffTypeOfCell(c) : null]);
  out.generic = ['IADE 3','iade12','MAR 1',' MAR  2 ','IADE','Nadia','',null].map(t => [isGenericStaff(t), isIadeGeneric(t)]);
  out.cellHasStaff = [[null,'A'],[{staff:'A'},'A'],[{staff:'B', also:[{name:'A', abs:false}]},'A'],[{staff:'B', also:[{name:'A', abs:true}]},'A'],[{staff:'B'},'A']].map(([c, n]) => cellHasStaff(c, n));
  out.applyChirVac = ['2027-01-11','2027-01-12'].map(i => applyChirVacances({s3:{chir:'Berges',staff:'IADE 2'}, s4:{chir:'Rizk',staff:'IADE 3'}, s5:{chir:'Muneton',staff:'IADE 4'}, s7:{chir:'Bardou',staff:'X'}, s8:{chir:'',staff:''}, s11:{chir:'Monassier',staff:'Y'}}, ROOMS.filter(r => r.sector === 'bloc'), i));
  out.flags = [['Cindy','2027-01-26'],['Carol','2027-01-13'],['Natacha','2027-01-21'],['Thibault','2027-01-04'],['Wolter','2027-01-05'],['X',''] ].map(([n, i]) => [requestFlags(n, i), marNoWork(n, i)]);

  // 8. Petites fonctions de la répartition
  out.codeClass = ['18H','20H','16H','14H','11H45','X',''].map(c => [codeClass(c), autoCodeCover(c), codeTimes(c)]);
  out.hhmm = ['7h45','18h00','','x', null].map(hhmmToNum);
  out.noise = ['Nadia|ortho|2027-01-04','', 'é'].map(autoNoise);
  out.hungarian = [[[1,2],[2,1]], [[4,1,3],[2,0,5],[3,2,2]], [[5,9,1,8],[10,3,2,7]], [[1e6,1e6,3000],[1,1e6,3000]]].map(hungarianAssign);
  out.perms = [['a','b','a'],[],['x']].map(autoPerms);
  out.chirNames = ['Berges / Pelissier','FIV Tourné','',null,'Rien'].map(chirNamesInText);
  out.skillIndex = [['s3','Berges'],['s1','Lanfrey'],['s11',''],['coro1',''],['s1','Rien']].map(([r, c]) => skillIndexForCell(r, c));
  out.labelKey = [' iade  3 ', 'IADE 10'].map(autoLabelKey);

  // 9. Planning réel et fiche horaire
  out.reelRooms = ['2026-01-06','2026-02-03','2026-04-30','2027-12-07','2028-01-05'].map(i => [i, reelRooms(i)]);
  out.reelDay = ['2026-01-05','2027-12-08','2028-01-04','',null].map(i => !!reelDay(i));
  out.reelOn = ['2026-01-05','2028-01-02','2028-01-03','',null].map(reelOn);
  out.reelCode = [{a:705,d:1080},{a:465,d:1185},{a:465,d:1080},{a:465,d:960},{a:465,d:840},{a:465,d:600}].map(reelCode);
  out.reelHm = [0, 465, 1185, 61].map(reelHm);
  const noms = ['Philippe','Sylvain','Nadia','Carol','Alex','Nathalie','Jean Yves','Christine','Raphaël','Cindy','Sébastien','Thibault','Natacha','Nouvelle IADE'];
  out.ficheDay = W('2026-01-05','2026-05-10').concat(W('2027-12-06','2027-12-12')).map(i => [i, noms.map(n => ficheDay(n, i))]);
  out.ficheIdx = {first: ficheIdx.first, d: Object.fromEntries(Object.entries(ficheIdx.d).filter(([i]) => i < '2026-01-20' || i >= '2027-12-01'))};
  out.reelMonth = [[2025,11],[2026,0],[2026,1],[2026,2],[2026,3],[2026,4],[2026,9],[2026,11],[2027,11],[2028,0]].map(([y, m]) => [y, m, IADE_TEAM.map(p => reelMonth(p, y, m))]);
  out.reelCaDays = IADE_TEAM.map(p => reelCaDays(p, '2026-01-01', '2026-05-31'));
  out.ficheData = [[2026,0],[2026,1],[2026,2],[2026,3]].map(([y, m]) => ficheData(y, m));
  out.ficheTimes = [{hh:11,mm:45},{hh:20,mm:null},{hh:18,mm:null},{hh:7,mm:null},{hh:16,mm:30}].map(ficheTimes);
  out.fmt = [0, 1, 6.25, 10.5, -2.75, 0.999].map(h => [ficheDur(h), ficheH(h), ficheEcart(h)]);
  out.ficheHM = [0, 465, 1185.6].map(ficheHM);
  out.ficheDateLabel = ['2026-01-05','2026-08-15'].map(ficheDateLabel);
  out.ficheLabel = [[{t:'CA'},'2026-03-10'],[{t:'CA'},'2026-07-10'],[{t:'REC', h:3.5},'2026-03-10'],[{t:'REC', h:3.5, est:true},'2026-03-10'],[{t:'RECF', lab:'12/05'},'x'],[{t:'RECF'},'x'],[{t:'AM'},'x'],[{t:'W'},'x'],[{t:''},'x']].map(([c, i]) => ficheLabel(c, i));
  out.ficheParse = ['', '  ', '7h45-18h', '7:45 à 18:00', '18h-7h', '7h60-8h', '-', 'vide', 'r', 'CA', 'rec 3h30', 'a.mal', 'A MAL', 'FERIE 7H', 'xyz', 'REPOS 0h'].map(v => [v, ficheParseInput(v) ?? 'undefined']);
  out.ficheNorm = ['Raphaël', null, 'jean-yves'].map(ficheNorm);
  out.ficheContrat = [['Christine','2026-06-30',18],['Christine','2026-07-01',18],['Nadia','2026-01-01',30.75]].map(a => ficheContrat(...a));
  out.ficheEst = [['Christine','2026-02-03'],['Nadia','2026-02-07'],['Sylvain','2026-02-03']].map(a => ficheEst(...a));
  out.ficheHabit = [['Sylvain','2026-02-03'],['Nadia','2026-03-04'],['Inconnu','2026-03-04']].map(a => ficheHabit(...a));
  out.ficheWeeks = [[2026,1],[2026,5]].map(a => ficheWeeks(...a));
  out.reelCell = [null, 0, S.j6.R26R.d['2026-01-05'].s1].map(reelCell);
  out.reelDemi = Object.keys(S.j6.R26R.pm).slice(0, 3).flatMap(i => Object.keys(S.j6.R26R.pm[i]).map(rid => [i, rid, reelDemi(i, R26R.d[i], rid, 'apresmidi'), reelDemi(i, R26R.d[i], rid, 'matin')]));
  out.fusion = {s: R26R.s.length, d: Object.keys(R26R.d).length, pm: R26R.pm['2027-12-07'] || null, days: Object.keys(REEL26.days).length};
  out.journal = journal;
  return out;
})();`;

vm.runInContext(sondes, ctx, { filename: 'sondes.js' });
const sortie = JSON.stringify({ scenario, sorties: ctx.__out });
if (/@|\b0\d(?: \d\d){4}\b/.test(sortie))
  throw new Error('Coordonnées personnelles détectées dans la fixture : abandon.');
writeFileSync(dst, sortie + '\n');
console.log('Fixture écrite :', dst, Math.round(sortie.length / 1024), 'Kio');
