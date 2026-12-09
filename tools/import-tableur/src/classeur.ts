/**
 * Accès minimal à un classeur, indépendant de la bibliothèque de lecture : les convertisseurs se testent
 * sur des feuilles en mémoire, et `lireClasseur` adapte un vrai fichier .xlsx (exceljs).
 */
import ExcelJS from 'exceljs';

/** Valeur d'une cellule telle qu'openpyxl la donne avec `data_only=True` (dates en UTC). */
export type Valeur = string | number | boolean | Date | null;

export interface Feuille {
  readonly nom: string;
  /** Numéro de la dernière ligne (1-indexé). */
  readonly nbLignes: number;
  readonly nbColonnes: number;
  /** Cellule (ligne, colonne), 1-indexées. */
  cell(r: number, c: number): Valeur;
}

export interface Classeur {
  /** Lève une erreur si l'onglet n'existe pas (comme `wb[nom]`). */
  feuille(nom: string): Feuille;
  feuilles(): Feuille[];
}

/** Classeur en mémoire : `{ onglet: [[A1, B1…], [A2…]] }`. */
export function classeurMemoire(onglets: Record<string, Valeur[][]>): Classeur {
  const f = (nom: string, lignes: Valeur[][]): Feuille => ({
    nom,
    nbLignes: lignes.length,
    nbColonnes: Math.max(0, ...lignes.map((l) => l.length)),
    cell: (r, c) => lignes[r - 1]?.[c - 1] ?? null,
  });
  return {
    feuille(nom) {
      const l = onglets[nom];
      if (!l) throw new Error(`Onglet absent : « ${nom} »`);
      return f(nom, l);
    },
    feuilles: () => Object.entries(onglets).map(([n, l]) => f(n, l)),
  };
}

function valeur(cell: ExcelJS.Cell): Valeur {
  if (cell.type === ExcelJS.ValueType.Merge) return null; // openpyxl : seule la cellule maîtresse porte la valeur
  return valeurBrute(cell.value);
}

/** Valeur exceljs (texte enrichi, formule, lien…) → valeur simple. */
function valeurBrute(v: unknown): Valeur {
  if (v === null || v === undefined) return null;
  if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean' || v instanceof Date) return v;
  if (typeof v === 'object') {
    const o = v as Record<string, unknown>;
    if (Array.isArray(o.richText)) return (o.richText as { text: string }[]).map((b) => b.text).join('');
    if ('result' in o || 'formula' in o || 'sharedFormula' in o) {
      return valeurBrute(o.result);
    }
    if ('error' in o) return String(o.error);
    if ('text' in o) return valeurBrute(o.text);
  }
  return String(v);
}

export async function lireClasseur(chemin: string): Promise<Classeur> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(chemin);
  const adapte = (ws: ExcelJS.Worksheet): Feuille => ({
    nom: ws.name,
    nbLignes: ws.rowCount,
    nbColonnes: ws.columnCount,
    cell: (r, c) => valeur(ws.getCell(r, c)),
  });
  return {
    feuille(nom) {
      const ws = wb.getWorksheet(nom);
      if (!ws) throw new Error(`Onglet absent : « ${nom} »`);
      return adapte(ws);
    },
    feuilles: () => wb.worksheets.map(adapte),
  };
}
