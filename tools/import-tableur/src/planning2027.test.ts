import { describe, expect, it } from 'vitest';
import { classeurMemoire, type Valeur } from './classeur.js';
import { convertirPlanning2027, HDR, hhmm, label, staff } from './planning2027.js';

describe('label', () => {
  it.each([
    ['', ''],
    ['BASSIL', 'Bassil'],
    ['FIV TOURNE', 'FIV Tourné'],
    ['MARTINEZ QUENTIN', 'Martinez Q'],
    ['Lassave / martinez claudine', 'Lassave / Martinez C'],
    ['BERGES PELISSIER', 'Berges / Pelissier'],
    ['PERET : FLAGIELLO 9H', 'Peret / Flagiello 9H'],
    ['TAVI CH', 'Tavi CH'],
    ['Dr Nouveau', 'Dr Nouveau'],
    ['congé BASSIL', 'Salle fermée — Bassil (absent)'],
    ['Fermée', 'Salle fermée'],
    ['fermee travaux', 'Salle fermée travaux'],
  ])('« %s » → « %s »', (brut, attendu) => {
    expect(label(brut)).toBe(attendu);
  });
});

describe('staff', () => {
  const p = (nom: string, hor: string, type: 1 | 2, fin: number | null = null, debut1145 = false) => ({
    nom,
    hor,
    type,
    fin,
    debut1145,
  });
  it.each<[string, ReturnType<typeof p>[]]>([
    ['', []],
    ['Nadia 18H / Wolter', [p('Nadia', '18H', 1, 1080), p('Wolter', '', 2)]],
    ['Nadia 18H · Dr Mas', [p('Nadia', '18H', 1, 1080), p('Mas', '', 2)]],
    ['Alex 11H45', [p('Alex', '11H45', 1, 1080, true)]],
    ['Alex 11H45-20H', [p('Alex', '11H45-20H', 1, 1200, true)]],
    ['Sylvain 14H + HS 14H-19H', [p('Sylvain', '14H + HS 19H', 1, 1140)]],
    ['Cindy renfort après-midi', [p('Cindy', 'renfort après-midi', 1)]],
    ['Raphaël 20H (garde)', [p('Raphaël', '20H', 1, 1200)]],
    ['Jean-Yves 16H30', [p('Jean Yves', '16H30', 1, 990)]],
    ['Marion 18H', [p('Marion', '18H', 1, 1080)]],
    ['MAR 3', [p('MAR 3', '', 2)]],
    ['MAR (remplaçant)', [p('MAR', '', 2)]],
    ['HS 7H45 - 14H', [p('—', 'HS 7H45-14H', 1)]],
    ['inconnu 18H', []],
  ])('« %s »', (brut, attendu) => {
    expect(staff(brut)).toEqual(attendu);
  });
  it('hhmm', () => {
    expect([hhmm(1080), hhmm(1065), hhmm(705)]).toEqual(['18H', '17H45', '11H45']);
  });
});

/** Classeur minimal : un seul jour (lundi 04/01/2027, semaine 1 impaire) en janvier, les autres mois vides. */
function classeur(modif?: (janvier: Valeur[][]) => void) {
  const ligne = (vals: Record<number, Valeur>) => {
    const l: Valeur[] = Array<Valeur>(32).fill(null);
    for (const [c, v] of Object.entries(vals)) l[Number(c) - 1] = v;
    return l;
  };
  const jour = new Date(Date.UTC(2027, 0, 4));
  const janvier: Valeur[][] = [
    ligne({ 2: 'IMPAIRE', ...Object.fromEntries(HDR.map((h, i) => [3 + i, h.toLowerCase()])) }),
    ligne({
      2: '4 janv.',
      3: 'BASSIL',
      4: 'FIV TOURNE',
      23: 'NADIA / RAPHAEL',
      26: 'Cyndie',
      28: 'Sylvain',
      30: 1.5,
      32: jour,
    }),
    ligne({
      2: 'Anesth.',
      3: 'Nadia 18H / Wolter',
      6: 'quelqu un',
      7: '(note)',
      21: 'Carol renfort',
      32: jour,
    }),
    ligne({ 2: 'Chir.', 3: 'BASSIL', 5: 'BERGES', 32: jour }),
    ligne({ 2: 'Anesth.', 3: 'Nadia 18H / Wolter', 5: 'Alex 11H45', 32: jour }),
  ];
  modif?.(janvier);
  const roulement: Valeur[][] = Array.from({ length: 4 }, () => []);
  roulement.push(['Carol', null, '18H', '16H', 'repos', '14H', '18H'], ['Inconnue', null, '18H'], [null]);
  const conges: Valeur[][] = Array.from({ length: 19 }, () => []);
  conges.push(
    ['Cyndie', 'Arrêt maladie', new Date(Date.UTC(2027, 0, 1)), new Date(Date.UTC(2027, 0, 10))],
    ['Nadia', 'Récup férié', new Date(Date.UTC(2027, 0, 4)), null],
    ['Alex', 'Formation', new Date(Date.UTC(2027, 0, 4)), null],
    ['Alex', 'CP', null, null],
  );
  const mois = 'Janvier Février Mars Avril Mai Juin Juillet Août Septembre Octobre Novembre Décembre'.split(
    ' ',
  );
  return classeurMemoire({
    'Roulement Équipe 11': roulement,
    Congés: conges,
    ...Object.fromEntries(mois.map((m) => [`${m} 2027`, m === 'Janvier' ? janvier : []])),
  });
}

describe('convertirPlanning2027', () => {
  it('produit le même format que convertir2027.py', () => {
    const { sortie, bilan } = convertirPlanning2027(classeur());
    expect(sortie).toEqual({
      R27: {
        s: ['', 'Bassil', 'Nadia', '18H', 'Wolter', 'FIV Tourné', 'Berges', 'Alex', '11H45'],
        d: { '2027-01-04': { s1: [1, 2, 3, 1, [[4, 0]]], s2: [5, 0, 0, 0] } },
        pm: { '2027-01-04': { s2: 0, s3: [6, 7, 8, 1] } },
      },
      REEL27: {
        days: {
          '2027-01-04': {
            p: 12,
            r: [
              [0, '', 0, 'ALEX 11H45'],
              [1, '', 0, 'CAROL 18H'],
              [2, '', 0, 'NADIA 18H'],
            ],
            x: {
              OFF: ['NADIA', 'RAPHAEL'],
              CA: ['CINDY'],
              REC: ['SYLVAIN 1H5H'],
              AM: ['CINDY'],
              RF: ['NADIA'],
            },
          },
        },
      },
    });
    expect(bilan).toEqual({
      onglets: 12,
      jours: 1,
      premier: '2027-01-04',
      dernier: '2027-01-04',
      demiJourneesPm: 2,
      nonLues: 1,
    });
  });

  it('ignore la date répétée sur les lignes suivantes du jour (classeur v63)', () => {
    const { bilan } = convertirPlanning2027(
      classeur((j) => {
        (j[3] as Valeur[])[1] = '4';
      }),
    );
    expect(bilan.jours).toBe(1);
  });

  it('vérifie les en-têtes de salles et la forme des jours', () => {
    expect(() =>
      convertirPlanning2027(
        classeur((j) => {
          (j[0] as Valeur[])[2] = 'SALLE X';
        }),
      ),
    ).toThrow('En-têtes de salles inattendus');
    expect(() =>
      convertirPlanning2027(
        classeur((j) => {
          (j[2] as Valeur[])[1] = 'Chir.';
        }),
      ),
    ).toThrow('Jour mal formé');
  });

  it('exige des dates dans l’onglet Congés', () => {
    const wb = classeur();
    const conges = wb.feuille('Congés');
    const faux = {
      ...wb,
      feuille: (n: string) =>
        n === 'Congés'
          ? {
              ...conges,
              cell: (r: number, c: number) => (r === 20 && c === 3 ? 'demain' : conges.cell(r, c)),
            }
          : wb.feuille(n),
    };
    expect(() => convertirPlanning2027(faux)).toThrow('date attendue');
  });
});
