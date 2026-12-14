/**
 * Documents exportés : relevé mensuel d'heures (js/06, `buildRelevePdf`), fiche horaire du mois (js/05,
 * `buildFichePdf`), planning du mois en PDF et en tableur (js/10, `buildPlanningMoisPdf`, `buildPlanningMoisXlsx`)
 * et planning global du mois (js/10, `buildPlanningGlobalPdf`). Chaque fonction rend les octets du fichier ;
 * la date d'édition est passée explicitement.
 */
import {
  formatDateFr,
  monthBounds,
  parityFromDate,
  toIso,
  dayKeyFromDate,
  type IsoDate,
} from '../calendrier/dates.js';
import { ferieName } from '../calendrier/feries.js';
import { isSchoolHoliday, type Zone } from '../calendrier/vacances-scolaires.js';
import { PM_KINDS, moisLabel, paieYm, pmData, pmTotText, type OptionsPm } from '../ecrans/planning-mois.js';
import { vacationsDuJour } from '../mar/regles.js';
import { isPartTime } from '../paie/heures.js';
import { paieFmtVal, type Paie, type PersonnePaie } from '../paie/paie.js';
import { r2 } from '../planning/algorithmes.js';
import { isStaffMissing } from '../planning/cellules.js';
import { SECTEURS, type Planning } from '../planning/moteur.js';
import type { Cellule } from '../planning/types.js';
import {
  FICHE_KINDS,
  ficheDateLabel,
  ficheDur,
  ficheEcart,
  ficheH,
  ficheHM,
  ficheLabel,
} from '../planning/reel.js';
import { fmtHours } from '../referentiels/horaires.js';
import { MAR_VACATIONS } from '../referentiels/mar.js';
import { ROOMS } from '../referentiels/salles.js';
import { CHIRURGIENS, isClosedLabel, specialtyById, specialtyOfCell } from '../referentiels/specialites.js';
import { canevasPdf, ecrivainPdf } from './pdf.js';
import {
  construireXlsx,
  xlsxCol,
  type CelluleXlsx,
  type FeuilleXlsx,
  type LigneXlsx,
  type StyleCellule,
} from './xlsx.js';

const ENTETE = "Société d'anesthésie — Clinique Saint-Pierre, Perpignan";
const INK = '#152423';
const MUTED = '#5C6E6C';

/** « JANVIER 2027 » (`ficheTitle`, js/05). */
export function ficheTitle(y: number, m: number): string {
  return new Date(y, m, 1).toLocaleDateString('fr-FR', { month: 'long' }).toUpperCase() + ' ' + y;
}

/** Relevés mensuels d'heures (A4 portrait), une partie par IADE, à faire viser. */
export function relevePdf(
  paie: Paie,
  people: readonly PersonnePaie[],
  y: number,
  m: number,
  aujourdhui: IsoDate,
): Uint8Array {
  const pdf = ecrivainPdf();
  const ym = paieYm(y, m);
  const c = paie.paieClosed(y, m);
  const hh = (v: number) => (v ? fmtHours(Math.abs(v)) : '0h');
  const sg = (v: number) => (v > 0.005 ? '+' : v < -0.005 ? '-' : '') + hh(v);
  people.forEach((p) => {
    const v = paie.paieRow(p, y, m);
    pdf.page();
    pdf.text(50, ENTETE, 9, false);
    pdf.down(22);
    pdf.text(50, `Relevé mensuel d'heures — ${moisLabel(ym)}`, 16, true);
    pdf.down(18);
    pdf.text(50, `${p.name} — IADE — contrat ${fmtHours(p.contrat)} par semaine`, 11, true);
    pdf.down(14);
    pdf.text(
      50,
      c
        ? `Mois clôturé le ${formatDateFr(c.at.slice(0, 10))} par ${c.by}`
        : `Relevé provisoire, édité le ${formatDateFr(aujourdhui)}`,
      9,
      false,
    );
    pdf.down(8);
    pdf.rule(50, 545);
    pdf.down(16);
    const kv = (k: string, val: string, bold?: boolean) => {
      pdf.need(14);
      pdf.text(50, k, 10, false);
      pdf.text(300, val, 10, !!bold);
      pdf.down(13);
    };
    kv('Heures à faire (mensualisation)', `${hh(v.due)}  (${v.due.toFixed(2).replace('.', ',')} h)`);
    kv(
      'Heures travaillées',
      v.worked === null
        ? 'variable (mi-temps à jours variables)'
        : hh(v.worked) + (v.hPlus ? `, dont ${hh(v.hPlus)} en plus` : ''),
      true,
    );
    kv('Heures assimilées (congés, fériés)', hh(v.assimil));
    if (v.ecart !== null)
      kv(
        'Écart du mois',
        sg(v.ecart) + (v.cumul !== null ? `   (cumul depuis janvier : ${sg(v.cumul)})` : ''),
      );
    kv(
      isPartTime(p) ? 'Heures complémentaires à payer' : 'Heures supplémentaires à payer',
      v.aPayer > 0
        ? `${hh(v.aPayer)} (${v.reste}), soit ${hh(v.aPayerMaj)} majorées`
        : v.aPayer < 0
          ? `aucune — solde négatif : ${hh(-v.aPayer)} dues`
          : 'aucune',
      v.aPayer > 0,
    );
    kv('Arrêt de travail', v.arret ? v.arret + ' j calendaires' : 'aucun');
    pdf.down(6);
    pdf.need(30);
    pdf.text(50, 'Absences et congés du mois', 11, true);
    pdf.down(14);
    if (!(v.absences || []).length) {
      pdf.text(50, 'Aucune absence validée.', 9.5, false);
      pdf.down(12);
    }
    (v.absences || []).forEach((a) => {
      pdf.need(13);
      pdf.text(50, a.type, 9.5, false);
      pdf.text(300, `du ${formatDateFr(a.debut)} au ${formatDateFr(a.fin)} — ${a.jours} j`, 9.5, false);
      pdf.down(12);
    });
    const reg = (c ? c.reguls || [] : paie.paiePendingReguls()).filter((r) => r.name === p.name);
    if (reg.length) {
      pdf.down(6);
      pdf.need(30);
      pdf.text(50, 'Régularisations sur mois clôturés', 11, true);
      pdf.down(14);
      reg.forEach((r) => {
        pdf.need(13);
        pdf.text(
          50,
          `${moisLabel(r.ym)} — ${r.label} : ${paieFmtVal(r.from, r.u)} > ${paieFmtVal(r.to, r.u)} (${r.delta > 0 ? '+' : '-'}${paieFmtVal(r.delta, r.u)})`,
          9.5,
          false,
        );
        pdf.down(12);
      });
    }
    pdf.down(6);
    pdf.need(40);
    pdf.text(50, 'Détail jour par jour', 11, true);
    pdf.down(14);
    const headRow = () => {
      pdf.text(50, 'Date', 8.5, true);
      pdf.text(125, 'Horaire', 8.5, true);
      pdf.text(180, 'Heures', 8.5, true);
      pdf.text(235, 'Détail', 8.5, true);
      pdf.down(4);
      pdf.rule(50, 545);
      pdf.down(10);
    };
    headRow();
    const days = c ? (v.days ?? paie.releveDays(p, y, m)) : paie.releveDays(p, y, m);
    let tot = 0;
    days.forEach((r) => {
      if (pdf.y - 11 < 50) {
        pdf.page();
        pdf.text(50, `${p.name} — ${moisLabel(ym)} (suite)`, 9, true);
        pdf.down(16);
        headRow();
      }
      pdf.text(50, `${r.jour} ${r.iso.slice(8, 10)}/${r.iso.slice(5, 7)}`, 8.5, false);
      pdf.text(125, r.horaire || '—', 8.5, false);
      pdf.text(180, r.h ? fmtHours(r.h) : '—', 8.5, false);
      pdf.text(235, String(r.mention).slice(0, 78), 8.5, false);
      pdf.down(10.5);
      tot += r.h;
    });
    pdf.rule(50, 545, 6);
    pdf.down(6);
    pdf.text(50, 'Total', 8.5, true);
    pdf.text(180, tot ? fmtHours(r2(tot)) : '—', 8.5, true);
    pdf.text(235, 'heures du roulement et heures assimilées (hors heures en plus)', 8.5, false);
    pdf.down(22);
    pdf.need(95);
    pdf.text(50, 'Je reconnais avoir pris connaissance de ce relevé. Observations éventuelles :', 9.5, false);
    pdf.down(34);
    pdf.text(50, 'Visa du salarié (date et signature)', 9.5, true);
    pdf.text(330, 'Le cadre IADE (date et signature)', 9.5, true);
    pdf.down(44);
    pdf.rule(50, 260);
    pdf.rule(330, 545);
  });
  return pdf.bytes();
}

/** Nom du fichier des relevés : « releve-sylvain-2027-01.pdf » pour une personne, sinon « releves-iade-2027-01.pdf ». */
export function nomFichierReleves(noms: readonly string[], y: number, m: number): string {
  const ym = paieYm(y, m);
  const slug = (noms[0] ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[^a-z0-9]+/g, '-');
  return noms.length === 1 ? `releve-${slug}-${ym}.pdf` : `releves-iade-${ym}.pdf`;
}

const LEGENDE_FICHE = ['REPOS', 'CA', 'REC', 'RECF', 'AM', 'EF', 'SS', 'FERIE'] as const;

/** Fiche horaire du mois (A4 paysage), une colonne par IADE, comme le tableau de suivi. */
export function fichePdf(P: Planning, y: number, m: number, aujourdhui: IsoDate): Uint8Array {
  const D = P.ficheData(y, m);
  const pdf = canevasPdf(842, 595);
  const M = 16;
  const GRID = '#8FA39E';
  const GREY = '#D9DEDC';
  pdf.page();
  pdf.text(M, 22, ENTETE, 7.5, false, MUTED);
  pdf.text(842 - M, 22, `Édité le ${formatDateFr(aujourdhui)}`, 7.5, false, MUTED, 'r');
  pdf.text(M, 40, `Suivi horaire des IADE — ${ficheTitle(y, m)}`, 14, true, INK);
  pdf.text(842 - M, 40, `du ${formatDateFr(D.first)} au ${formatDateFr(D.last)}`, 8.5, false, MUTED, 'r');
  const n = D.cols.length;
  const dateW = 60;
  const pw = (842 - 2 * M - dateW) / n;
  const sw = [pw * 0.3, pw * 0.3, pw * 0.4];
  const y0 = 50;
  const hh = [9, 11, 8] as const;
  const nRows = D.weeks.length * 7 + 2;
  const rowH = Math.min(13.5, (595 - y0 - 27 - 34) / nRows);
  const xP = (i: number) => M + dateW + i * pw;
  const fs = Math.min(6, pw / 10.5);
  const somme = (k: number) => sw.slice(0, k).reduce((a, b) => a + b, 0);
  // en-tête
  pdf.rect(M, y0, 842 - 2 * M, hh[0] + hh[1] + hh[2], '#EEF2F1');
  const tt = ficheTitle(y, m).split(' ');
  pdf.text(M + dateW / 2, y0 + 12, tt[0], 7.5, true, '#C0392B', 'c');
  pdf.text(M + dateW / 2, y0 + 22, tt[1], 7.5, true, '#C0392B', 'c');
  D.cols.forEach((c, i) => {
    const cx = xP(i) + pw / 2;
    pdf.text(cx, y0 + 6.8, ficheH(c.contrat) + '/SEM', 5.5, true, MUTED, 'c');
    pdf.text(cx, y0 + hh[0] + 8, c.name.toUpperCase(), Math.min(7, pw / 7.2), true, INK, 'c');
    ['H.Arriv.', 'H.Dép.', 'Total'].forEach((t, k) =>
      pdf.text(xP(i) + somme(k) + sw[k]! / 2, y0 + hh[0] + hh[1] + 5.8, t, 4.4, false, MUTED, 'c'),
    );
  });
  let yy = y0 + hh[0] + hh[1] + hh[2];
  const yBody = yy;
  const heavy: number[] = [];
  const yEnd = yBody + nRows * rowH;
  D.cols.forEach((_, i) => {
    [sw[0]!, sw[0]! + sw[1]!].forEach((dx) =>
      pdf.line(xP(i) + dx, y0 + hh[0] + hh[1], xP(i) + dx, yEnd, GRID, 0.2),
    );
  });
  const mid = () => yy + rowH / 2 + fs * 0.36;
  const three = (i: number, a: string, b: string, c: string, col?: string, bold?: boolean) => {
    [a, b, c].forEach((t, k) => {
      if (t)
        pdf.text(
          xP(i) + somme(k) + sw[k]! / 2,
          mid(),
          t,
          String(t).length > 4 ? fs - 0.7 : fs,
          bold || k === 2,
          col || INK,
          'c',
        );
    });
  };
  const plusMoins = (e: number) => (e < -0.004 ? 'MOINS' : e > 0.004 ? 'PLUS' : '');
  D.weeks.forEach((days, wi) => {
    heavy.push(yy);
    days.forEach((iso, di) => {
      const fer = ferieName(iso);
      const we = di > 4;
      if (we) pdf.rect(M, yy, 842 - 2 * M, rowH, GREY);
      else if (fer) pdf.rect(M, yy, dateW, rowH, '#E23A3A');
      pdf.text(M + 3, mid(), ficheDateLabel(iso), fs + 0.3, we, fer && !we ? '#FFFFFF' : INK);
      D.cols.forEach((col, i) => {
        const w = col.wk[wi]!;
        const c = w.cells[di]!;
        if (di === 5 && !c.t) {
          if (w.due) three(i, ficheH(w.due), '', ficheH(w.tot), INK, true);
          return;
        }
        if (di === 6 && !c.t) {
          if (w.ecart !== null) three(i, '', plusMoins(w.ecart), ficheEcart(w.ecart), '#C0392B', true);
          return;
        }
        if (c.t === 'W') {
          if (we) pdf.rect(xP(i) + 0.4, yy + 0.4, pw - 0.8, rowH - 0.8, '#FFFFFF');
          three(i, ficheHM(c.a!), ficheHM(c.d!), ficheDur(c.h!) + (c.dbl ? ' ?' : ''));
        } else if (c.t && FICHE_KINDS[c.t]) {
          const k = FICHE_KINDS[c.t]!;
          pdf.rect(xP(i) + 0.4, yy + 0.4, pw - 0.8, rowH - 0.8, k.bg);
          const lab = ficheLabel(c, iso) + (c.est && c.h ? ' (' + ficheDur(c.h) + ')' : '');
          const lw = pdf.width(lab, fs, true);
          pdf.text(xP(i) + pw / 2, mid(), lab, lw > pw - 4 ? (fs * (pw - 4)) / lw : fs, true, k.fg, 'c');
        }
        if (c.edit) pdf.rect(xP(i) + pw - 3, yy + 0.6, 2.4, 2.4, '#152423');
      });
      yy += rowH;
    });
  });
  heavy.push(yy);
  pdf.rect(M, yy, 842 - 2 * M, rowH * 2, '#EEF2F1');
  pdf.text(M + 3, mid(), 'Total du mois', fs + 0.3, true, INK);
  D.cols.forEach((c, i) => {
    if (c.due) three(i, ficheH(c.due), '', ficheH(c.tot), INK, true);
  });
  yy += rowH;
  pdf.text(M + 3, mid(), 'Écart du mois', fs + 0.3, true, INK);
  D.cols.forEach((c, i) => {
    if (c.due) three(i, '', plusMoins(c.ecart), ficheEcart(c.ecart), '#C0392B', true);
  });
  yy += rowH;
  // quadrillage
  for (let k = 0, gy = yBody; k <= nRows; k++, gy += rowH) pdf.line(M, gy, 842 - M, gy, GRID, 0.25);
  heavy.forEach((gy) => pdf.line(M, gy, 842 - M, gy, '#3C4A48', 0.9));
  [y0, yy].forEach((gy) => pdf.line(M, gy, 842 - M, gy, '#3C4A48', 0.9));
  pdf.line(M + dateW, y0 + hh[0] + hh[1], 842 - M, y0 + hh[0] + hh[1], '#3C4A48', 0.6);
  pdf.line(M, y0, M, yy, '#3C4A48', 0.9);
  pdf.line(842 - M, y0, 842 - M, yy, '#3C4A48', 0.9);
  D.cols.forEach((_, i) => pdf.line(xP(i), y0, xP(i), yy, '#3C4A48', 0.8));
  // légende
  let lx = M;
  const ly = yy + 13;
  LEGENDE_FICHE.forEach((k) => {
    const kd = FICHE_KINDS[k]!;
    const lab = k === 'RECF' ? 'REC. férié' : k === 'CA' ? 'CA congé annuel' : kd.label;
    const w = pdf.width(lab, 6, true) + 10;
    pdf.rect(lx, ly - 7, w, 10, kd.bg);
    pdf.text(lx + w / 2, ly, lab, 6, true, kd.fg, 'c');
    lx += w + 5;
  });
  pdf.rect(lx + 2, ly - 5, 2.6, 2.6, '#152423');
  pdf.text(lx + 8, ly, 'corrigé à la main', 6, false, MUTED);
  pdf.text(
    M,
    ly + 12,
    "Samedi : contrat et total de la semaine ; dimanche : écart. Entre parenthèses : absence comptée à l'horaire habituel du jour. « ? » : aussi noté en repos ou absent au tableur. " +
      (D.real
        ? "Pré-rempli d'après le planning (départ = horaire prévu), hors corrections."
        : "D'après le planning et les demandes validées."),
    6,
    false,
    MUTED,
  );
  pdf.text(M, ly + 22, 'Visa du cadre IADE :', 6.5, true, INK);
  pdf.text(M + 260, ly + 22, 'Transmis à la comptabilité le :', 6.5, true, INK);
  return pdf.bytes();
}

/** Planning du mois en PDF (A4 paysage) : une page IADE, une page MAR. */
export function planningMoisPdf(
  P: Planning,
  y: number,
  m: number,
  detail: boolean,
  aujourdhui: IsoDate,
  options: OptionsPm = {},
): Uint8Array {
  const pdf = canevasPdf(842, 595);
  const M = 26;
  const GRID = '#C9D3D0';
  (['iade', 'mar'] as const).forEach((team) => {
    const data = pmData(P, y, m, team, options);
    pdf.page();
    pdf.text(M, 30, ENTETE, 8, false, MUTED);
    pdf.text(842 - M, 30, `Édité le ${formatDateFr(aujourdhui)}`, 8, false, MUTED, 'r');
    pdf.text(M, 52, `Planning ${data.teamLabel} — ${data.title}`, 17, true, INK);
    const nameW = 92;
    const totW = 34;
    const weW = 10;
    const nWe = data.days.filter((d) => d.we).length;
    const dayW = (842 - 2 * M - nameW - totW * data.totHead.length - nWe * weW) / (data.days.length - nWe);
    const headH = 24;
    const rowH = Math.min(detail ? 22 : 18, (595 - 68 - headH - 78) / (data.rows.length + data.foot.length));
    const xs: number[] = [];
    let x = M + nameW;
    data.days.forEach((d) => {
      xs.push(x);
      x += d.we ? weW : dayW;
    });
    const xTot = x;
    const xEnd = xTot + totW * data.totHead.length;
    const y0 = 68;
    // en-tête
    pdf.rect(M, y0, xEnd - M, headH, '#E4EEF7');
    pdf.text(M + 6, y0 + 15, data.teamLabel, 9, true, INK);
    data.days.forEach((d, i) => {
      const w = d.we ? weW : dayW;
      const cx = xs[i]! + w / 2;
      if (d.we) pdf.rect(xs[i]!, y0, w, headH, '#D5DAD6');
      else if (d.ferie) pdf.rect(xs[i]!, y0, w, headH, '#F7D4D4');
      pdf.text(cx, y0 + 9, d.dow, d.we ? 5 : 6, false, MUTED, 'c');
      pdf.text(cx, y0 + 19, String(d.n), d.we ? 5.5 : 8.5, true, d.ferie ? '#B3202A' : INK, 'c');
    });
    data.totHead.forEach((t, i) => pdf.text(xTot + totW * i + totW / 2, y0 + 15, t, 7.5, true, INK, 'c'));
    // lignes
    let yy = y0 + headH;
    data.rows.forEach((r) => {
      pdf.text(M + 6, yy + rowH / 2 + 3, r.name, 9, true, INK);
      if (r.sub) pdf.text(M + nameW - 5, yy + rowH / 2 + 2.5, r.sub, 6, false, MUTED, 'r');
      r.cells.forEach((c, i) => {
        const d = data.days[i]!;
        const w = d.we ? weW : dayW;
        const cx = xs[i]! + w / 2;
        const kd = PM_KINDS[c.k];
        if (kd.bg) pdf.rect(xs[i]! + 0.5, yy + 0.5, w - 1, rowH - 1, kd.bg);
        if (!c.t) return;
        const two = detail && c.rooms && c.rooms.length;
        const size = c.t.length > 4 ? 5.6 : c.t.length > 3 ? 6.4 : 7.4;
        pdf.text(cx, yy + (two ? rowH / 2 - 0.5 : rowH / 2 + 2.6), c.t, size, true, kd.fg || INK, 'c');
        if (two) {
          let rt = c.rooms!.join(' ');
          while (rt.length > 3 && pdf.width(rt, 5, false) > w - 2) rt = rt.slice(0, -1);
          pdf.text(cx, yy + rowH / 2 + 6.5, rt, 5, false, kd.fg || INK, 'c');
        }
      });
      r.tot.forEach((v, i) =>
        pdf.text(
          xTot + totW * i + totW / 2,
          yy + rowH / 2 + 2.8,
          String(pmTotText(data, v, i)),
          7.5,
          true,
          INK,
          'c',
        ),
      );
      yy += rowH;
    });
    data.foot.forEach((fo) => {
      pdf.rect(M, yy, xEnd - M, rowH, '#F3F6F5');
      pdf.text(M + 6, yy + rowH / 2 + 3, fo.label, 7.5, true, MUTED);
      fo.vals.forEach((c, i) => {
        const d = data.days[i]!;
        const w = d.we ? weW : dayW;
        const cx = xs[i]! + w / 2;
        if (d.we) pdf.rect(xs[i]!, yy, w, rowH, '#E6E9E6');
        if (c === '') return;
        if (fo.alert && c > 0) pdf.rect(xs[i]! + 0.5, yy + 0.5, w - 1, rowH - 1, '#F7D4D4');
        pdf.text(
          cx,
          yy + rowH / 2 + 2.6,
          fo.alert && c === 0 ? '·' : String(c),
          7.5,
          true,
          fo.alert && c > 0 ? '#B3202A' : MUTED,
          'c',
        );
      });
      yy += rowH;
    });
    // quadrillage
    const yEnd = yy;
    for (let k = 0, gy = y0; k <= data.rows.length + data.foot.length + 1; k++) {
      pdf.line(M, gy, xEnd, gy, GRID, k < 2 || gy >= yEnd - 0.01 ? 0.8 : 0.35);
      gy += k === 0 ? headH : rowH;
    }
    pdf.line(M, y0, M, yEnd, GRID, 0.8);
    pdf.line(xEnd, y0, xEnd, yEnd, GRID, 0.8);
    data.days.forEach((d, i) =>
      pdf.line(
        xs[i]!,
        y0,
        xs[i]!,
        yEnd,
        d.monday || i === 0 ? '#8FA39E' : GRID,
        d.monday || i === 0 ? 0.9 : 0.3,
      ),
    );
    data.totHead.forEach((_, i) =>
      pdf.line(xTot + totW * i, y0, xTot + totW * i, yEnd, i ? GRID : '#8FA39E', i ? 0.3 : 0.9),
    );
    // légende
    let lx = M;
    let ly = yEnd + 18;
    data.kinds.forEach((k) => {
      const kd = PM_KINDS[k];
      const lw = 30 + pdf.width(kd.label, 7, false) + 14;
      if (lx + lw > 842 - M) {
        lx = M;
        ly += 14;
      }
      pdf.rect(lx, ly - 8, 24, 11, kd.bg!);
      pdf.text(lx + 12, ly, kd.ex, kd.ex.length > 4 ? 5.4 : 6.5, true, kd.fg, 'c');
      pdf.text(lx + 29, ly, kd.label, 7, false, MUTED);
      lx += lw;
    });
    if (team === 'mar')
      pdf.text(
        M,
        ly + 16,
        'Sans roulement MAR : seules les vacations, les jours off et les affectations nominatives apparaissent.',
        7,
        false,
        MUTED,
      );
    else if (detail)
      pdf.text(
        M,
        ly + 16,
        "Sous l'horaire : salles tenues (S = salle, Co = coro, En = endoscopie).",
        7,
        false,
        MUTED,
      );
  });
  return pdf.bytes();
}

/** Planning du mois en tableur : une feuille IADE, une feuille MAR, couleurs et volets figés. */
export function planningMoisXlsx(
  P: Planning,
  y: number,
  m: number,
  detail: boolean,
  aujourdhui: IsoDate,
  options: OptionsPm = {},
): Uint8Array {
  const sheets: FeuilleXlsx[] = (['iade', 'mar'] as const).map((team) => {
    const data = pmData(P, y, m, team, options);
    const nCol = 1 + data.days.length + data.totHead.length;
    const last = xlsxCol(nCol - 1);
    const blank = (): (CelluleXlsx | null)[] => Array.from({ length: nCol }, () => null);
    const rows: LigneXlsx[] = [];
    const merges: string[] = [];
    const HEAD: StyleCellule = { fill: '#E4EEF7', bold: true, border: true, wrap: true, size: 9 };
    let r = blank();
    r[0] = { v: `Planning ${data.teamLabel} — ${data.title}`, s: { bold: true, size: 15, align: 'left' } };
    rows.push({ h: 26, cells: r });
    merges.push(`A1:${last}1`);
    r = blank();
    r[0] = {
      v: `${ENTETE} · édité le ${formatDateFr(aujourdhui)}`,
      s: { color: '#5C6E6C', size: 9, align: 'left' },
    };
    rows.push({ h: 16, cells: r });
    merges.push(`A2:${last}2`);
    rows.push({ h: 6, cells: blank() });
    r = blank();
    r[0] = { v: data.teamLabel, s: { ...HEAD, align: 'left', size: 10 } };
    data.days.forEach((d, i) => {
      r[1 + i] = {
        v: `${d.dow}\n${d.n}`,
        s: {
          ...HEAD,
          ...(d.we
            ? { fill: '#D5DAD6', color: '#5C6E6C' }
            : d.ferie
              ? { fill: '#F7D4D4', color: '#B3202A' }
              : {}),
        },
      };
    });
    data.totHead.forEach((t, i) => {
      r[1 + data.days.length + i] = { v: data.team === 'iade' && i === 1 ? 'Heures (déc.)' : t, s: HEAD };
    });
    rows.push({ h: 28, cells: r });
    data.rows.forEach((row) => {
      r = blank();
      r[0] = {
        v: row.name + (row.sub ? ` (${row.sub})` : ''),
        s: { bold: true, align: 'left', border: true },
      };
      row.cells.forEach((c, i) => {
        const kd = PM_KINDS[c.k];
        r[1 + i] = {
          v: c.t + (detail && c.rooms && c.rooms.length ? '\n' + c.rooms.join(' ') : ''),
          s: {
            fill: kd.bg || undefined,
            color: kd.fg || undefined,
            bold: true,
            size: c.t.length > 4 ? 7 : 8,
            border: true,
            wrap: true,
          },
        };
      });
      row.tot.forEach((v, i) => {
        r[1 + data.days.length + i] = {
          v,
          s: { bold: true, border: true, num: data.team === 'iade' && i === 1 },
        };
      });
      rows.push({ h: detail ? 26 : 19, cells: r });
    });
    data.foot.forEach((fo) => {
      r = blank();
      r[0] = {
        v: fo.label,
        s: { bold: true, align: 'left', border: true, fill: '#F3F6F5', color: '#5C6E6C', size: 9 },
      };
      fo.vals.forEach((v, i) => {
        const d = data.days[i]!;
        const hot = fo.alert && typeof v === 'number' && v > 0;
        r[1 + i] = {
          v,
          s: {
            bold: true,
            border: true,
            size: 9,
            fill: hot ? '#F7D4D4' : d.we ? '#E6E9E6' : '#F3F6F5',
            color: hot ? '#B3202A' : '#5C6E6C',
          },
        };
      });
      rows.push({ h: 18, cells: r });
    });
    rows.push({ h: 8, cells: blank() });
    data.kinds.forEach((k) => {
      const kd = PM_KINDS[k];
      r = blank();
      r[0] = { v: kd.ex, s: { fill: kd.bg, color: kd.fg, bold: true, size: 9, border: true } };
      r[1] = { v: kd.label, s: { align: 'left', size: 9, color: '#5C6E6C' } };
      rows.push({ h: 15, cells: r });
      merges.push(`B${rows.length}:${last}${rows.length}`);
    });
    if (team === 'mar') {
      r = blank();
      r[0] = {
        v: 'Sans roulement MAR : seules les vacations, les jours off et les affectations nominatives apparaissent.',
        s: { align: 'left', size: 9, color: '#5C6E6C' },
      };
      rows.push({ h: 15, cells: r });
      merges.push(`A${rows.length}:${last}${rows.length}`);
    }
    return {
      name: data.teamLabel,
      cols: [20].concat(
        data.days.map((d) => (d.we ? 2.6 : detail ? 6.6 : 5.4)),
        data.totHead.map((_, i) => (data.team === 'iade' && i === 1 ? 12 : 7)),
      ),
      rows,
      merges,
      freeze: { x: 1, y: 4 },
    };
  });
  return construireXlsx(sheets);
}

type CasePg = Cellule;

/** Texte du personnel d'une case dans le planning global (`pgTxt`). */
function pgTxt(P: Planning, cell: CasePg): { t: string; c: string; b: boolean } {
  if (isStaffMissing(cell)) {
    const t = P.staffTypeOfCell(cell);
    return {
      t: t === 'iade' ? 'IADE MANQUANT' : t === 'mar' ? 'MAR MANQUANT' : 'PERSONNEL MANQUANT',
      c: '#B3202A',
      b: true,
    };
  }
  let t = cell.staff && cell.staff !== '—' ? cell.staff : '';
  if (t && cell.hor) t += ' (' + cell.hor + ')';
  if (cell.exchangedFrom) t = '<> ' + t + ' (échange, au lieu de ' + cell.exchangedFrom + ')';
  if (cell.also && cell.also.length)
    t += cell.also.map((a) => ' + ' + a.name + (a.hor ? ' (' + a.hor + ')' : '')).join('');
  return { t: t || '—', c: t ? INK : MUTED, b: !!t };
}

const jourLong = (dt: Date) => {
  const lib = dt.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  return lib.charAt(0).toUpperCase() + lib.slice(1);
};

/** Planning global du mois (éditeurs) : une page par jour ouvré (salles et vacations MAR), puis week-ends et fériés. */
export function planningGlobalPdf(
  P: Planning,
  y: number,
  m: number,
  zone: Zone,
  aujourdhui: IsoDate,
): Uint8Array {
  const W = 842;
  const pdf = canevasPdf(W, 595);
  const M = 26;
  const GRID = '#C9D3D0';
  const chirurgiens = P.etat.chirurgiens ?? CHIRURGIENS;
  const titre = new Date(y, m, 1).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
  const fit = (t0: unknown, w: number, size: number, bold?: boolean) => {
    let t = String(t0);
    if (pdf.width(t, size, bold) <= w) return t;
    while (t.length > 1 && pdf.width(t + '…', size, bold) > w) t = t.slice(0, -1);
    return t + '…';
  };
  const head = (sousTitre: string) => {
    pdf.page();
    pdf.text(M, 28, ENTETE, 8, false, MUTED);
    pdf.text(
      W - M,
      28,
      `Planning global — ${titre} · édité le ${formatDateFr(aujourdhui)}`,
      8,
      false,
      MUTED,
      'r',
    );
    pdf.text(M, 50, sousTitre, 15, true, INK);
  };
  const { e } = monthBounds(y, m);
  const jours: { dt: Date; iso: IsoDate; key: NonNullable<ReturnType<typeof dayKeyFromDate>> }[] = [];
  const autres: { dt: Date; iso: IsoDate }[] = [];
  for (let d = 1; d <= e.getDate(); d++) {
    const dt = new Date(y, m, d);
    const iso = toIso(dt);
    const key = dayKeyFromDate(dt);
    if (key && !ferieName(iso)) jours.push({ dt, iso, key });
    else autres.push({ dt, iso });
  }
  const cols = [
    { l: 'Salle', w: 92 },
    { l: 'Spécialité', w: 70 },
    { l: 'Matin — chirurgien', w: 130 },
    { l: 'Matin — personnel', w: 158 },
    { l: 'Après-midi — chirurgien', w: 130 },
    { l: 'Après-midi — personnel', w: 210 },
  ];
  const xs: number[] = [];
  let x0 = M;
  cols.forEach((c) => {
    xs.push(x0);
    x0 += c.w;
  });
  const xEnd = x0;
  jours.forEach(({ dt, iso, key }) => {
    const vac = isSchoolHoliday(iso, zone);
    head(jourLong(dt) + ` · semaine ${parityFromDate(dt)}`);
    if (vac) pdf.text(W - M, 50, `Vacances scolaires — ${vac} (zone ${zone})`, 8.5, true, '#A85A1D', 'r');
    let yy = 62;
    const rh = 15.2;
    const hh = 16;
    pdf.rect(M, yy, xEnd - M, hh, '#E4EEF7');
    cols.forEach((c, i) => pdf.text(xs[i]! + 4, yy + 11, c.l, 7.5, true, INK));
    yy += hh;
    SECTEURS.forEach((sector) => {
      const mat = P.getRoomDataForDate(iso, key, 'matin', sector);
      const apr = P.getRoomDataForDate(iso, key, 'apresmidi', sector);
      ROOMS.filter((r) => r.sector === sector).forEach((r) => {
        const mc: CasePg = mat[r.id] || { chir: '', staff: '' };
        const ac: CasePg = apr[r.id] || { chir: '', staff: '' };
        const sid = specialtyOfCell(r.id, mc.chir || ac.chir, chirurgiens);
        const sp = sid ? specialtyById(sid) : null;
        if (sp) {
          pdf.rect(M, yy, xEnd - M, rh, sp.bg);
          pdf.rect(M, yy, 3, rh, sp.color);
        }
        const ty = yy + rh / 2 + 2.8;
        pdf.text(xs[0]! + 6, ty, fit(r.label, cols[0]!.w - 8, 8, true), 8, true, INK);
        if (sp) pdf.text(xs[1]! + 4, ty, fit(sp.label, cols[1]!.w - 6, 7, true), 7, true, sp.color);
        (
          [
            [mc, 2],
            [ac, 4],
          ] as const
        ).forEach(([c, i]) => {
          const ferme = !c.chir || isClosedLabel(c.chir);
          pdf.text(
            xs[i]! + 4,
            ty,
            fit(ferme ? (c.chir ? 'Fermé' : '—') : c.chir, cols[i]!.w - 7, 7.5, false),
            7.5,
            false,
            ferme ? MUTED : INK,
          );
          const s = ferme && !(c.staff && c.staff !== '—') ? { t: '', c: MUTED, b: false } : pgTxt(P, c);
          if (s.t) pdf.text(xs[i + 1]! + 4, ty, fit(s.t, cols[i + 1]!.w - 7, 7.5, s.b), 7.5, s.b, s.c);
        });
        yy += rh;
      });
    });
    const yTab = yy;
    for (let gy = 62 + hh; gy <= yTab + 0.01; gy += rh) pdf.line(M, gy, xEnd, gy, GRID, 0.35);
    pdf.line(M, 62, xEnd, 62, GRID, 0.8);
    pdf.line(M, yTab, xEnd, yTab, GRID, 0.8);
    xs.concat([xEnd]).forEach((x, i) =>
      pdf.line(x, 62, x, yTab, i === 2 || i === 4 ? '#8FA39E' : GRID, i === 2 || i === 4 ? 0.9 : 0.35),
    );
    // vacations MAR du jour
    const ex = vacationsDuJour(P.etat.marExtra, iso);
    yy = yTab + 14;
    pdf.text(M, yy, 'Vacations MAR — astreintes et consultations', 9, true, INK);
    yy += 6;
    const items: [string, string, boolean][] = MAR_VACATIONS.map((v): [string, string, boolean] => [
      v.label,
      ex[v.key] || 'Non attribué',
      !ex[v.key],
    ]).concat([['OFF', (ex.off || []).join(', ') || '—', !(ex.off || []).length]]);
    const cw = (xEnd - M) / 4;
    const ch = 14;
    items.forEach((it, i) => {
      const cx = M + (i % 4) * cw;
      const cy = yy + Math.floor(i / 4) * ch;
      pdf.rect(cx + 0.5, cy + 0.5, cw - 1, ch - 1, '#F3F6F5');
      pdf.text(cx + 5, cy + 9.6, it[0], 7, true, MUTED);
      pdf.text(cx + 66, cy + 9.6, fit(it[1], cw - 70, 7.5, !it[2]), 7.5, !it[2], it[2] ? MUTED : INK);
    });
  });
  // week-ends et fériés : astreintes
  if (autres.length) {
    head('Week-ends et jours fériés — médecins de garde');
    let yy = 66;
    const rh = 16;
    const c = [M, M + 210, M + 400, M + 590];
    pdf.rect(M, yy, W - 2 * M, rh, '#E4EEF7');
    ['Jour', 'Astreinte op', 'Astreinte 2', 'OFF'].forEach((l, i) =>
      pdf.text(c[i]! + 5, yy + 11, l, 7.5, true, INK),
    );
    yy += rh;
    autres.forEach(({ dt, iso }) => {
      const ex = vacationsDuJour(P.etat.marExtra, iso);
      const fn = ferieName(iso);
      if (fn) pdf.rect(M, yy, W - 2 * M, rh, '#F7D4D4');
      pdf.text(
        c[0]! + 5,
        yy + 11,
        fit(jourLong(dt) + (fn ? ' — ' + fn : ''), 200, 8, !!fn),
        8,
        !!fn,
        fn ? '#B3202A' : INK,
      );
      pdf.text(
        c[1]! + 5,
        yy + 11,
        ex.astreinteOp || 'Non attribué',
        8,
        !!ex.astreinteOp,
        ex.astreinteOp ? INK : MUTED,
      );
      pdf.text(
        c[2]! + 5,
        yy + 11,
        ex.astreinte2 || 'Non attribué',
        8,
        !!ex.astreinte2,
        ex.astreinte2 ? INK : MUTED,
      );
      pdf.text(
        c[3]! + 5,
        yy + 11,
        fit((ex.off || []).join(', ') || '—', W - M - c[3]! - 8, 7.5, false),
        7.5,
        false,
        MUTED,
      );
      pdf.line(M, yy + rh, W - M, yy + rh, GRID, 0.35);
      yy += rh;
    });
    pdf.text(
      M,
      yy + 18,
      'Jours fériés : pas de programme au bloc, seuls les médecins de garde travaillent.',
      7,
      false,
      MUTED,
    );
  }
  return pdf.bytes();
}
