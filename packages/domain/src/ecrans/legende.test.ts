/** Onglet « Légende » : sections de l'ancienne appli, signes des demandes et codes horaires (js/09, index.html). */
import { describe, expect, it } from 'vitest';
import * as P from '../index.js';

describe('légende', () => {
  it('sections dans l’ordre de l’ancienne appli', () => {
    expect(P.legende().map((s) => s.titre)).toEqual([
      'Secteurs',
      'Rôles',
      'Jours fériés',
      'Demandes dans les menus déroulants',
      'Échanges validés',
      'Poste non pourvu',
      'Codes horaires',
    ]);
  });

  it('signes des demandes et codes horaires tirés des référentiels', () => {
    const [, , , demandes, , , horaires] = P.legende();
    expect(demandes!.groupes.map((g) => [g.titre, g.entrees.length])).toEqual([
      ['IADE', 8],
      ['MAR', 5],
      ['Tous', 1],
    ]);
    const ca = demandes!.groupes[0]!.entrees[0]!;
    expect(ca).toEqual({
      exemple: { kind: 'signe', signe: P.reqSign('Congé annuel') },
      titre: 'Congé annuel',
    });
    expect(horaires!.groupes[0]!.entrees).toHaveLength(P.HORAIRES.length);
    const h = P.HORAIRES[0]!;
    expect(horaires!.groupes[0]!.entrees[0]).toEqual({
      exemple: { kind: 'code', code: h.code },
      titre: `${h.desc} · ${h.dur}`,
      texte: h.note,
    });
  });
});
