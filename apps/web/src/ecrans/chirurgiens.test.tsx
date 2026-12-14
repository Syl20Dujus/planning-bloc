/** Onglet « Équipe chirurgicale » (étape 8b) : congés et spécialités (API simulée). */
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DONNEES_VIDES, type DonneesPlanning } from '@planning/domain';
import { FournisseurPlanning } from '../planning';
import { simulerApi } from '../test-outils';
import { Chirurgiens } from './Chirurgiens';

const ok = (corps: unknown) => ({ statut: 200, corps });
const conge = { id: '1', name: 'Bassil', debut: '2028-03-06', fin: '2028-03-10' };
const avecConge: DonneesPlanning = { ...DONNEES_VIDES, chirVacances: [conge] };
const monter = () =>
  render(
    <FournisseurPlanning>
      <Chirurgiens aujourdhui="2028-03-01" />
    </FournisseurPlanning>,
  );

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Équipe chirurgicale', () => {
  it('congé posé puis rouvert, spécialité changée', async () => {
    const appels = simulerApi({
      'GET /api/planning': ok({ donnees: DONNEES_VIDES }),
      'POST /api/planning/chirurgiens/conges': ok({ donnees: avecConge }),
      'DELETE /api/planning/chirurgiens/conges/1': ok({ donnees: DONNEES_VIDES }),
      'PUT /api/planning/chirurgiens/specialite': ok({
        donnees: { ...DONNEES_VIDES, specialitesChir: { Bassil: 'ortho' } },
      }),
    });
    const u = userEvent.setup();
    monter();
    expect(await screen.findByText('Aucun congé de chirurgien enregistré.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Gynéco' })).toBeInTheDocument();

    await u.selectOptions(screen.getByLabelText('Chirurgien'), 'Bassil');
    await u.clear(screen.getByLabelText('Du'));
    await u.type(screen.getByLabelText('Du'), '2028-03-06');
    await u.clear(screen.getByLabelText('Au'));
    await u.type(screen.getByLabelText('Au'), '2028-03-10');
    await u.click(screen.getByRole('button', { name: 'Fermer ses créneaux' }));
    expect(appels.find((a) => a.cle === 'POST /api/planning/chirurgiens/conges')?.corps).toEqual({
      name: 'Bassil',
      debut: '2028-03-06',
      fin: '2028-03-10',
    });
    const liste = await screen.findByRole('list', { name: 'Congés des chirurgiens' });
    expect(liste).toHaveTextContent('Dr Bassil — 06/03/2028 → 10/03/2028');
    await u.click(within(liste).getByRole('button', { name: 'Réouvrir ses créneaux (Dr Bassil)' }));
    expect(await screen.findByText('Aucun congé de chirurgien enregistré.')).toBeInTheDocument();

    await u.selectOptions(screen.getByRole('combobox', { name: 'Spécialité de Dr Bassil' }), 'ortho');
    expect(appels.find((a) => a.cle === 'PUT /api/planning/chirurgiens/specialite')?.corps).toEqual({
      name: 'Bassil',
      specialite: 'ortho',
    });
    // Bassil passe sous Orthopédie
    const ortho = await screen.findByRole('heading', { name: 'Orthopédie' });
    expect(ortho.parentElement).toHaveTextContent('Dr Bassil');
  });

  it('refus du serveur affiché', async () => {
    simulerApi({
      'GET /api/planning': ok({ donnees: DONNEES_VIDES }),
      'POST /api/planning/chirurgiens/conges': {
        statut: 400,
        corps: { erreur: 'La fin du congé précède son début.' },
      },
    });
    const u = userEvent.setup();
    monter();
    await u.click(await screen.findByRole('button', { name: 'Fermer ses créneaux' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('La fin du congé précède son début.');
  });
});
