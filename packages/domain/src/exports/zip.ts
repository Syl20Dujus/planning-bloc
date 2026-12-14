/**
 * Archives ZIP sans compression (méthode « stockée ») et CRC-32, portés de js/11-exports.js (`crc32`, `zipStore`,
 * `zipFiles`). Servent au classeur .xlsx et à l'agenda .ics emballé. Date des entrées fixe (1980-01-01, 0x21).
 */

let table: number[] | null = null;

export function crc32(bytes: Uint8Array): number {
  if (!table) {
    table = [];
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c >>> 0;
    }
  }
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) crc = table[(crc ^ bytes[i]!) & 255]! ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

export interface FichierZip {
  readonly name: string;
  readonly data: string | Uint8Array;
}

/** Archive de plusieurs fichiers ; le texte est écrit en UTF-8 (drapeau 0x0800). */
export function zipFichiers(files: readonly FichierZip[]): Uint8Array {
  const enc = new TextEncoder();
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let off = 0;
  files.forEach((fl) => {
    const nameB = enc.encode(fl.name);
    const data = typeof fl.data === 'string' ? enc.encode(fl.data) : fl.data;
    const crc = crc32(data);
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true);
    lh.setUint16(4, 20, true);
    lh.setUint16(6, 0x0800, true);
    lh.setUint16(12, 33, true);
    lh.setUint32(14, crc, true);
    lh.setUint32(18, data.length, true);
    lh.setUint32(22, data.length, true);
    lh.setUint16(26, nameB.length, true);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true);
    ch.setUint16(4, 20, true);
    ch.setUint16(6, 20, true);
    ch.setUint16(8, 0x0800, true);
    ch.setUint16(14, 33, true);
    ch.setUint32(16, crc, true);
    ch.setUint32(20, data.length, true);
    ch.setUint32(24, data.length, true);
    ch.setUint16(28, nameB.length, true);
    ch.setUint32(42, off, true);
    parts.push(new Uint8Array(lh.buffer), nameB, data);
    central.push(new Uint8Array(ch.buffer), nameB);
    off += 30 + nameB.length + data.length;
  });
  const cdSize = central.reduce((s, p) => s + p.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, cdSize, true);
  end.setUint32(16, off, true);
  const all = parts.concat(central, [new Uint8Array(end.buffer)]);
  const out = new Uint8Array(all.reduce((s, p) => s + p.length, 0));
  let o = 0;
  all.forEach((p) => {
    out.set(p, o);
    o += p.length;
  });
  return out;
}

/** Archive d'un seul fichier texte (`zipStore` : mêmes octets que `zipFichiers` pour une entrée). */
export function zipStocke(name: string, text: string): Uint8Array {
  return zipFichiers([{ name, data: text }]);
}
