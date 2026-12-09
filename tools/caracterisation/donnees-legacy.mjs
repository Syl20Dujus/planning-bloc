// Fige le comportement de l'ancien js/01-donnees.js dans une fixture JSON (tests de caractérisation).
// Usage : node tools/caracterisation/donnees-legacy.mjs <chemin vers js/01-donnees.js> [sortie.json]
// L'ancien fichier est exécuté tel quel dans une VM Node ; les coordonnées personnelles (tél., courriel, adresse)
// ne sont jamais écrites dans la fixture.
import { readFileSync, writeFileSync } from 'node:fs';
import vm from 'node:vm';

const [src, dst = 'packages/domain/src/referentiels/__fixtures__/donnees-legacy.json'] =
  process.argv.slice(2);
if (!src) {
  console.error('Usage : node tools/caracterisation/donnees-legacy.mjs <js/01-donnees.js> [sortie.json]');
  process.exit(1);
}

const sondes = `
;globalThis.__out = (() => {
  const sansContacts = (p) => { const { tel, email, adresse, ...reste } = p; return reste; };
  const cellules = [];
  for (const par of ['impaire', 'paire']) for (const j of JOURS) for (const demi of ['matin', 'apresmidi'])
    for (const r of ROOMS) { const c = PLANNING[par][j][demi][r.id]; if (c) cellules.push([r.id, c.chir, c.staff]); }
  const chirTextes = [...new Set(cellules.map(c => c[1]))];
  const staffTextes = [...new Set(cellules.map(c => c[2]))].concat(['Dr Wolter', 'alexandre', 'NADIA 18H', '', 'MAR Remplaçant']);
  const noms = IADE_TEAM.map(p => p.name).concat(MAR_TEAM.map(m => m.name), ['', 'X', 'Chirurgien Remplaçant']);
  return {
    ROOMS, PLANNING, JOURS, JOUR_LABELS, JOURS_7, JOUR_LABELS_FULL, HORAIRES, SPECIALTIES, PERSON_COLOR_PALETTE,
    CHIRURGIENS, CLOSED_LABEL, ORTHO_ROOM_IDS, DIGESTIF_ROOM_IDS,
    IADE_TEAM: IADE_TEAM.map(sansContacts), IADE_SEMAINE_IMPAIRE, IADE_SEMAINE_PAIRE, ROUL_ADJ_START,
    IADE_ENTREE_EXEMPLE, IADE_ENTREE_ANCIENNES, IADE_CONTRATS, IADE_CADRES,
    ANCIENNETE_THRESHOLDS_PRIME, ANCIENNETE_THRESHOLDS_CONGE, SECTOR_SKILLS, SKILLS_MATRIX, MAR_SKILLS_MATRIX,
    MODE_LABELS, IADE_NAMES, IADE_GENERIC, MAR_GENERIC, MAR_NAMES_BASE, MAR_TEAM: MAR_TEAM.map(sansContacts), MAR_NAMES,
    EQUIPE_BLOC: EQUIPE_BLOC.map(sansContacts), NON_ABSENCE_TYPES, IADE_GROUP_LABELS, IADE_REQ_TYPES, MAR_REQ_TYPES,
    FAMILIAL_DURATIONS,
    sondes: {
      personColor: noms.map(n => [n, personColor(n)]),
      knownPersonName: staffTextes.map(t => [t, knownPersonName(t)]),
      findChirBySubstring: chirTextes.map(t => [t, findChirBySubstring(t)?.name ?? null]),
      specialtyOfCell: cellules.map(([r, c]) => [r, c, specialtyOfCell(r, c)]),
      isClosedLabel: chirTextes.concat(['Salle fermée — Bassil (absent)', '  fermé', 'Salle 3']).map(t => [t, isClosedLabel(t)]),
      chirNamesLive: chirNamesLive(),
      horaireInfo: ['14H', '20H', '17H', ''].map(c => [c, horaireInfo(c)]),
      durToHours: HORAIRES.map(h => h.dur).concat(['', '7h', '0h30']).map(d => [d, durToHours(d)]),
      fmtHours: [0, 1, 6.25, 10.25, -1.5, 0.99999, 35, 30.75, -0.25].map(h => [h, fmtHours(h)]),
      specialtyById: ['ortho', 'esthetique'].map(id => [id, specialtyById(id) ?? null]),
    },
  };
})();`;

const ctx = vm.createContext({});
vm.runInContext(readFileSync(src, 'utf8') + sondes, ctx, { filename: '01-donnees.js' });
const sortie = JSON.stringify(ctx.__out, null, 1);
if (/@|\b0\d(?: \d\d){4}\b/.test(sortie))
  throw new Error('Coordonnées personnelles détectées dans la fixture : abandon.');
writeFileSync(dst, sortie + '\n');
console.log('Fixture écrite :', dst);
