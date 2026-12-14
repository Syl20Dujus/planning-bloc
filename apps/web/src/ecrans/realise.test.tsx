/** Onglet « Réalisé » (étape 8d) : tableur 2026 semaine par semaine, absences pour les cadres, bilan. */
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DONNEES_VIDES, REEL_VIDE, type DonneesReel } from '@planning/domain';
import { FournisseurPlanning } from '../planning';
import { moiFictif, simulerApi } from '../test-outils';
import { Realise } from './Realise';

const ok = (corps: unknown) => ({ statut: 200, corps });
const reel: DonneesReel = {
  ...REEL_VIDE,
  reelJours: {
    '2026-03-02': { p: 0, r: [[1, 'Bassil — S1', 2, 'Iade A']], x: { CA: ['Iade C'] } },
    '2026-03-03': { p: 0, r: [[1, 'Berges — S3', 1, 'MAR 1']] },
  },
  colonnes: { '0': ['Jour', 'Salle 1'] },
  bilanChirurgiens: [['BASSIL', 40, 4, 1]],
};
const cadre = moiFictif({ id: 1, nom: 'Cadre', mode: 'editeur_iade1' });
const bloc = moiFictif({ id: 2, nom: 'Bloc', categorie: 'bloc', mode: 'editeur_bloc' });
const monter = (moi = cadre, r: DonneesReel = reel) => {
  simulerApi({ 'GET /api/planning': ok({ donnees: DONNEES_VIDES }), 'GET /api/reel': ok({ reel: r }) });
  return render(
    <FournisseurPlanning>
      <Realise moi={moi} aujourdhui="2026-03-04" />
    </FournisseurPlanning>,
  );
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Réalisé', () => {
  it('semaine du tableur, créneau non tenu, absences, navigation, bilan', async () => {
    const u = userEvent.setup();
    monter();
    const tableau = await screen.findByRole('table', { name: 'Semaine du 2 mars 2026' });
    expect(
      within(tableau)
        .getAllByRole('columnheader')
        .map((c) => c.textContent),
    ).toEqual(['Jour', 'Salle 1', 'Absences IADE']);
    expect(within(tableau).getByText('(non tenu)')).toBeInTheDocument();
    expect(within(tableau).getByText('(en partie non tenu)')).toBeInTheDocument();
    expect(within(tableau).getByText('Congé')).toBeInTheDocument();
    const bilan = screen.getByRole('table', { name: 'Créneaux non tenus par les chirurgiens en 2026' });
    expect(within(bilan).getByRole('rowheader', { name: 'Ensemble' })).toBeInTheDocument();
    expect(bilan).toHaveTextContent('Bassil');

    await u.click(screen.getByRole('button', { name: 'Semaine suivante' }));
    expect(screen.getByRole('heading', { name: 'Semaine du 9 mars 2026' })).toBeInTheDocument();
    expect(screen.getByText('Aucune donnée pour cette semaine.')).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Semaine précédente' }));
    expect(await screen.findByRole('table', { name: 'Semaine du 2 mars 2026' })).toBeInTheDocument();
  });

  it('sans absences pour le bloc ; bilan non chargé annoncé', async () => {
    monter(bloc, { ...reel, bilanChirurgiens: [] });
    const tableau = await screen.findByRole('table', { name: 'Semaine du 2 mars 2026' });
    expect(within(tableau).queryByRole('columnheader', { name: 'Absences IADE' })).not.toBeInTheDocument();
    expect(screen.getByText(/Bilan non chargé/)).toBeInTheDocument();
  });
});
