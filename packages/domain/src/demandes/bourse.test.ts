/** Bourse aux échanges (étape 7c) : offres ouvertes, reprise, accord du collègue, retrait, garde du cadre. */
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import * as P from '../index.js';

const lire = (chemin: string) => JSON.parse(readFileSync(new URL(chemin, import.meta.url), 'utf8'));
const S = lire('../planning/__fixtures__/planning-legacy.json').scenario;
const fusion = P.reelFusion2027(S.j6.R26R, S.j6.REEL26.days, S.j7);
const etat: P.EtatPlanning = {
  overrides: S.OVERRIDES,
  exchanges: [],
  leaveRequests: S.LEAVE_REQUESTS,
  souhaits: S.SOUHAITS,
  chirVacances: S.CHIR_VACANCES,
  marExtra: { '2027-01-19': { astreinteOp: 'Wolter' } as P.VacationsMar },
  reel: fusion.reel,
  reelJours: fusion.jours,
  ficheCorrections: S.PAIE_FICHE,
};
let pl: P.Planning;
/** Premier jour ouvré à partir du 15 mars 2027 où Cindy travaille, et son horaire. */
let jour = '';
let code = '';
beforeAll(() => {
  pl = P.creerPlanning(etat);
  for (let i = 15; i < 31 && !code; i++) {
    jour = `2027-03-${String(i).padStart(2, '0')}`;
    code = pl.iadeScheduledCode('Cindy', jour) ?? '';
  }
});

const offre = (x: Partial<P.NouvelleOffre> = {}): P.NouvelleOffre => ({
  role: 'iade',
  from: 'Cindy',
  dateFrom: jour,
  codeFrom: code,
  ...x,
});
const autreCode = () => (code === '14H' ? '20H' : '14H');
const fr = (iso: string) => P.formatDateFr(iso);

describe('offre ouverte', () => {
  it('contrôles : créneau tenu, jour ouvré, pas férié, pas d’absence ni d’autre échange', () => {
    expect(P.erreurOffre(pl, offre())).toBeNull();
    expect(P.erreurOffre(pl, offre({ codeFrom: '' }))).toBe('Renseignez la date et le créneau proposés.');
    expect(P.erreurOffre(pl, offre({ codeFrom: autreCode() }))).toBe(
      `Le ${fr(jour)}, Cindy est prévu(e) en ${code}, pas en ${autreCode()}.`,
    );
    expect(P.erreurOffre(pl, offre({ dateFrom: '2027-01-16' }))).toMatch(/week-end/);
    expect(P.erreurOffre(pl, offre({ dateFrom: '2027-11-11' }))).toMatch(/férié/);
    expect(P.erreurOffre(pl, offre({ from: 'Nadia', dateFrom: '2027-03-15' }))).toBe(
      'Nadia ne travaille pas le 15/03/2027.',
    );
    const absent = { ...pl, getOnLeaveAtDate: () => 'Congé annuel' };
    expect(P.erreurOffre(absent, offre())).toBe(`Cindy est absent(e) le ${fr(jour)} (Congé annuel).`);
    const occupe = { ...pl, exchangeOn: () => ({ type: 'swap', with: 'X', code: '14H', status: 'validé' }) };
    expect(P.erreurOffre(occupe as never, offre())).toMatch(/a déjà un échange/);
    // MAR : la vacation doit être tenue (sauf journée en salle)
    const mar = offre({ role: 'mar', from: 'Wolter', dateFrom: '2027-01-19', codeFrom: 'astreinteOp' });
    expect(P.erreurOffre(pl, mar)).toBeNull();
    expect(P.erreurOffre(pl, { ...mar, from: 'Mas' })).toMatch(/n'est pas affecté\(e\) en Astreinte op/);
    expect(P.erreurOffre(pl, { ...mar, from: 'Mas', codeFrom: 'salle' })).toBeNull();
  });

  it('dépôt, reprise avec un créneau en retour, puis décision du cadre', () => {
    const d = P.deposerOffre(pl, [], { ...offre(), motif: ' rdv ' });
    const o = d.exchanges[0]!;
    expect(o).toMatchObject({ id: 1, status: 'en attente', ouvert: true, accord: 'attendu', motif: 'rdv' });
    expect(o.to).toBeUndefined();
    expect(P.exchangeTitle(o)).toBe('Cindy → offre ouverte');
    expect(d.journal[0]!.text).toBe(
      `Offre d'échange ouverte : Cindy (${fr(jour)}, ${P.slotLabel('iade', code)})`,
    );
    // une offre non reprise ne bloque pas le planning et ne se valide pas
    expect(P.exchangeOn(d.exchanges, 'Cindy', jour, true)).toBeNull();
    expect(() => P.deciderEchange({ exchanges: d.exchanges, marExtra: {} }, 1, 'validé')).toThrow(
      "Offre ouverte : personne ne l'a encore reprise.",
    );
    expect(() => P.deposerOffre(pl, [], offre({ codeFrom: autreCode() }))).toThrow(P.DemandeImpossible);

    const ok = { exchangeError: () => null };
    const r = P.reprendreOffre(ok, d.exchanges, 1, { to: 'Alex', dateTo: '2027-01-18', codeTo: '14H' });
    expect(r.exchanges[0]).toMatchObject({
      to: 'Alex',
      dateTo: '2027-01-18',
      codeTo: '14H',
      accord: 'accepté',
    });
    expect(r.journal[0]!.text).toMatch(/^Offre reprise : Cindy .* ⇄ Alex \(18\/01\/2027, 14H/);
    expect(() =>
      P.reprendreOffre(ok, r.exchanges, 1, { to: 'Nadia', dateTo: '2027-01-18', codeTo: '14H' }),
    ).toThrow("Cette offre n'est plus disponible.");
    expect(() =>
      P.reprendreOffre({ exchangeError: () => 'incompatible' }, d.exchanges, 1, {
        to: 'Alex',
        dateTo: '2027-01-18',
        codeTo: '14H',
      }),
    ).toThrow('incompatible');
    expect(
      P.deciderEchange({ exchanges: r.exchanges, marExtra: {} }, 1, 'validé')!.exchanges[0]!.status,
    ).toBe('validé');
  });
});

describe('accord du collègue', () => {
  const nominatif: P.Echange = {
    id: 3,
    role: 'iade',
    status: 'en attente',
    accord: 'attendu',
    from: 'Carol',
    dateFrom: '2027-01-18',
    codeFrom: '18H',
    to: 'Alex',
    dateTo: '2027-01-18',
    codeTo: '14H',
  };
  it('dépôt par la personne : accord attendu ; par un cadre : direct', () => {
    const ok = { exchangeError: () => null };
    const n = {
      role: 'iade' as const,
      from: 'Carol',
      to: 'Alex',
      dateFrom: '2027-01-18',
      codeFrom: '18H',
      dateTo: '2027-01-18',
      codeTo: '14H',
    };
    expect(P.deposerEchange(ok, [], n, true).exchanges[0]!.accord).toBe('attendu');
    expect(P.deposerEchange(ok, [], n).exchanges[0]!.accord).toBeUndefined();
  });
  it('le cadre attend l’accord ; seul le collègue désigné répond ; un refus clôt l’échange', () => {
    expect(() => P.deciderEchange({ exchanges: [nominatif], marExtra: {} }, 3, 'validé')).toThrow(
      "En attente de l'accord de Alex.",
    );
    // le cadre peut refuser sans attendre
    expect(P.deciderEchange({ exchanges: [nominatif], marExtra: {} }, 3, 'refusé')).not.toBeNull();
    expect(P.repondreEchange([nominatif], 3, 'Carol', true)).toBeNull();
    expect(P.repondreEchange([nominatif], 9, 'Alex', true)).toBeNull();
    const oui = P.repondreEchange([nominatif], 3, 'Alex', true)!;
    expect(oui.exchanges[0]).toMatchObject({ accord: 'accepté', status: 'en attente' });
    expect(oui.journal[0]!.text).toBe('Échange accepté par Alex : Carol ⇄ Alex');
    expect(P.repondreEchange(oui.exchanges, 3, 'Alex', false)).toBeNull();
    const non = P.repondreEchange([nominatif], 3, 'Alex', false)!;
    expect(non.exchanges[0]).toMatchObject({ accord: 'refusé', status: 'refusé' });
  });
  it('retrait tant que le cadre n’a pas décidé', () => {
    const r = P.retirerEchange([nominatif], 3)!;
    expect(r.exchanges).toEqual([]);
    expect(r.journal[0]!.text).toBe('Échange retiré : Carol ⇄ Alex');
    expect(P.retirerEchange([{ ...nominatif, status: 'validé' }], 3)).toBeNull();
  });
});
