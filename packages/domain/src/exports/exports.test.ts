/**
 * Étape 6d : caractérisation des exports (js/11 : PDF, ZIP, CRC-32, .xlsx, agenda ; relevé PDF de js/06, fiche
 * horaire de js/05, planning du mois et planning global de js/10) contre l'ancien code exécuté sur le scénario
 * synthétique (tools/caracterisation/exports-legacy.mjs). Les fichiers sont comparés octet pour octet (SHA-256).
 * En cas d'écart, le fichier produit est écrit dans le dossier temporaire pour comparaison.
 */
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import * as P from '../index.js';

const lire = (chemin: string) => JSON.parse(readFileSync(new URL(chemin, import.meta.url), 'utf8'));
const S = lire('../planning/__fixtures__/planning-legacy.json').scenario;
const A = lire('../paie/__fixtures__/paie-legacy.json').sorties.ajouts;
const { sorties: o, fichiers } = lire('./__fixtures__/exports-legacy.json');
const AUJ = '2027-03-15';

const fusion = P.reelFusion2027(S.j6.R26R, S.j6.REEL26.days, S.j7);
const etat: P.EtatPlanning = {
  overrides: S.OVERRIDES,
  exchanges: S.EXCHANGES,
  leaveRequests: [...S.LEAVE_REQUESTS, ...A.demandes],
  souhaits: S.SOUHAITS,
  chirVacances: S.CHIR_VACANCES,
  marExtra: S.MAR_EXTRA,
  reel: fusion.reel,
  reelJours: fusion.jours,
  ficheCorrections: S.PAIE_FICHE,
};
const equipe: P.PersonnePaie[] = P.IADE_TEAM.map((p) =>
  A.reprises[p.name] !== undefined ? { ...p, anciennetePrecedente: A.reprises[p.name] } : p,
);
const maintenant = new Date(A.maintenant);
const donnees: P.DonneesPaie = { ...P.PAIE_VIDE, ecritures: A.ecritures, soldesDepart: A.soldesDepart };
const qui = (...noms: string[]) => equipe.filter((p) => noms.includes(p.name));

function identique(nom: string, octets: Uint8Array) {
  const attendu = fichiers[nom];
  const b = Buffer.from(octets);
  const sha = createHash('sha256').update(b).digest('hex');
  if (sha !== attendu.sha256) {
    const dossier = join(tmpdir(), 'planning-exports');
    mkdirSync(dossier, { recursive: true });
    writeFileSync(join(dossier, nom), b);
  }
  expect([nom, b.length, sha]).toEqual([nom, attendu.taille, attendu.sha256]);
}

let pl: P.Planning;
let paie: P.Paie;
beforeAll(() => {
  pl = P.creerPlanning(etat);
  paie = P.creerPaie(pl, donnees, { equipe, maintenant });
});

describe('formats : caractérisation de js/11', () => {
  it('CRC-32 et colonnes de tableur', () => {
    const enc = new TextEncoder();
    const textes = ['', 'a', 'Planning bloc — été', 'x'.repeat(1000)];
    expect(textes.map((t) => [t.length, P.crc32(enc.encode(t))])).toEqual(o.crc);
    expect(o.xlsxCol.map(([n]: [number]) => [n, P.xlsxCol(n)])).toEqual(o.xlsxCol);
  });
  it('archives ZIP', () => {
    identique(
      'zipStore',
      P.zipStocke('planning-sylvain.ics', 'BEGIN:VCALENDAR\r\nX: été\r\nEND:VCALENDAR\r\n'),
    );
    identique(
      'zipFiles',
      P.zipFichiers([
        { name: 'a.txt', data: 'premier' },
        { name: 'dossier/b.xml', data: '<b>é</b>' },
        { name: 'c.bin', data: new Uint8Array([0, 255, 7]) },
      ]),
    );
  });
  it('classeur .xlsx', () => {
    identique(
      'xlsx',
      P.construireXlsx([
        {
          name: 'Feuille <1>',
          cols: [20, 5.4, 12],
          merges: ['A1:C1'],
          freeze: { x: 1, y: 2 },
          rows: [
            {
              h: 26,
              cells: [{ v: 'Titre & "test"', s: { bold: true, size: 15, align: 'left' } }, null, null],
            },
            {
              cells: [
                { v: 'Nom', s: { fill: '#E4EEF7', bold: true, border: true } },
                { v: 'L\n1', s: { fill: '#D5DAD6', color: '#5C6E6C', wrap: true } },
                { v: '', s: { border: true } },
              ],
            },
            {
              h: 19,
              cells: [
                { v: 'Sylvain', s: { bold: true, align: 'left', border: true } },
                { v: 3.25, s: { num: true } },
                { v: '' },
                { v: undefined },
              ],
            },
          ],
        },
        { name: 'Vide', cols: [10], rows: [] },
      ]),
    );
  });
  it('PDF en flux et PDF dessiné', () => {
    const w = P.ecrivainPdf();
    w.page();
    w.text(50, 'Relevé (parenthèses) \\ — 15 €, œuvre “x” ✓', 10, true);
    w.down(12);
    w.rule(50, 545);
    w.rule(50, 260, 6);
    for (let i = 0; i < 80; i++) {
      w.need(13);
      w.text(60, 'ligne ' + i, 8.5);
      w.down(12);
    }
    identique('pdfWriter', w.bytes());
    const c = P.canevasPdf(842, 595);
    c.page();
    c.rect(10, 10, 100, 20, '#E4EEF7');
    c.line(0, 0, 842, 595, '#8FA39E', 0.35);
    (['', 'c', 'r'] as const).forEach((al, i) =>
      c.text(400, 50 + i * 20, 'Été 2027 — iljI.,: mwMW 0123', 9, i === 1, i ? '#B3202A' : undefined, al),
    );
    expect(o.largeurs.map(([t]: [string]) => [t, c.width(t, 9, false), c.width(t, 7.5, true)])).toEqual(
      o.largeurs,
    );
    identique('pdfCanvas', c.bytes());
  });
  it('sans page ouverte, le texte crée la page (l’ancien code échouait)', () => {
    const w = P.ecrivainPdf();
    w.text(50, 'x', 9);
    w.rule(0, 10);
    const c = P.canevasPdf(100, 100);
    c.rect(0, 0, 1, 1, '#000000');
    const txt = (u: Uint8Array) => Buffer.from(u).toString('latin1');
    expect(txt(w.bytes())).toContain('/Count 1');
    expect(txt(c.bytes())).toContain('/Count 1');
  });
});

describe('agenda : caractérisation de js/11', () => {
  it('évènements, ICS et CSV', () => {
    for (const a of o.agenda) {
      const ev = P.evenementsAgenda(pl, { name: a.name, roleType: a.roleType }, a.lundi, 8);
      expect([a.name, a.lundi, JSON.parse(JSON.stringify(ev))]).toEqual([a.name, a.lundi, a.ev]);
      expect(P.construireIcs(a.name, ev, maintenant)).toBe(a.ics);
      expect(P.construireCsv(ev)).toBe(a.csv);
    }
  });
  it('repli des lignes longues et nom de fichier', () => {
    expect(
      P.icsFold('x'.repeat(150))
        .split('\r\n')
        .map((l) => l.length),
    ).toEqual([73, 73, 6]);
    expect(P.icsEsc('a;b,c\\d\ne')).toBe('a\\;b\\,c\\\\d\\ne');
    expect(P.slugNom('Jean Yves')).toBe('jean-yves');
  });
});

describe('documents : caractérisation de js/05, js/06 et js/10', () => {
  it('relevés, fiche horaire, planning du mois en PDF et en tableur', () => {
    for (const [y, m] of o.mois as [number, number][]) {
      const ym = P.paieYm(y, m);
      identique('releve-' + ym, P.relevePdf(paie, qui('Sylvain', 'Nadia', 'Christine'), y, m, AUJ));
      // fiche 2028+ : cases déduites du planning du mois, reportées depuis la 6b (vides ici)
      if (y < 2028) identique('fiche-' + ym, P.fichePdf(pl, y, m, AUJ));
      else expect(Buffer.from(P.fichePdf(pl, y, m, AUJ)).toString('latin1')).toContain('/Count 1');
      identique('mois-' + ym, P.planningMoisPdf(pl, y, m, false, AUJ, { editeur: true }));
      identique('mois-detail-' + ym, P.planningMoisPdf(pl, y, m, true, AUJ, { editeur: true }));
      identique('mois-' + ym + '-xlsx', P.planningMoisXlsx(pl, y, m, false, AUJ, { editeur: true }));
      identique('mois-detail-' + ym + '-xlsx', P.planningMoisXlsx(pl, y, m, true, AUJ, { editeur: true }));
    }
  });
  it('planning global du mois', () => {
    identique('global-2027-01', P.planningGlobalPdf(pl, 2027, 0, 'C', AUJ));
    identique('global-2028-01', P.planningGlobalPdf(pl, 2028, 0, 'C', AUJ));
  });
  it('relevé d’un mois clôturé et régularisations', () => {
    const tard = P.creerPlanning({ ...etat, leaveRequests: [...etat.leaveRequests, A.demandeTardive] });
    const close: P.DonneesPaie = { ...donnees, clotures: { '2028-01': o.clotureJanvier2028 } };
    const pa = P.creerPaie(tard, close, { equipe, maintenant });
    identique('releve-cloture-2028-01', P.relevePdf(pa, qui('Sylvain', 'Cindy'), 2028, 0, AUJ));
    identique('releve-apres-2028-02', P.relevePdf(pa, qui('Cindy'), 2028, 1, AUJ));
  });
  it('noms de fichiers et titre de la fiche', () => {
    expect(P.nomFichierReleves(['Sébastien'], 2027, 0)).toBe('releve-se-bastien-2027-01.pdf');
    expect(P.nomFichierReleves(['Sylvain', 'Nadia'], 2027, 11)).toBe('releves-iade-2027-12.pdf');
    expect(P.ficheTitle(2027, 7)).toBe('AOÛT 2027');
  });
});
