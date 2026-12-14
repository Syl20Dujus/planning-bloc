/** Lecture et contrôle d'une sauvegarde avant restauration (étape 7g). */
import { describe, expect, it } from 'vitest';
import * as P from '../index.js';

const fichier = (x: Record<string, unknown> = {}) => ({
  format: P.FORMAT_SAUVEGARDE,
  version: 1,
  exporteLe: '2027-03-15T09:00:00.000Z',
  exportePar: 'Cadre IADE',
  donnees: {
    ...P.DONNEES_VIDES,
    overrides: [{ id: 1 }, { id: 2 }],
    leaveRequests: [{ id: 1 }],
    marExtra: { '2027-03-01': {}, '2027-03-02': {} },
    inconnue: 'ignorée',
  },
  paie: { ...P.PAIE_VIDE, ecritures: [{ id: 'e1' }], clotures: { '2027-01': {} }, visas: { '2027-01': { A: '2027-02-01', B: '2027-02-02' } } }, // prettier-ignore
  equipe: [],
  journal: [],
  ...x,
});

describe('sauvegarde', () => {
  it('lit le fichier exporté et résume ce qui sera remis en place', () => {
    const s = P.lireSauvegarde(fichier());
    expect(s.exporteLe).toBe('2027-03-15T09:00:00.000Z');
    expect(s.exportePar).toBe('Cadre IADE');
    expect(s.donnees.overrides).toHaveLength(2);
    expect('inconnue' in s.donnees).toBe(false);
    // partie absente : valeur vide
    expect(s.donnees.souhaitsCfg).toEqual(P.DONNEES_VIDES.souhaitsCfg);
    expect(s.resume).toEqual({
      modifications: 2,
      demandes: 1,
      echanges: 0,
      souhaits: 0,
      joursMar: 2,
      corrections: 0,
      ecritures: 1,
      clotures: 1,
      visas: 2,
    });
    expect(P.lignesResume(s.resume)).toEqual({
      planning:
        '2 modifications, 1 demande, 0 échange, 0 souhait, 2 jours de vacations MAR, 0 correction de fiche',
      paie: '1 écriture d’heures, 1 mois clôturé, 2 visas',
    });
    expect(P.lireSauvegarde(fichier({ exportePar: 3 })).exportePar).toBe('');
  });

  it('refuse un fichier qui n’est pas une sauvegarde utilisable', () => {
    const refus = (x: unknown, msg: RegExp) => expect(() => P.lireSauvegarde(x)).toThrow(msg);
    refus(null, /n’est pas une sauvegarde/);
    refus([], /n’est pas une sauvegarde/);
    refus(fichier({ format: 'autre' }), /n’est pas une sauvegarde/);
    refus(fichier({ version: 2 }), /Version de sauvegarde inconnue/);
    refus(fichier({ version: '1' }), /Version de sauvegarde inconnue/);
    refus(fichier({ exporteLe: 'hier' }), /Date de la sauvegarde illisible/);
    refus(fichier({ exporteLe: undefined }), /Date de la sauvegarde illisible/);
    refus(fichier({ donnees: undefined }), /« donnees » est absente/);
    refus(fichier({ paie: [] }), /« paie » est absente/);
    refus(fichier({ donnees: { overrides: {} } }), /« donnees\.overrides » est illisible/);
    refus(fichier({ donnees: { overrides: [1] } }), /« donnees\.overrides » est illisible/);
    refus(fichier({ donnees: { marExtra: [] } }), /« donnees\.marExtra » est illisible/);
    expect(() => P.lireSauvegarde(null)).toThrow(P.SauvegardeInvalide);
  });
});

describe('restauration', () => {
  it('journal et informations de la copie', () => {
    const copie = { le: '2027-03-16T10:00:00.000Z', par: 'Cadre', exporteLe: '2027-03-15T09:00:00.000Z', donnees: P.DONNEES_VIDES, paie: P.PAIE_VIDE }; // prettier-ignore
    expect(P.infoRestauration(copie)).toEqual({ le: copie.le, par: 'Cadre', exporteLe: copie.exporteLe });
    expect(P.infoRestauration(null)).toBeNull();
    expect(P.journalRestauration(copie.exporteLe)).toEqual({
      cat: 'general',
      text: 'Sauvegarde du 15/03/2027 restaurée (planning et paie ; état précédent conservé)',
    });
    expect(P.journalAnnulationRestauration(copie.exporteLe).text).toMatch(
      /^Restauration de la sauvegarde du 15\/03\/2027 annulée/,
    );
  });
});
