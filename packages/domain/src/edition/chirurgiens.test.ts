/** Équipe chirurgicale : spécialités, congés qui ferment les créneaux (étape 8b). */
import { describe, expect, it } from 'vitest';
import * as P from '../index.js';

const salles = (d: P.DonneesPlanning) => {
  const pl = P.creerPlanning(P.etatDepuisDonnees(d));
  const iso = '2028-03-07';
  const key = P.dayKeyFromDate(P.parseIsoDate(iso))!;
  return pl.getRoomDataForDate(iso, key, 'matin', 'bloc');
};

describe('équipe chirurgicale', () => {
  it('groupes par spécialité, liste pour les congés', () => {
    const g = P.groupesChirurgiens(P.CHIRURGIENS);
    expect(g.map((x) => x.specialite.id)).toEqual(P.SPECIALTIES.map((s) => s.id));
    expect(g.find((x) => x.specialite.id === 'gyneco')!.chirurgiens.map((c) => c.name)).toContain('Bassil');
    expect(g.find((x) => x.specialite.id === 'coro')!.chirurgiens).toEqual([]);
    const noms = P.chirurgiensPourConge();
    expect(noms).not.toContain(P.CHIRURGIEN_REMPLACANT);
    expect(noms[0]).toBe('Baissas');
  });

  it('congé : ferme les créneaux, journalisé, annulable', () => {
    const r = P.ajouterCongeChirurgien([], { name: 'Bassil', debut: '2028-03-06', fin: '2028-03-10' }, 'c1');
    expect(r.journal).toEqual([
      { cat: 'chir', text: 'Congé chirurgien : Dr Bassil du 06/03/2028 au 10/03/2028 — créneaux fermés' },
    ]);
    expect(salles(P.DONNEES_VIDES).s1?.chir).toMatch(/^Bassil/);
    expect(salles({ ...P.DONNEES_VIDES, chirVacances: r.chirVacances }).s1?.chir).toBe(
      'Fermé — Dr Bassil en congé',
    );

    const plus = P.ajouterCongeChirurgien(r.chirVacances, { name: 'Berges', debut: '2028-01-02', fin: '2028-01-02' }, 'c2'); // prettier-ignore
    expect(P.congesTries(plus.chirVacances).map((c) => c.id)).toEqual(['c2', 'c1']);
    const a = P.annulerCongeChirurgien(plus.chirVacances, 'c1');
    expect(a.chirVacances.map((c) => c.id)).toEqual(['c2']);
    expect(a.journal[0]!.text).toBe('Congé chirurgien annulé : Dr Bassil — créneaux rouverts');
  });

  it('congé refusé', () => {
    const essai = (name: string, debut: string, fin: string) => () =>
      P.ajouterCongeChirurgien([], { name, debut, fin }, 'x');
    expect(essai('Inconnu', '2028-01-01', '2028-01-02')).toThrow('Chirurgien inconnu : Inconnu.');
    expect(essai(P.CHIRURGIEN_REMPLACANT, '2028-01-01', '2028-01-02')).toThrow(P.ChirurgienImpossible);
    expect(essai('Bassil', '', '2028-01-02')).toThrow('Merci de renseigner les deux dates.');
    expect(essai('Bassil', '2028-01-03', '2028-01-02')).toThrow('La fin du congé précède son début.');
    expect(() => P.annulerCongeChirurgien([], 'x')).toThrow('Congé introuvable.');
  });

  it('spécialité : changée, sans effet si identique, reprise par le planning', () => {
    expect(P.changerSpecialiteChirurgien({}, 'Bassil', 'gyneco')).toBeNull();
    const r = P.changerSpecialiteChirurgien({}, 'Bassil', 'ortho')!;
    expect(r).toEqual({
      specialitesChir: { Bassil: 'ortho' },
      journal: [{ cat: 'chir', text: 'Spécialité de Dr Bassil : Orthopédie' }],
    });
    expect(P.chirurgiensEffectifs({})).toBe(P.CHIRURGIENS);
    expect(P.chirurgiensEffectifs(r.specialitesChir).find((c) => c.name === 'Bassil')!.specialty).toBe(
      'ortho',
    );
    expect(
      P.etatDepuisDonnees({ ...P.DONNEES_VIDES, specialitesChir: r.specialitesChir }).chirurgiens,
    ).toHaveLength(P.CHIRURGIENS.length);
    expect(P.etatDepuisDonnees(P.DONNEES_VIDES).chirurgiens).toBeUndefined();
    expect(() => P.changerSpecialiteChirurgien({}, 'Inconnu', 'ortho')).toThrow(P.ChirurgienImpossible);
  });
});
