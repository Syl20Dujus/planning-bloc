/** Enregistrement d'un fichier produit dans le navigateur (exports PDF, tableur, agenda, CSV, sauvegarde). */

export const TYPES_FICHIER = {
  pdf: 'application/pdf',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ics: 'text/calendar;charset=utf-8',
  csv: 'text/csv;charset=utf-8',
  json: 'application/json',
} as const;

export function telecharger(nom: string, contenu: string | Uint8Array, type: string): void {
  const url = URL.createObjectURL(new Blob([contenu as BlobPart], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nom;
  a.click();
  URL.revokeObjectURL(url);
}
