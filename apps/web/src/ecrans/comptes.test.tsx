/** Onglet « Comptes et droits » : liste par équipe, droits, fiche, mots de passe, ajout et retrait. */
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { moiFictif, simulerApi } from '../test-outils';
import type { Compte } from '../api';
import { ComptesDroits } from './ComptesDroits';

const ok = (corps: unknown) => ({ statut: 200, corps });
const cadre = moiFictif({ id: 1, nom: 'Cadre', mode: 'editeur_iade1', modeLibelle: 'Éditeur Cadre IADE 1' });
const compte = (c: Partial<Compte> & Pick<Compte, 'id' | 'nom' | 'categorie' | 'mode'>): Compte => ({
  modeLibelle: '',
  identifiant: c.nom.toLowerCase(),
  aMotDePasse: true,
  doitChangerMotDePasse: false,
  dateEntree: '',
  anciennetePrecedente: 0,
  telephone: '',
  courriel: '',
  adresse: '',
  ...c,
});
const comptes = [
  compte({ id: 1, nom: 'Cadre', categorie: 'iade', mode: 'editeur_iade1' }),
  compte({ id: 2, nom: 'Cindy', categorie: 'iade', mode: 'lecteur_iade', courriel: 'cindy@exemple.test' }),
  compte({ id: 3, nom: 'Nouvelle', categorie: 'iade', mode: 'lecteur_iade', aMotDePasse: false }),
  compte({ id: 4, nom: 'MAR Remplaçant', categorie: 'mar', mode: 'lecteur_mar' }),
];

describe('Comptes et droits', () => {
  it('équipes, droits, fiche, mot de passe provisoire, retrait', async () => {
    const appels = simulerApi({
      'GET /api/personnes': ok({ personnes: comptes }),
      'PATCH /api/personnes/2': ok({ personne: comptes[1] }),
      'PUT /api/personnes/3/mot-de-passe': { statut: 204 },
      'POST /api/personnes/2/reinitialiser-mot-de-passe': ok({ motDePasseTemporaire: 'ABCD2345' }),
      'DELETE /api/personnes/2': { statut: 204 },
    });
    const u = userEvent.setup();
    render(<ComptesDroits moi={cadre} />);
    const iade = await screen.findByRole('table', { name: 'Équipe IADE (3)' });
    expect(screen.getByRole('table', { name: 'Équipe MAR (1)' })).toBeInTheDocument();
    expect(screen.getByRole('table', { name: 'Équipe du bloc (0)' })).toBeInTheDocument();
    expect(within(iade).getByRole('rowheader', { name: /^Cadre \(vous\)/ })).toBeInTheDocument();
    expect(within(iade).getByRole('rowheader', { name: /Nouvelle — hors planning/ })).toBeInTheDocument();
    expect(within(iade).getByText('Sans mot de passe : ne peut pas se connecter')).toBeInTheDocument();

    // droits
    await u.selectOptions(screen.getByRole('combobox', { name: 'Droits de Cindy' }), 'editeur_iade2');
    expect(appels.find((a) => a.cle === 'PATCH /api/personnes/2')?.corps).toEqual({ mode: 'editeur_iade2' });
    expect(await screen.findByRole('status')).toHaveTextContent('Cindy : ');

    // fiche : seuls les champs changés partent
    await u.click(screen.getByRole('button', { name: 'Fiche de Cindy' }));
    await u.type(screen.getByLabelText('Téléphone'), '0100000000');
    await u.clear(screen.getByLabelText('Ancienneté reprise (années)'));
    await u.type(screen.getByLabelText('Ancienneté reprise (années)'), '3');
    await u.click(screen.getByRole('button', { name: 'Enregistrer la fiche' }));
    expect(appels.filter((a) => a.cle === 'PATCH /api/personnes/2').at(-1)?.corps).toEqual({
      telephone: '0100000000',
      anciennetePrecedente: 3,
    });

    // mot de passe provisoire tiré par le serveur, affiché une fois
    await u.click(screen.getByRole('button', { name: 'Générer un mot de passe provisoire' }));
    expect(await screen.findByText('ABCD2345')).toBeInTheDocument();

    // retrait en deux temps
    await u.click(screen.getByRole('button', { name: 'Retirer le compte' }));
    await u.click(screen.getByRole('button', { name: 'Garder le compte' }));
    await u.click(screen.getByRole('button', { name: 'Retirer le compte' }));
    await u.click(screen.getByRole('button', { name: 'Confirmer le retrait de Cindy' }));
    expect(await screen.findByText('Compte de Cindy retiré.')).toBeInTheDocument();
    expect(appels.map((a) => a.cle)).toContain('DELETE /api/personnes/2');

    // compte sans mot de passe : l'éditeur en donne un ; sans e-mail, pas de mot de passe tiré
    await u.click(screen.getByRole('button', { name: 'Fiche de Nouvelle' }));
    expect(screen.getByRole('button', { name: 'Générer un mot de passe provisoire' })).toBeDisabled();
    await u.type(screen.getByLabelText(/^Nouveau mot de passe/), 'provisoire1');
    await u.click(screen.getByRole('button', { name: 'Définir ce mot de passe' }));
    expect(appels.find((a) => a.cle === 'PUT /api/personnes/3/mot-de-passe')?.corps).toEqual({
      motDePasse: 'provisoire1',
    });
    // on ne retire ni soi-même ni le remplaçant MAR
    await u.click(screen.getByRole('button', { name: 'Fiche de Cadre' }));
    await u.click(screen.getByRole('button', { name: 'Fiche de MAR Remplaçant' }));
    expect(screen.queryByRole('button', { name: 'Retirer le compte' })).not.toBeInTheDocument();
  });

  it('ajout d’une personne avec identifiant proposé et mot de passe ; refus affiché', async () => {
    const appels = simulerApi({
      'GET /api/personnes': ok({ personnes: comptes }),
      'POST /api/personnes': (corps) =>
        (corps as { identifiant: string }).identifiant === 'cindy'
          ? { statut: 409, corps: { erreur: 'Identifiant déjà utilisé' } }
          : { statut: 201, corps: { personne: compte({ id: 9, nom: 'Jean Yves', categorie: 'bloc', mode: 'lecteur_bloc' }) } }, // prettier-ignore
      'PUT /api/personnes/9/mot-de-passe': { statut: 204 },
    });
    const u = userEvent.setup();
    render(<ComptesDroits moi={cadre} />);
    await u.click(await screen.findByRole('button', { name: 'Ajouter une personne — Équipe du bloc' }));
    const form = screen.getByRole('form', { name: 'Nouvelle personne' });
    await u.type(within(form).getByLabelText('Nom'), 'Cindy');
    await u.click(within(form).getByRole('button', { name: 'Créer le compte' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Identifiant déjà utilisé');

    await u.clear(within(form).getByLabelText('Nom'));
    await u.type(within(form).getByLabelText('Nom'), 'Jean Yves');
    expect(within(form).getByLabelText('Identifiant')).toHaveValue('jean.yves');
    await u.type(within(form).getByLabelText(/^Mot de passe provisoire/), 'provisoire1');
    await u.click(within(form).getByRole('button', { name: 'Créer le compte' }));
    expect(
      await screen.findByText('Compte de Jean Yves créé, avec un mot de passe provisoire.'),
    ).toBeInTheDocument();
    expect(appels.filter((a) => a.cle === 'POST /api/personnes').at(-1)?.corps).toEqual({
      nom: 'Jean Yves',
      identifiant: 'jean.yves',
      categorie: 'bloc',
      mode: 'lecteur_bloc',
      courriel: '',
    });
    expect(appels.map((a) => a.cle)).toContain('PUT /api/personnes/9/mot-de-passe');
    expect(screen.queryByRole('form', { name: 'Nouvelle personne' })).not.toBeInTheDocument();
  });

  it('liste indisponible', async () => {
    simulerApi({ 'GET /api/personnes': { statut: 500, corps: { erreur: 'Panne' } } });
    render(<ComptesDroits moi={cadre} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Comptes indisponibles : Panne');
  });
});
