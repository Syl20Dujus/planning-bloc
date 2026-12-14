/** Onglet « Comptes et droits » : regroupement par équipe, état des comptes. */
import { describe, expect, it } from 'vitest';
import * as P from '../index.js';

const compte = (c: Partial<P.CompteVu> & Pick<P.CompteVu, 'id' | 'nom' | 'categorie'>): P.CompteVu => ({
  mode: P.MODE_PAR_DEFAUT[c.categorie],
  identifiant: c.nom.toLowerCase(),
  aMotDePasse: true,
  doitChangerMotDePasse: false,
  ...c,
});

describe('comptes et droits', () => {
  it('groupes par équipe, triés par nom, avec les droits proposés', () => {
    const g = P.groupesComptes([
      compte({ id: 1, nom: 'Sylvain', categorie: 'iade' }),
      compte({ id: 2, nom: 'Cindy', categorie: 'iade', aMotDePasse: false }),
      compte({ id: 3, nom: 'Inconnue', categorie: 'iade', doitChangerMotDePasse: true }),
      compte({ id: 4, nom: 'Cadre du bloc', categorie: 'bloc' }),
    ]);
    expect(g.map((x) => [x.categorie, x.titre, x.lignes.length])).toEqual([
      ['iade', 'Équipe IADE', 3],
      ['mar', 'Équipe MAR', 0],
      ['bloc', 'Équipe du bloc', 1],
    ]);
    expect(g[0]!.modes).toEqual(['lecteur_iade', 'editeur_iade1', 'editeur_iade2']);
    expect(g[0]!.lignes.map((l) => [l.compte.nom, l.etat, l.horsPlanning])).toEqual([
      ['Cindy', 'sans-mot-de-passe', false],
      ['Inconnue', 'a-changer', true],
      ['Sylvain', 'actif', false],
    ]);
    // l'équipe du bloc n'a pas de planning nominatif
    expect(g[2]!.lignes[0]!.horsPlanning).toBe(false);
    expect(P.LIBELLES_ETAT_COMPTE['a-changer']).toBe('Mot de passe provisoire');
  });

  it('identifiant proposé', () => {
    expect(P.identifiantPropose('Jean Yves')).toBe('jean.yves');
    expect(P.identifiantPropose(' Raphaël ')).toBe('raphael');
    expect(P.identifiantPropose("Dr O'Neil-Smith")).toBe('dr.o.neil.smith');
  });
});
