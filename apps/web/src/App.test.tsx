import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { moiFictif, simulerApi } from './test-outils';

const AUJOURDHUI = new Date(2028, 1, 8); // mardi 8 février 2028 (hors planning réel)

afterEach(() => vi.unstubAllGlobals());

describe('connexion', () => {
  it('sans session : formulaire de connexion, erreur puis succès', async () => {
    let tentatives = 0;
    const appels = simulerApi({
      'GET /api/auth/moi': { statut: 401, corps: { erreur: 'Connexion requise' } },
      'POST /api/auth/connexion': () =>
        ++tentatives === 1
          ? { statut: 401, corps: { erreur: 'Identifiant ou mot de passe incorrect' } }
          : { statut: 200, corps: { personne: moiFictif() } },
    });
    const u = userEvent.setup();
    render(<App aujourdhui={AUJOURDHUI} />);
    expect(screen.getByRole('status')).toHaveTextContent('Chargement');
    await u.type(await screen.findByLabelText('Identifiant'), 'sylvain');
    await u.type(screen.getByLabelText('Mot de passe'), 'mauvais');
    await u.click(screen.getByRole('button', { name: 'Se connecter' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Identifiant ou mot de passe incorrect');
    await u.click(screen.getByRole('button', { name: 'Se connecter' }));
    expect(await screen.findByRole('navigation', { name: 'Écrans' })).toBeInTheDocument();
    expect(appels.find((a) => a.cle === 'POST /api/auth/connexion')?.corps).toEqual({
      identifiant: 'sylvain',
      motDePasse: 'mauvais',
    });
  });

  it('serveur injoignable : message et nouvel essai', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValueOnce(new TypeError('réseau')));
    render(<App aujourdhui={AUJOURDHUI} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Le serveur ne répond pas');
    simulerApi({ 'GET /api/auth/moi': { statut: 401 } });
    await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
    expect(await screen.findByRole('button', { name: 'Se connecter' })).toBeInTheDocument();
  });
});

describe('mot de passe temporaire', () => {
  it('doit être changé avant d’accéder aux écrans', async () => {
    let change = false;
    const appels = simulerApi({
      'GET /api/auth/moi': () => ({
        statut: 200,
        corps: { personne: moiFictif({ mode: 'editeur_iade1', doitChangerMotDePasse: !change }) },
      }),
      'POST /api/auth/mot-de-passe': (c) => {
        const { actuel } = c as { actuel: string };
        if (actuel !== 'TEMP2345') return { statut: 403, corps: { erreur: 'Mot de passe actuel incorrect' } };
        change = true;
        return { statut: 204 };
      },
    });
    const u = userEvent.setup();
    render(<App aujourdhui={AUJOURDHUI} />);
    expect(await screen.findByRole('heading', { name: 'Nouveau mot de passe' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Annuler' })).toBeNull();
    const [temp, nouveau, confirmation] = [
      screen.getByLabelText('Mot de passe temporaire'),
      screen.getByLabelText('Nouveau mot de passe', { selector: 'input' }),
      screen.getByLabelText('Confirmation du nouveau mot de passe'),
    ];
    await u.type(temp, 'MAUVAIS1');
    await u.type(nouveau, 'court');
    await u.type(confirmation, 'court');
    await u.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(screen.getByRole('alert')).toHaveTextContent('au moins 8 caractères');
    await u.clear(nouveau);
    await u.type(nouveau, 'nouveau-secret');
    await u.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(screen.getByRole('alert')).toHaveTextContent('diffèrent');
    await u.clear(confirmation);
    await u.type(confirmation, 'nouveau-secret');
    await u.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Mot de passe actuel incorrect');
    await u.clear(temp);
    await u.type(temp, 'nouveau-secret');
    await u.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(screen.getByRole('alert')).toHaveTextContent('différent de l’actuel');
    await u.clear(temp);
    await u.type(temp, 'TEMP2345');
    await u.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(await screen.findByRole('navigation', { name: 'Écrans' })).toBeInTheDocument();
    expect(appels.filter((a) => a.cle === 'POST /api/auth/mot-de-passe').at(-1)?.corps).toEqual({
      actuel: 'TEMP2345',
      nouveau: 'nouveau-secret',
    });
  });

  it('peut être changé à la demande, ou abandonné', async () => {
    simulerApi({ 'GET /api/auth/moi': { statut: 200, corps: { personne: moiFictif() } } });
    const u = userEvent.setup();
    render(<App aujourdhui={AUJOURDHUI} />);
    await u.click(await screen.findByRole('button', { name: 'Changer le mot de passe' }));
    expect(screen.getByLabelText('Mot de passe actuel')).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Annuler' }));
    expect(screen.getByRole('navigation', { name: 'Écrans' })).toBeInTheDocument();
  });
});

describe('coquille', () => {
  it('un lecteur IADE voit les onglets de lecture ; les écrans non portés sont annoncés', async () => {
    simulerApi({ 'GET /api/auth/moi': { statut: 200, corps: { personne: moiFictif() } } });
    const u = userEvent.setup();
    render(<App aujourdhui={AUJOURDHUI} />);
    const nav = await screen.findByRole('navigation', { name: 'Écrans' });
    expect(screen.getByText(/Sylvain · Lecteur IADE \(lecture seule\)/)).toBeInTheDocument();
    const onglets = within(nav)
      .getAllByRole('button')
      .map((b) => b.textContent);
    expect(onglets).toEqual([
      'Mon planning',
      'Mes absences',
      'Échanges',
      'Mes souhaits',
      'Mon contrat',
      'Bloc général',
      'Coro',
      'Endoscopie',
      'Planning global',
      'Planning du mois',
      'À traiter',
      'Légende',
    ]);
    expect(within(nav).getByRole('group', { name: 'Moi' })).toBeInTheDocument();
    expect(within(nav).getByRole('button', { name: 'Mon planning' })).toHaveAttribute('aria-current', 'page');
    await u.click(within(nav).getByRole('button', { name: 'Échanges' }));
    expect(await screen.findByRole('heading', { name: 'Proposer un échange' })).toBeInTheDocument();
    await u.click(within(nav).getByRole('button', { name: 'Légende' }));
    expect(screen.getByText(/sera repris à une prochaine étape/)).toBeInTheDocument();
  });

  it('le cadre de bloc voit ses onglets d’édition, sans le groupe Moi', async () => {
    simulerApi({
      'GET /api/auth/moi': {
        statut: 200,
        corps: {
          personne: moiFictif({
            nom: 'Cadre de bloc',
            categorie: 'bloc',
            mode: 'editeur_bloc',
            modeLibelle: 'Éditeur bloc',
          }),
        },
      },
    });
    render(<App aujourdhui={AUJOURDHUI} />);
    const nav = await screen.findByRole('navigation', { name: 'Écrans' });
    expect(within(nav).getByRole('button', { name: 'Programme opératoire' })).toBeInTheDocument();
    expect(within(nav).queryByRole('button', { name: 'Mon contrat' })).toBeNull();
    expect(within(nav).getByRole('group', { name: 'Moi' })).toBeInTheDocument();
    expect(screen.queryByText(/lecture seule/)).toBeNull();
  });

  it('déconnexion', async () => {
    const appels = simulerApi({
      'GET /api/auth/moi': { statut: 200, corps: { personne: moiFictif() } },
      'POST /api/auth/deconnexion': { statut: 204 },
    });
    const u = userEvent.setup();
    render(<App aujourdhui={AUJOURDHUI} />);
    await u.click(await screen.findByRole('button', { name: 'Se déconnecter' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Se connecter' })).toBeInTheDocument());
    expect(appels.some((a) => a.cle === 'POST /api/auth/deconnexion')).toBe(true);
  });

  it('le planning du mois ouvre le jour choisi dans l’onglet Bloc général', async () => {
    simulerApi({ 'GET /api/auth/moi': { statut: 200, corps: { personne: moiFictif() } } });
    const u = userEvent.setup();
    render(<App aujourdhui={AUJOURDHUI} />);
    await u.click(await screen.findByRole('button', { name: 'Planning du mois' }));
    expect(screen.getByRole('heading', { name: /Planning du mois — février 2028/ })).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: /ouvrir le 14\/02\/2028/ }));
    expect(screen.getByRole('heading', { name: 'Bloc général' })).toBeInTheDocument();
    expect(screen.getByLabelText('Date')).toHaveValue('2028-02-14');
  });

  it('téléphone : barre basse, « Plus » ouvre tous les écrans et le compte', async () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
    );
    vi.stubGlobal('scrollTo', vi.fn());
    simulerApi({ 'GET /api/auth/moi': { statut: 200, corps: { personne: moiFictif() } } });
    const u = userEvent.setup();
    render(<App aujourdhui={AUJOURDHUI} />);
    const barre = await screen.findByRole('navigation', { name: 'Navigation principale' });
    expect(
      within(barre)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['Ma semaine', 'Mois', 'Absences', 'Plus']);
    expect(within(barre).getByRole('button', { name: 'Ma semaine' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('heading', { name: 'Ma semaine' })).toBeInTheDocument();
    // Liste complète et actions du compte repliées derrière « Plus ».
    expect(screen.queryByRole('navigation', { name: 'Écrans' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Se déconnecter' })).toBeNull();
    const plus = within(barre).getByRole('button', { name: 'Plus' });
    await u.click(plus);
    expect(plus).toHaveAttribute('aria-expanded', 'true');
    const menu = screen.getByRole('navigation', { name: 'Écrans' });
    expect(within(menu).getByRole('button', { name: 'Se déconnecter' })).toBeInTheDocument();
    await u.keyboard('{Escape}');
    expect(screen.queryByRole('navigation', { name: 'Écrans' })).toBeNull();
    await u.click(plus);
    await u.click(
      within(screen.getByRole('navigation', { name: 'Écrans' })).getByRole('button', { name: 'Coro' }),
    );
    expect(screen.queryByRole('navigation', { name: 'Écrans' })).toBeNull();
    expect(plus).toHaveClass('actif');
    await u.click(within(barre).getByRole('button', { name: 'Mois' }));
    expect(screen.getByRole('heading', { name: /Planning du mois — février 2028/ })).toBeInTheDocument();
  });
});
