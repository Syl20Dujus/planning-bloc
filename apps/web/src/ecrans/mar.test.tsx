/** Écrans de l'étape 6c : Vacations MAR, règles MAR dans Conformité, fiche MAR, Équipe MAR, Planning global (API simulée). */
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DONNEES_VIDES, PAIE_VIDE, type DonneesPlanning } from '@planning/domain';
import { FournisseurPaie } from '../paie';
import { FournisseurPlanning } from '../planning';
import { moiFictif, simulerApi } from '../test-outils';
import { Conformite } from './Conformite';
import { EquipeMar } from './Equipes';
import { MonContrat } from './MonContrat';
import { VacationsMar } from './VacationsMar';
import { VueGlobale } from './VueGlobale';

const MARDI = '2028-03-07';
const donnees: DonneesPlanning = {
  ...DONNEES_VIDES,
  marExtra: {
    // ni Wolter ni Bianca ne sont habilités Cœur
    '2028-03-06': { astreinteOp: 'Wolter', astreinte2: 'Bianca' },
    [MARDI]: { csJournee: 'Landi', coroCs: 'Cacheux', off: ['Radutoiu'], _ex: { coroCs: 'Perez' } },
  },
};
const ok = (corps: unknown) => ({ statut: 200, corps });
const routes = (d: DonneesPlanning = donnees) => ({
  'GET /api/planning': ok({ donnees: d }),
  'GET /api/paie': ok({ paie: PAIE_VIDE, entrees: {} }),
});
const monter = (ui: React.ReactNode) =>
  render(
    <FournisseurPlanning>
      <FournisseurPaie maintenant={new Date('2028-03-07T10:00:00')}>{ui}</FournisseurPaie>
    </FournisseurPlanning>,
  );
const lecteurMar = moiFictif({ id: 3, nom: 'Radutoiu', categorie: 'mar', mode: 'lecteur_mar' });
const marRef = moiFictif({ id: 4, nom: 'Ref', categorie: 'mar', mode: 'editeur_mar' });

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Vacations MAR', () => {
  it('lecteur : vacations, repère d’échange, rappel du lendemain d’astreinte, OFF, sans menus', async () => {
    simulerApi(routes());
    monter(<VacationsMar moi={lecteurMar} date={MARDI} onDate={() => {}} />);
    expect(await screen.findByText('Landi')).toBeInTheDocument();
    expect(screen.getByText('⇄ échange validé · remplace Perez')).toBeInTheDocument();
    expect(screen.getByText(/Lendemain d’astreinte op pour/)).toHaveTextContent('Wolter');
    expect(screen.getAllByText('Non attribué').length).toBe(4);
    expect(screen.getByText('Radutoiu')).toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Équité des astreintes' })).not.toBeInTheDocument();
  });

  it('MAR référent : attribue une vacation, pose un OFF, voit l’équité', async () => {
    const appels = simulerApi({
      ...routes(),
      'POST /api/planning/mar/vacations': ok({ donnees }),
      'PUT /api/planning/mar/off': ok({ donnees }),
    });
    const u = userEvent.setup();
    monter(<VacationsMar moi={marRef} date={MARDI} onDate={() => {}} />);
    const menu = await screen.findByRole('combobox', { name: 'Astreinte op' });
    await waitFor(() => expect(menu).toBeEnabled());
    await u.selectOptions(menu, 'Landi');
    expect(appels.find((a) => a.cle === 'POST /api/planning/mar/vacations')?.corps).toEqual({
      date: MARDI,
      cle: 'astreinteOp',
      valeur: 'Landi',
    });
    await u.click(screen.getByRole('checkbox', { name: 'Wolter' }));
    await waitFor(() =>
      expect(appels.at(-1)).toEqual({
        cle: 'PUT /api/planning/mar/off',
        corps: { date: MARDI, off: ['Radutoiu', 'Wolter'] },
      }),
    );
    expect(screen.getByRole('checkbox', { name: 'Radutoiu' })).toBeChecked();
    expect(screen.getByRole('heading', { name: 'Équité des astreintes' })).toBeInTheDocument();
    expect(screen.getByRole('rowheader', { name: /Cacheux/ })).toHaveTextContent('♥ Cœur');
  });
});

describe('Conformité : règles MAR de la semaine', () => {
  it('éditeurs MAR et cadres IADE : Cœur absent, week-end incomplet', async () => {
    simulerApi(routes());
    monter(<Conformite date={MARDI} onDate={() => {}} reglesMar />);
    const carte = (
      await screen.findByRole('heading', { name: 'Règles MAR — semaine du 06/03/2028' })
    ).closest('div')!;
    await waitFor(() =>
      expect(within(carte).getByText(/06\/03\/2028 : aucun des deux d'astreinte/)).toBeInTheDocument(),
    );
    expect(within(carte).getByText(/11\/03\/2028 \(week-end\)/)).toBeInTheDocument();
  });

  it('semaine conforme, puis carte absente sans droit', () => {
    simulerApi(routes(DONNEES_VIDES));
    const { unmount } = monter(<Conformite date="2028-03-08" onDate={() => {}} />);
    expect(screen.queryByRole('heading', { name: /Règles MAR/ })).not.toBeInTheDocument();
    unmount();
  });
});

describe('Mon contrat : fiche MAR', () => {
  it('lecteur MAR : sa fiche, jours off du trimestre, sans formulaire de statut', async () => {
    simulerApi(routes());
    monter(<MonContrat moi={lecteurMar} date={MARDI} />);
    expect(screen.getByRole('heading', { name: 'Dr Radutoiu' })).toBeInTheDocument();
    expect(screen.getByText('MAR permanent · 100 %')).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Personne' })).not.toBeInTheDocument();
    expect(await screen.findByText('1 / 15')).toBeInTheDocument();
    expect(screen.getByText('j (reste 14)')).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Statut' })).not.toBeInTheDocument();
  });

  it('MAR référent : modifie statut et quotité', async () => {
    const appels = simulerApi({ ...routes(), 'PUT /api/planning/mar/profils': ok({ donnees }) });
    const u = userEvent.setup();
    monter(<MonContrat moi={marRef} date={MARDI} />);
    expect(screen.getByRole('heading', { name: 'Dr Bianca' })).toBeInTheDocument();
    expect(screen.getByText(/temps partiel/)).toBeInTheDocument();
    const statut = screen.getByRole('combobox', { name: 'Statut' });
    await waitFor(() => expect(statut).toBeEnabled());
    await u.selectOptions(statut, 'permanent');
    expect(appels.find((a) => a.cle === 'PUT /api/planning/mar/profils')?.corps).toEqual({
      name: 'Bianca',
      statut: 'permanent',
      quotite: 70,
    });
    const q = screen.getByRole('spinbutton', { name: 'Quotité (%)' });
    await u.clear(q);
    await u.type(q, '80');
    await u.tab();
    await waitFor(() =>
      expect(appels.at(-1)?.corps).toEqual({ name: 'Bianca', statut: 'assistant', quotite: 80 }),
    );
    await u.selectOptions(screen.getByRole('combobox', { name: 'Personne' }), 'mar:MAR Remplaçant');
    expect(screen.getByText(/vacations ponctuelles/)).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Statut' })).not.toBeInTheDocument();
  });
});

describe('Équipe MAR et Planning global', () => {
  it('statuts saisis par le référent, habilitation Cœur', async () => {
    simulerApi(routes({ ...donnees, marProfils: { Landi: { statut: 'assistant', quotite: 80 } } }));
    monter(<EquipeMar />);
    const landi = await screen.findByRole('row', { name: /Landi/ });
    await waitFor(() => expect(landi).toHaveTextContent('Assistant'));
    expect(landi).toHaveTextContent('80 %');
    expect(screen.getByRole('row', { name: /Bianca/ })).toHaveTextContent('70 %');
    expect(screen.getByRole('row', { name: /Cacheux/ })).toHaveTextContent('♥ habilité');
  });

  it('vacations modifiables dans le Planning global pour les éditeurs MAR', async () => {
    simulerApi(routes());
    monter(<VueGlobale date={MARDI} onDate={() => {}} editionMar />);
    const menu = await screen.findByRole('combobox', { name: 'CS journée — 07/03/2028' });
    await waitFor(() => expect(menu).toHaveValue('Landi'));
  });
});
