/** Onglet « À traiter » (étape 7c) : ce qui attend la personne connectée, selon son rôle. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as P from '../index.js';

const lire = (chemin: string) => JSON.parse(readFileSync(new URL(chemin, import.meta.url), 'utf8'));
const S = lire('../planning/__fixtures__/planning-legacy.json').scenario;
const fusion = P.reelFusion2027(S.j6.R26R, S.j6.REEL26.days, S.j7);

const echanges: P.Echange[] = [
  { id: 1, role: 'iade', status: 'en attente', accord: 'attendu', from: 'Alex', to: 'Sylvain', dateFrom: '2027-03-16', codeFrom: '18H', dateTo: '2027-03-16', codeTo: '14H' }, // prettier-ignore
  { id: 2, role: 'iade', status: 'en attente', accord: 'accepté', from: 'Carol', to: 'Alex', dateFrom: '2027-03-15', codeFrom: '18H', dateTo: '2027-03-15', codeTo: '14H' }, // prettier-ignore
  { id: 3, role: 'iade', status: 'en attente', title: 'Ancien échange', detail: 'libre' },
  { id: 4, role: 'iade', status: 'en attente', ouvert: true, accord: 'attendu', from: 'Alex', dateFrom: '2027-03-17', codeFrom: '18H' }, // prettier-ignore
  { id: 5, role: 'mar', status: 'en attente', from: 'Wolter', to: 'Mas', dateFrom: '2027-03-15', codeFrom: 'salle', dateTo: '2027-03-16', codeTo: 'salle' }, // prettier-ignore
  { id: 6, role: 'iade', status: 'validé', from: 'Carol', to: 'Alex', dateFrom: '2027-03-18', codeFrom: '18H', dateTo: '2027-03-18', codeTo: '14H' }, // prettier-ignore
];
const demandes: P.DemandeAbsence[] = [
  { id: 1, role: 'iade', name: 'Alex', type: 'Congé annuel', debut: '2027-04-05', fin: '2027-04-09', status: 'en attente' }, // prettier-ignore
  { id: 2, role: 'iade', name: 'Carol', type: 'Formation', debut: '2027-03-22', fin: '2027-03-22', status: 'en attente' }, // prettier-ignore
  { id: 3, role: 'mar', name: 'Mas', type: 'Congé annuel', debut: '2027-03-22', fin: '2027-03-26', status: 'en attente' }, // prettier-ignore
  { id: 4, role: 'iade', name: 'Alex', type: 'Formation', debut: '2027-03-01', fin: '2027-03-01', status: 'validé' }, // prettier-ignore
];
const pl = P.creerPlanning({
  overrides: S.OVERRIDES,
  exchanges: echanges,
  leaveRequests: demandes,
  souhaits: S.SOUHAITS,
  chirVacances: S.CHIR_VACANCES,
  marExtra: {},
  reel: fusion.reel,
  reelJours: fusion.jours,
  ficheCorrections: S.PAIE_FICHE,
});

describe('à traiter', () => {
  it('un lecteur IADE : seulement les échanges qu’on lui propose', () => {
    const l = P.aTraiter(pl, { mode: 'lecteur_iade', nom: 'Sylvain' }, '2027-03-15');
    expect(l).toEqual([
      expect.objectContaining({
        cle: 'accord-1',
        genre: 'echange-accord',
        onglet: 'echanges',
        titre: 'Alex vous propose un échange',
        detail: expect.stringMatching(/^Alex : 16\/03\/2027, 18H .* ⇄ vous : 16\/03\/2027, 14H/),
      }),
    ]);
    expect(P.aTraiter(pl, { mode: 'lecteur_bloc', nom: 'Bloc' }, '2027-03-15')).toEqual([]);
  });

  it('un cadre IADE : absences et échanges à décider, postes sans IADE des 7 jours ; tri par genre puis date', () => {
    const l = P.aTraiter(pl, { mode: 'editeur_iade1', nom: 'Cadre' }, '2027-03-15');
    const genres = l.map((x) => x.genre);
    expect(genres.filter((g) => g === 'absence')).toHaveLength(2);
    expect(l.filter((x) => x.genre === 'absence').map((x) => x.detail)).toEqual([
      'Le 22/03/2027',
      'Du 05/04/2027 au 09/04/2027',
    ]);
    // l'échange en attente d'accord et l'offre ouverte n'arrivent pas au cadre ; l'échange MAR non plus
    expect(l.filter((x) => x.genre === 'echange-validation').map((x) => x.cle)).toEqual([
      'echange-2',
      'echange-3',
    ]);
    expect(l.find((x) => x.cle === 'echange-3')!.detail).toBe('libre');
    // ordre des genres : absences, puis échanges, puis postes
    expect(genres).toEqual([...genres].sort((a, b) => ordre(a) - ordre(b)));
    // postes : ceux de la conformité, jours ouvrés non fériés des 7 jours
    let attendus = 0;
    for (let i = 0; i < 7; i++) {
      const c = P.conformiteJour(pl, P.isoShift('2027-03-15', i));
      if (c.kind === 'jour') attendus += c.manquants.filter((m) => m.type === 'iade').length;
    }
    expect(l.filter((x) => x.genre === 'poste')).toHaveLength(attendus);
  });

  it('le MAR référent : absences et échanges MAR ; jours fériés sautés', () => {
    const l = P.aTraiter(pl, { mode: 'editeur_mar', nom: 'Ref' }, '2027-03-15');
    expect(l.map((x) => x.cle)).toEqual(['absence-3', 'echange-5']);
    // 2027-05-06 (Ascension) : aucun poste compté ce jour-là
    const f = P.aTraiter(pl, { mode: 'editeur_iade1', nom: 'Cadre' }, '2027-05-06', 1);
    expect(f.some((x) => x.genre === 'poste')).toBe(false);
  });
});

const ordre = (g: P.GenreATraiter) => Object.keys(P.TITRES_A_TRAITER).indexOf(g);
