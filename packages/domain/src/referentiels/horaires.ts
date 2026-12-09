/** Horaires IADE (codes « 14H », « 18H »…) et formatage des durées. Porté de js/01-donnees.js. */

export interface Horaire {
  readonly code: string;
  readonly desc: string;
  /** Durée au format « 10h15 ». */
  readonly dur: string;
  readonly note: string;
}

export const HORAIRES: readonly Horaire[] = [
  {
    code: '11H45',
    desc: '11h45 → 18h00',
    dur: '6h15',
    note: "équivalent d'un créneau ouvert l'après-midi seulement",
  },
  { code: '14H', desc: '7h45 → 14h00', dur: '6h15', note: 'créneau ouvert le matin seulement' },
  { code: '16H', desc: '7h45 → 16h00', dur: '8h15', note: 'créneau ouvert le matin seulement' },
  { code: '18H', desc: '7h45 → 18h00', dur: '10h15', note: 'créneau ouvert matin + après-midi' },
  { code: '20H', desc: '7h45 → 19h45', dur: '12h00', note: 'créneau ouvert matin + après-midi' },
];

export function horaireInfo(code: string): Horaire | null {
  return HORAIRES.find((h) => h.code === code) ?? null;
}

/** « 10h15 » → 10.25. Renvoie 0 si la durée n'a pas de minutes explicites (« 7h » → 0, comme l'ancienne appli). */
export function durToHours(dur: string | null | undefined): number {
  const m = /(\d+)h(\d+)/.exec(dur ?? '');
  return m ? Number(m[1]) + Number(m[2]) / 60 : 0;
}

/** 6.25 → « 6h15 », -1.5 → « −1h30 » (signe moins typographique), 35 → « 35h ». Arrondi à la minute. */
export function fmtHours(h: number): string {
  const sg = h < 0 ? '−' : '';
  const t = Math.round(Math.abs(h) * 60);
  const hh = Math.floor(t / 60);
  const mm = t % 60;
  return sg + (mm ? `${hh}h${String(mm).padStart(2, '0')}` : `${hh}h`);
}
