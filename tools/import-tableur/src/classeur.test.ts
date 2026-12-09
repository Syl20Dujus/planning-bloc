import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import ExcelJS from 'exceljs';
import { afterAll, describe, expect, it } from 'vitest';
import { classeurMemoire, lireClasseur } from './classeur.js';

const dossier = mkdtempSync(join(tmpdir(), 'import-tableur-'));
afterAll(() => rmSync(dossier, { recursive: true, force: true }));

describe('lireClasseur', () => {
  it('lit les valeurs comme openpyxl (data_only)', async () => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Janvier 2027');
    ws.getCell('A1').value = 'texte';
    ws.getCell('B1').value = 3;
    ws.getCell('C1').value = { richText: [{ text: 'NADIA ' }, { text: '18H', font: { strike: true } }] };
    ws.getCell('D1').value = { formula: 'B1*2', result: 6 };
    ws.getCell('E1').value = { formula: '1/0', result: { error: '#DIV/0!' } };
    ws.getCell('F1').value = { text: 'lien', hyperlink: 'https://example.org' };
    ws.getCell('G1').value = new Date(Date.UTC(2027, 0, 4));
    ws.getCell('H1').value = 'fusion';
    ws.mergeCells('H1:I1');
    ws.getCell('A2').value = true;
    const chemin = join(dossier, 'test.xlsx');
    await wb.xlsx.writeFile(chemin);

    const lu = await lireClasseur(chemin);
    const f = lu.feuille('Janvier 2027');
    expect([1, 2, 3, 4, 5, 6, 8, 9, 10].map((c) => f.cell(1, c))).toEqual([
      'texte',
      3,
      'NADIA 18H',
      6,
      '#DIV/0!',
      'lien',
      'fusion',
      null,
      null,
    ]);
    expect(f.cell(1, 7)).toEqual(new Date(Date.UTC(2027, 0, 4)));
    expect(f.cell(2, 1)).toBe(true);
    expect([f.nbLignes, f.nbColonnes]).toEqual([2, 9]);
    expect(lu.feuilles().map((x) => x.nom)).toEqual(['Janvier 2027']);
    expect(() => lu.feuille('Congés')).toThrow('Onglet absent');
  });
});

describe('classeurMemoire', () => {
  it('signale un onglet absent', () => {
    expect(() => classeurMemoire({}).feuille('X')).toThrow('Onglet absent');
  });
});
