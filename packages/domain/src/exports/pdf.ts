/**
 * Générateurs PDF minimaux de l'ancienne appli (js/11-exports.js, `pdfWriter` et `pdfCanvas`) : texte en Helvetica
 * (encodage WinAnsi), filets et rectangles pleins. Les octets produits sont identiques à ceux de l'ancien code.
 */

/** Caractères hors Latin-1 que WinAnsi sait écrire ; les autres deviennent « ? ». */
const WIN: Readonly<Record<string, number>> = {
  '€': 128,
  '…': 133,
  Œ: 140,
  '‘': 145,
  '’': 146,
  '“': 147,
  '”': 148,
  '•': 149,
  '–': 150,
  '—': 151,
  œ: 156,
};

/** Texte d'une chaîne PDF entre parenthèses : WinAnsi, parenthèses et barres obliques inverses échappées. */
export function encodePdf(t: unknown): string {
  let o = '';
  for (const ch of String(t)) {
    let c = ch.codePointAt(0)!;
    if (c > 255) c = WIN[ch] ?? 63;
    o += c === 40 || c === 41 || c === 92 ? '\\' + String.fromCharCode(c) : String.fromCharCode(c);
  }
  return o;
}

/** Assemble les pages (listes d'opérateurs) en un fichier PDF 1.4. */
function assembler(pages: readonly (readonly string[])[], W: number, H: number): Uint8Array {
  const objs: string[] = [];
  const font = (n: string) => `<< /Type /Font /Subtype /Type1 /BaseFont /${n} /Encoding /WinAnsiEncoding >>`;
  objs[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objs[3] = font('Helvetica');
  objs[4] = font('Helvetica-Bold');
  const kids: string[] = [];
  pages.forEach((ops, i) => {
    const pn = 5 + i * 2;
    const cn = pn + 1;
    const stream = ops.join('\n');
    kids.push(pn + ' 0 R');
    objs[pn] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${cn} 0 R >>`;
    objs[cn] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;
  });
  objs[2] = `<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${pages.length} >>`;
  let out = '%PDF-1.4\n';
  const offs: number[] = [];
  for (let i = 1; i < objs.length; i++) {
    offs[i] = out.length;
    out += `${i} 0 obj\n${objs[i]}\nendobj\n`;
  }
  const xref = out.length;
  out += `xref\n0 ${objs.length}\n0000000000 65535 f \n`;
  for (let i = 1; i < objs.length; i++) out += String(offs[i]).padStart(10, '0') + ' 00000 n \n';
  out += `trailer\n<< /Size ${objs.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  const u = new Uint8Array(out.length);
  for (let i = 0; i < out.length; i++) u[i] = out.charCodeAt(i) & 255;
  return u;
}

/** Page courante (une page est créée au besoin, là où l'ancien code aurait échoué sans page). */
function courante(pages: string[][]): string[] {
  if (!pages.length) pages.push([]);
  return pages[pages.length - 1]!;
}

/**
 * Écriture en flux (A4 portrait) : un curseur vertical `y` descend ligne à ligne, une page s'ajoute quand la place
 * manque (`need`). Sert au relevé individuel d'heures.
 */
export function ecrivainPdf() {
  const W = 595;
  const H = 842;
  const pages: string[][] = [];
  const api = {
    y: 0,
    page() {
      pages.push([]);
      api.y = H - 52;
    },
    need(h: number) {
      if (!pages.length || api.y - h < 50) api.page();
    },
    text(x: number, t: unknown, size: number, bold?: boolean) {
      courante(pages).push(
        `BT /${bold ? 'F2' : 'F1'} ${size} Tf ${x} ${api.y.toFixed(1)} Td (${encodePdf(t)}) Tj ET`,
      );
    },
    rule(x1: number, x2: number, dy?: number) {
      const yy = (api.y + (dy || 0)).toFixed(1);
      courante(pages).push(`0.6 G 0.5 w ${x1} ${yy} m ${x2} ${yy} l S`);
    },
    down(h: number) {
      api.y -= h;
    },
    bytes: () => assembler(pages, W, H),
  };
  return api;
}

export type EcrivainPdf = ReturnType<typeof ecrivainPdf>;

export type Alignement = 'c' | 'r' | '' | undefined;

/**
 * Dessin à coordonnées libres (origine en haut à gauche, comme l'écran) : rectangles, traits et texte aligné.
 * `width` estime la largeur d'un texte en Helvetica. Sert aux grilles du planning et à la fiche horaire.
 */
export function canevasPdf(W: number, H: number) {
  const pages: string[][] = [];
  const rgb = (hex: string) =>
    [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(3)).join(' ');
  const f = (v: number) => (+v).toFixed(2);
  const api = {
    W,
    H,
    width(t: unknown, size: number, bold?: boolean) {
      let w = 0;
      for (const ch of String(t)) {
        w += /[0-9]/.test(ch)
          ? 0.556
          : /[A-ZÀ-Ý]/.test(ch)
            ? bold
              ? 0.72
              : 0.68
            : /[iljI.,:;'|!·]/.test(ch)
              ? 0.28
              : ch === ' '
                ? 0.28
                : /[mwMW—]/.test(ch)
                  ? 0.86
                  : bold
                    ? 0.59
                    : 0.53;
      }
      return w * size;
    },
    page() {
      pages.push([]);
    },
    rect(x: number, y: number, w: number, h: number, fill: string) {
      courante(pages).push(`${rgb(fill)} rg ${f(x)} ${f(H - y - h)} ${f(w)} ${f(h)} re f`);
    },
    line(x1: number, y1: number, x2: number, y2: number, color: string, lw: number) {
      courante(pages).push(`${rgb(color)} RG ${lw} w ${f(x1)} ${f(H - y1)} m ${f(x2)} ${f(H - y2)} l S`);
    },
    text(x: number, y: number, t: unknown, size: number, bold?: boolean, color?: string, align?: Alignement) {
      const w = align ? api.width(t, size, bold) : 0;
      const xx = align === 'c' ? x - w / 2 : align === 'r' ? x - w : x;
      courante(pages).push(
        `BT /${bold ? 'F2' : 'F1'} ${size} Tf ${rgb(color || '#152423')} rg ${f(xx)} ${f(H - y)} Td (${encodePdf(t)}) Tj ET`,
      );
    },
    bytes: () => assembler(pages, W, H),
  };
  return api;
}

export type CanevasPdf = ReturnType<typeof canevasPdf>;
