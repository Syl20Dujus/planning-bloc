/** Écrans d'édition (étape 5b) : données servies par l'API, menus d'affectation, programmation, gabarit, suivi. */
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DONNEES_VIDES,
  affecterCase,
  etatDepuisDonnees,
  modifierCaseGabarit,
  parityFromDate,
  parseIsoDate,
  programmer,
  type DonneesPlanning,
  type IsoDate,
} from '@planning/domain';
import { FournisseurPlanning } from '../planning';
import { simulerApi } from '../test-outils';
import { Conformite } from './Conformite';
import { Competences, EquipeIade } from './Equipes';
import { PlanningTypes } from './PlanningTypes';
import { Programmation } from './Programmation';
import { Salles } from './Salles';
import { VueEnsemble } from './VueEnsemble';

const LUNDI: IsoDate = '2026-12-07';
const PARITE = parityFromDate(parseIsoDate(LUNDI));
const ok = (donnees: DonneesPlanning) => ({ statut: 200, corps: { donnees } });
const avecDonnees = (ui: React.ReactNode) => render(<FournisseurPlanning>{ui}</FournisseurPlanning>);
const carte = (nom: string) =>
  screen.getAllByRole('listitem').find((c) => within(c).queryByRole('heading', { name: nom }))!;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Salles (éditeur)', () => {
  it('le chirurgien choisi est envoyé au serveur et l’écran suit sa réponse', async () => {
    const apres = { ...DONNEES_VIDES, overrides: affecterCase(etatDepuisDonnees(DONNEES_VIDES), { iso: LUNDI, demi: 'matin', roomId: 's1', champ: 'chir', valeur: 'Bassil' }).overrides }; // prettier-ignore
    const appels = simulerApi({
      'GET /api/planning': ok(DONNEES_VIDES),
      'POST /api/planning/affectations': ok(apres),
    });
    const u = userEvent.setup();
    avecDonnees(<Salles secteur="bloc" date={LUNDI} onDate={() => {}} editeur />);
    const menu = within(carte('Salle 1')).getByRole('combobox', { name: 'Chirurgien — Salle 1' });
    await waitFor(() => expect(menu).toBeEnabled());
    await u.selectOptions(menu, 'Bassil');
    expect(appels.at(-1)).toEqual({
      cle: 'POST /api/planning/affectations',
      corps: { iso: LUNDI, demi: 'matin', roomId: 's1', champ: 'chir', valeur: 'Bassil' },
    });
    await waitFor(() => expect(menu).toHaveValue('Bassil'));
    // menu du personnel : repères génériques et prénoms
    const perso = within(carte('Salle 1')).getByRole('combobox', { name: /^(IADE|MAR) — Salle 1$/ });
    expect(within(perso).getAllByRole('option').length).toBeGreaterThan(5);
  });

  it('refus du serveur : message d’erreur ; lecteur : pas de menus', async () => {
    simulerApi({
      'GET /api/planning': ok(DONNEES_VIDES),
      'POST /api/planning/affectations': {
        statut: 409,
        corps: { erreur: 'Case du planning réel : lecture seule' },
      },
    });
    const u = userEvent.setup();
    const { unmount } = avecDonnees(<Salles secteur="bloc" date={LUNDI} onDate={() => {}} editeur />);
    const menu = within(carte('Salle 2')).getByRole('combobox', { name: 'Chirurgien — Salle 2' });
    await waitFor(() => expect(menu).toBeEnabled());
    await u.selectOptions(menu, 'Bassil');
    expect(await screen.findByRole('alert')).toHaveTextContent('lecture seule');
    unmount();
    avecDonnees(<Salles secteur="bloc" date={LUNDI} onDate={() => {}} />);
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  });

  it('poste à pourvoir : remplaçants compatibles proposés', async () => {
    const vide = modifierCaseGabarit({}, { parity: PARITE, day: 'lundi', demi: 'matin', roomId: 's1' }, { type: 'personnel', valeur: '' }).cases; // prettier-ignore
    const appels = simulerApi({
      'GET /api/planning': ok({ ...DONNEES_VIDES, casesGabarit: vide }),
      'POST /api/planning/affectations': ok({ ...DONNEES_VIDES, casesGabarit: vide }),
    });
    const u = userEvent.setup();
    avecDonnees(<Salles secteur="bloc" date={LUNDI} onDate={() => {}} editeur />);
    const groupe = await screen.findByRole('group', { name: 'Remplaçants compatibles — Salle 1' });
    expect(within(carte('Salle 1')).getByText('IADE à attribuer')).toBeInTheDocument();
    const premier = within(groupe).getAllByRole('button')[0]!;
    await waitFor(() => expect(premier).toBeEnabled());
    await u.click(premier);
    expect(appels.at(-1)!.corps).toMatchObject({ roomId: 's1', champ: 'staff', valeur: premier.textContent });
  });

  it('chargement impossible : message, menus désactivés', async () => {
    simulerApi({ 'GET /api/planning': { statut: 500, corps: { erreur: 'Erreur interne' } } });
    avecDonnees(<Salles secteur="bloc" date={LUNDI} onDate={() => {}} editeur />);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Planning enregistré indisponible : Erreur interne',
    );
    expect(within(carte('Salle 1')).getByRole('combobox', { name: 'Chirurgien — Salle 1' })).toBeDisabled();
  });
});

describe('Programmation', () => {
  it('ajout puis suppression d’une modification', async () => {
    const p = { roomId: 's1', weekday: 'lundi' as const, demi: 'matin' as const, parity: 'impaire' as const, effectiveFrom: LUNDI, chir: 'Dr Nouveau', staff: 'IADE 3' }; // prettier-ignore
    const apres = { ...DONNEES_VIDES, overrides: programmer([], p).overrides };
    const appels = simulerApi({
      'GET /api/planning': ok(DONNEES_VIDES),
      'POST /api/planning/modifications': ok(apres),
      'DELETE /api/planning/modifications/1': ok(DONNEES_VIDES),
    });
    const u = userEvent.setup();
    avecDonnees(<Programmation date={LUNDI} />);
    expect(screen.getByText('Aucune modification active pour le moment.')).toBeInTheDocument();
    await u.type(screen.getByLabelText('Chirurgien / médecin'), 'Dr Nouveau');
    await u.type(screen.getByLabelText('Personnel affecté'), 'IADE 3');
    await u.selectOptions(screen.getByLabelText('Secteur'), 'crori');
    await u.selectOptions(screen.getByLabelText('Secteur'), 'bloc');
    const bouton = screen.getByRole('button', { name: 'Appliquer à partir de cette date' });
    await waitFor(() => expect(bouton).toBeEnabled());
    await u.click(bouton);
    expect(appels.at(-1)).toEqual({ cle: 'POST /api/planning/modifications', corps: p });
    expect(await screen.findByText(/chaque semaine impaire à partir du 07\/12\/2026/)).toBeInTheDocument();
    expect(screen.getByLabelText('Chirurgien / médecin')).toHaveValue('');
    await u.click(screen.getByRole('button', { name: 'Supprimer cette modification' }));
    expect(await screen.findByText('Aucune modification active pour le moment.')).toBeInTheDocument();
  });

  it('correction du jour (répartition automatique) et refus', async () => {
    simulerApi({
      'GET /api/planning': ok({
        ...DONNEES_VIDES,
        overrides: [{ id: 'a', once: true, manual: true, sector: null, roomId: 's3', weekday: 'mardi', demi: 'matin', parity: 'impaire', effectiveFrom: '2027-01-05', chir: 'Berges', staff: 'Nadia', staffType: 'iade' }], // prettier-ignore
        casesGabarit: {},
      }),
      'POST /api/planning/modifications': { statut: 400, corps: { erreur: 'Données invalides' } },
    });
    const u = userEvent.setup();
    avecDonnees(<Programmation date={LUNDI} />);
    expect(await screen.findByText(/Le 05\/01\/2027 uniquement/)).toBeInTheDocument();
    await u.type(screen.getByLabelText('Chirurgien / médecin'), 'X');
    await u.click(screen.getByRole('button', { name: 'Appliquer à partir de cette date' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Données invalides');
    expect(screen.getByLabelText('Chirurgien / médecin')).toHaveValue('X');
  });
});

describe('Planning types', () => {
  it('chirurgien, personnel et bascule envoyés au serveur', async () => {
    const pos = {
      parity: 'impaire' as const,
      day: 'lundi' as const,
      demi: 'matin' as const,
      roomId: 's1' as const,
    };
    const bascule = modifierCaseGabarit({}, pos, { type: 'basculer' }).cases;
    const appels = simulerApi({
      'GET /api/planning': ok(DONNEES_VIDES),
      'POST /api/planning/gabarit': (corps) =>
        ok((corps as { action: { type: string } }).action.type === 'basculer' ? { ...DONNEES_VIDES, casesGabarit: bascule } : DONNEES_VIDES), // prettier-ignore
    });
    const u = userEvent.setup();
    avecDonnees(<PlanningTypes />);
    const s1 = carte('Salle 1');
    const chir = within(s1).getByRole('combobox', { name: 'Chirurgien — Salle 1' });
    await waitFor(() => expect(chir).toBeEnabled());
    expect(chir).toHaveValue('Tourné');
    await u.selectOptions(chir, 'Salle fermée');
    expect(appels.at(-1)).toEqual({
      cle: 'POST /api/planning/gabarit',
      corps: { ...pos, action: { type: 'chir', valeur: 'Salle fermée' } },
    });
    await u.selectOptions(within(s1).getByRole('combobox', { name: 'IADE — Salle 1' }), 'IADE 4');
    expect(appels.at(-1)!.corps).toMatchObject({ action: { type: 'personnel', valeur: 'IADE 4' } });
    await u.click(within(carte('Salle 1')).getByRole('button', { name: /^Basculer en MAR/ }));
    expect(appels.at(-1)!.corps).toMatchObject({ action: { type: 'basculer' } });
    expect(
      await within(carte('Salle 1')).findByRole('button', { name: /^Basculer en IADE/ }),
    ).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Semaine paire' }));
    await u.click(screen.getByRole('button', { name: 'Mardi' }));
    await u.click(screen.getByRole('button', { name: 'Après-midi' }));
    await u.click(screen.getByRole('button', { name: 'Coro' }));
    expect(screen.getAllByRole('listitem').length).toBeGreaterThan(0);
    expect(screen.queryByRole('heading', { name: 'Salle 1' })).not.toBeInTheDocument();
  });
});

describe('suivi', () => {
  it('conformité : week-end et jour de semaine', async () => {
    simulerApi({ 'GET /api/planning': ok(DONNEES_VIDES) });
    const { rerender } = avecDonnees(<Conformite date="2026-12-05" onDate={() => {}} />);
    expect(screen.getByText('Week-end — pas de programmation type à vérifier.')).toBeInTheDocument();
    rerender(
      <FournisseurPlanning>
        <Conformite date={LUNDI} onDate={() => {}} />
      </FournisseurPlanning>,
    );
    expect(screen.getByRole('heading', { name: /^Conformité — lundi 7 décembre$/ })).toBeInTheDocument();
    expect(screen.getByText(/IADE nommés/)).toBeInTheDocument();
    expect(screen.getByText(/poste\(s\) IADE pas encore attribué/)).toBeInTheDocument();
  });

  it('conformité : carte de la répartition automatique (cadres IADE)', async () => {
    simulerApi({ 'GET /api/planning': ok(DONNEES_VIDES) });
    const { rerender } = avecDonnees(<Conformite date={LUNDI} onDate={() => {}} repartition />);
    expect(screen.getByRole('heading', { name: 'Répartition automatique des IADE' })).toBeInTheDocument();
    expect(screen.getByText(/Active à partir du 04\/01\/2027/)).toBeInTheDocument();
    rerender(
      <FournisseurPlanning>
        <Conformite date="2027-01-20" onDate={() => {}} repartition />
      </FournisseurPlanning>,
    );
    expect(
      screen.getByRole('heading', { name: 'Répartition automatique des IADE — semaine du 18/01/2027' }),
    ).toBeInTheDocument();
    const tableau = screen.getByRole('table', { name: 'Jours par spécialité et par IADE, T1 2027' });
    expect(within(tableau).getByRole('rowheader', { name: 'Sylvain' })).toBeInTheDocument();
    rerender(
      <FournisseurPlanning>
        <Conformite date="2027-01-20" onDate={() => {}} />
      </FournisseurPlanning>,
    );
    expect(screen.queryByRole('heading', { name: /Répartition automatique/ })).not.toBeInTheDocument();
  });

  it('conformité : ajustement du roulement, bilan calculé à la demande', async () => {
    simulerApi({ 'GET /api/planning': ok(DONNEES_VIDES) });
    const u = userEvent.setup();
    avecDonnees(<Conformite date={LUNDI} onDate={() => {}} repartition />);
    expect(
      screen.getByRole('heading', { name: 'Roulement souple — à partir du 04/01/2027' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('table', { name: 'Bilan 2027' })).not.toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Calculer le bilan 2027 et le besoin de volant' }));
    const bilan = await screen.findByRole('table', { name: 'Bilan 2027' }, { timeout: 5000 });
    expect(within(bilan).getByRole('rowheader', { name: 'Postes sans IADE' })).toBeInTheDocument();
    const volant = screen.getByRole('table', { name: 'Volant de remplacement par mois, 2027' });
    expect(within(volant).getAllByRole('row')).toHaveLength(6);
    expect(screen.getByText(/5 semaines de congés payés de l’équipe/)).toBeInTheDocument();
  });

  it('conformité : salle ouverte sans personnel', async () => {
    const vide = modifierCaseGabarit({}, { parity: PARITE, day: 'lundi', demi: 'matin', roomId: 's1' }, { type: 'personnel', valeur: '' }).cases; // prettier-ignore
    simulerApi({ 'GET /api/planning': ok({ ...DONNEES_VIDES, casesGabarit: vide }) });
    avecDonnees(<Conformite date={LUNDI} onDate={() => {}} />);
    expect(
      await screen.findByText('Manque un IADE en salle Salle 1 sur le créneau matin.'),
    ).toBeInTheDocument();
  });

  it('vue d’ensemble, équipe, compétences', async () => {
    simulerApi({ 'GET /api/planning': ok(DONNEES_VIDES) });
    const { unmount } = avecDonnees(<VueEnsemble date={LUNDI} onDate={() => {}} />);
    expect(screen.getByText('Demandes en attente')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: /^Présence des IADE — lundi 7 décembre$/ }),
    ).toBeInTheDocument();
    unmount();
    const f = avecDonnees(<VueEnsemble date="2026-12-25" onDate={() => {}} />);
    expect(screen.getAllByText(/^Férié/).length).toBeGreaterThan(0);
    f.unmount();
    const e = avecDonnees(<EquipeIade />);
    expect(screen.getByRole('columnheader', { name: 'Contrat / semaine' })).toBeInTheDocument();
    e.unmount();
    const c = avecDonnees(<Competences type="iade" />);
    expect(screen.getByRole('heading', { name: 'Compétences IADE' })).toBeInTheDocument();
    expect(screen.getAllByLabelText('habilité').length).toBeGreaterThan(0);
    c.unmount();
    avecDonnees(<Competences type="mar" />);
    expect(screen.getByRole('columnheader', { name: 'MAR' })).toBeInTheDocument();
  });
});
