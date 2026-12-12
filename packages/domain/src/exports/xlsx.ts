/**
 * Classeur .xlsx minimal (js/11-exports.js, `xlsxCol`, `xlsxBuild`) : une feuille par entrée, texte en ligne,
 * couleurs, bordures fines, cellules fusionnées et volets figés ; mise en page A4 paysage ajustée à la largeur.
 */
import { zipFichiers } from './zip.js';

/** 0 → « A », 25 → « Z », 26 → « AA ». */
export function xlsxCol(n: number): string {
  let s = '';
  for (n++; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}

export interface StyleCellule {
  readonly fill?: string | undefined;
  readonly color?: string | undefined;
  readonly bold?: boolean;
  readonly size?: number;
  readonly align?: 'left' | 'center' | 'right';
  readonly border?: boolean;
  readonly wrap?: boolean;
  /** Format numérique à deux décimales. */
  readonly num?: boolean;
}

export interface CelluleXlsx {
  readonly v: string | number | undefined;
  readonly s?: StyleCellule;
}

export interface LigneXlsx {
  readonly h?: number;
  readonly cells: readonly (CelluleXlsx | null)[];
}

export interface FeuilleXlsx {
  readonly name: string;
  /** Largeur de chaque colonne. */
  readonly cols: readonly number[];
  readonly rows: readonly LigneXlsx[];
  /** Plages fusionnées, « A1:F1 ». */
  readonly merges?: readonly string[];
  /** Colonnes (x) et lignes (y) figées. */
  readonly freeze?: { readonly x: number; readonly y: number };
}

export function construireXlsx(sheets: readonly FeuilleXlsx[]): Uint8Array {
  const esc = (t: unknown) =>
    String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const fonts = ['<font><sz val="10"/><color rgb="FF152423"/><name val="Calibri"/><family val="2"/></font>'];
  const fills = [
    '<fill><patternFill patternType="none"/></fill>',
    '<fill><patternFill patternType="gray125"/></fill>',
  ];
  const bd = (c: string) =>
    `<border><left style="thin"><color rgb="${c}"/></left><right style="thin"><color rgb="${c}"/></right><top style="thin"><color rgb="${c}"/></top><bottom style="thin"><color rgb="${c}"/></bottom><diagonal/></border>`;
  const borders = ['<border><left/><right/><top/><bottom/><diagonal/></border>', bd('FFC9D3D0')];
  const xfs = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'];
  const reg = new Map<string, number>();
  const idx = (arr: string[], x: string) => {
    let i = arr.indexOf(x);
    if (i < 0) {
      arr.push(x);
      i = arr.length - 1;
    }
    return i;
  };
  const hex = (c: string) => 'FF' + c.replace('#', '').toUpperCase();
  const styleId = (s: StyleCellule | undefined) => {
    if (!s) return 0;
    const key = JSON.stringify(s);
    const deja = reg.get(key);
    if (deja !== undefined) return deja;
    const fo = idx(
      fonts,
      `<font>${s.bold ? '<b/>' : ''}<sz val="${s.size || 10}"/><color rgb="${hex(s.color || '#152423')}"/><name val="Calibri"/><family val="2"/></font>`,
    );
    const fi = s.fill
      ? idx(
          fills,
          `<fill><patternFill patternType="solid"><fgColor rgb="${hex(s.fill)}"/><bgColor indexed="64"/></patternFill></fill>`,
        )
      : 0;
    xfs.push(
      `<xf numFmtId="${s.num ? 2 : 0}" fontId="${fo}" fillId="${fi}" borderId="${s.border ? 1 : 0}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="${s.align || 'center'}" vertical="center"${s.wrap ? ' wrapText="1"' : ''}/></xf>`,
    );
    reg.set(key, xfs.length - 1);
    return xfs.length - 1;
  };
  const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const sheetXml = (sh: FeuilleXlsx) => {
    const rows = sh.rows
      .map(
        (r, ri) =>
          `<row r="${ri + 1}"${r.h ? ` ht="${r.h}" customHeight="1"` : ''}>` +
          r.cells
            .map((c, ci) => {
              if (!c || (c.v === '' && !c.s) || c.v === undefined) return '';
              const ref = xlsxCol(ci) + (ri + 1);
              const sid = styleId(c.s);
              if (typeof c.v === 'number') return `<c r="${ref}" s="${sid}"><v>${c.v}</v></c>`;
              return c.v === ''
                ? `<c r="${ref}" s="${sid}"/>`
                : `<c r="${ref}" s="${sid}" t="inlineStr"><is><t xml:space="preserve">${esc(c.v)}</t></is></c>`;
            })
            .join('') +
          '</row>',
      )
      .join('');
    const pane = sh.freeze
      ? `<pane xSplit="${sh.freeze.x}" ySplit="${sh.freeze.y}" topLeftCell="${xlsxCol(sh.freeze.x)}${sh.freeze.y + 1}" activePane="bottomRight" state="frozen"/>`
      : '';
    const cols = sh.cols
      .map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`)
      .join('');
    const merges =
      sh.merges && sh.merges.length
        ? `<mergeCells count="${sh.merges.length}">${sh.merges.map((m) => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>`
        : '';
    return (
      head +
      `<worksheet xmlns="${NS}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0" showGridLines="0">${pane}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols>${cols}</cols><sheetData>${rows}</sheetData>${merges}<pageMargins left="0.3" right="0.3" top="0.4" bottom="0.4" header="0.2" footer="0.2"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>`
    );
  };
  // les feuilles d'abord : elles enregistrent les styles utilisés
  const sheetFiles = sheets.map((sh, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, data: sheetXml(sh) }));
  const styles =
    head +
    `<styleSheet xmlns="${NS}"><fonts count="${fonts.length}">${fonts.join('')}</fonts><fills count="${fills.length}">${fills.join('')}</fills><borders count="${borders.length}">${borders.join('')}</borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${xfs.length}">${xfs.join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
  const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const PR = 'http://schemas.openxmlformats.org/package/2006/relationships';
  const CT = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
  return zipFichiers([
    {
      name: '[Content_Types].xml',
      data:
        head +
        `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${CT}.sheet.main+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${CT}.worksheet+xml"/>`).join('')}<Override PartName="/xl/styles.xml" ContentType="${CT}.styles+xml"/></Types>`,
    },
    {
      name: '_rels/.rels',
      data:
        head +
        `<Relationships xmlns="${PR}"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    },
    {
      name: 'xl/workbook.xml',
      data:
        head +
        `<workbook xmlns="${NS}" xmlns:r="${R}"><sheets>${sheets.map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`,
    },
    {
      name: 'xl/_rels/workbook.xml.rels',
      data:
        head +
        `<Relationships xmlns="${PR}">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${R}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="${R}/styles" Target="styles.xml"/></Relationships>`,
    },
    { name: 'xl/styles.xml', data: styles },
    ...sheetFiles,
  ]);
}
