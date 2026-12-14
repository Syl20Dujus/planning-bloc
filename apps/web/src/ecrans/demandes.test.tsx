/** Écrans de l'étape 6a : Demandes, Échanges, Souhaits (données servies par l'API simulée). */
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DONNEES_VIDES,
  ETAT_VIDE,
  IADE_TEAM,
  creerPlanning,
  deposerDemande,
  isoShift,
  type DemandeAbsence,
  type DonneesPlanning,
} from '@planning/domain';
import { FournisseurPlanning } from '../planning';
import { moiFictif, simulerApi } from '../test-outils';
import { Demandes } from './Demandes';
import { Echanges } from './Echanges';
import { Souhaits } from './Souhaits';

const ok = (donnees: DonneesPlanning) => ({ statut: 200, corps: { donnees } });
const avecDonnees = (ui: React.ReactNode) => render(<FournisseurPlanning>{ui}</FournisseurPlanning>);
const lecteur = moiFictif();
const cadre = moiFictif({ id: 2, nom: 'Cadre', mode: 'editeur_iade1', modeLibelle: 'Éditeur Cadre IADE 1' });
const bloc = moiFictif({ id: 3, nom: 'Bloc', categorie: 'bloc', mode: 'lecteur_bloc' });
const marRef = moiFictif({ id: 4, nom: 'Ref', categorie: 'mar', mode: 'editeur_mar' });
const conge: DemandeAbsence = {
  id: 1,
  role: 'iade',
  name: 'Sylvain',
  type: 'Congé annuel',
  debut: '2027-03-01',
  fin: '2027-03-05',
  status: 'en attente',
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Demandes', () => {
  it('un lecteur dépose pour lui-même, avec l’aperçu des congés payés', async () => {
    const apres = {
      ...DONNEES_VIDES,
      leaveRequests: deposerDemande([], { ...conge, name: 'Sylvain' }).leaveRequests,
    };
    const appels = simulerApi({ 'GET /api/planning': ok(DONNEES_VIDES), 'POST /api/demandes': ok(apres) });
    const u = userEvent.setup();
    avecDonnees(<Demandes moi={lecteur} date="2027-03-01" onDate={() => {}} aujourdhui="2027-02-01" />);
    expect(screen.getByText('Sylvain', { selector: 'strong' })).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Personne' })).not.toBeInTheDocument();
    await u.type(screen.getByLabelText('Du'), '2027-03-01');
    await u.type(screen.getByLabelText('Au'), '2027-03-05');
    expect(screen.getByRole('status')).toHaveTextContent(
      /jour\(s\) ouvré\(s\) décompté\(s\) \(repos fixe de Sylvain exclus\)/,
    );
    const envoyer = screen.getByRole('button', { name: 'Envoyer la demande' });
    await waitFor(() => expect(envoyer).toBeEnabled());
    await u.click(envoyer);
    expect(appels.at(-1)).toEqual({
      cle: 'POST /api/demandes',
      corps: { role: 'iade', name: 'Sylvain', type: 'Congé annuel', debut: '2027-03-01', fin: '2027-03-05' },
    });
    expect(await screen.findByRole('button', { name: 'Retirer ma demande' })).toBeInTheDocument();
    expect(
      screen.getByText('Seuls les éditeurs Cadre IADE 1/2 peuvent valider les demandes IADE.'),
    ).toBeInTheDocument();
  });

  it('heures demandées pour une récupération, aide des types, calendrier', async () => {
    simulerApi({
      'GET /api/planning': ok({ ...DONNEES_VIDES, leaveRequests: [{ ...conge, status: 'validé' }] }),
    });
    const onDate = vi.fn();
    const u = userEvent.setup();
    avecDonnees(<Demandes moi={lecteur} date="2027-03-01" onDate={onDate} aujourdhui="2027-02-01" />);
    await u.selectOptions(screen.getByLabelText('Type de demande'), 'Récupération heures supplémentaires');
    expect(screen.getByLabelText('Heures à récupérer (heures majorées)')).toBeRequired();
    await u.selectOptions(screen.getByLabelText('Type de demande'), 'Capitalisation heures en plus');
    expect(screen.getByText(/capitaliser sur son compteur/)).toBeInTheDocument();
    await u.selectOptions(screen.getByLabelText('Type de demande'), 'Congé événement familial');
    expect(screen.getByText(/CCN 1147/)).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: '02/03/2027 — 1 absence(s)' })).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: '10/03/2027' }));
    expect(onDate).toHaveBeenCalledWith('2027-03-10');
    expect(screen.getByText('Historique IADE (1)')).toBeInTheDocument();
  });

  it('l’éditeur choisit la personne, voit l’impact et valide malgré les postes sans IADE', async () => {
    const toutes: DemandeAbsence[] = IADE_TEAM.map((p, i) => ({
      ...conge,
      id: i + 1,
      name: p.name,
      debut: '2027-03-08',
      fin: '2027-03-12',
      status: i === 0 ? 'en attente' : 'validé',
    }));
    const appels = simulerApi({
      'GET /api/planning': ok({ ...DONNEES_VIDES, leaveRequests: toutes }),
      'POST /api/demandes/1/decision': ok({ ...DONNEES_VIDES, leaveRequests: toutes.map((r) => ({ ...r, status: 'validé' as const })) }), // prettier-ignore
    });
    const u = userEvent.setup();
    avecDonnees(<Demandes moi={cadre} date="2027-03-08" onDate={() => {}} aujourdhui="2027-02-01" />);
    expect(screen.getByRole('combobox', { name: 'Personne' })).toBeInTheDocument();
    const valider = await screen.findByRole('button', { name: /^Valider malgré \d+ postes? sans IADE$/ });
    expect(screen.getByText(/Cette absence laisserait \d+ postes? sans IADE/)).toBeInTheDocument();
    await waitFor(() => expect(valider).toBeEnabled());
    await u.click(valider);
    expect(appels.at(-1)).toEqual({
      cle: 'POST /api/demandes/1/decision',
      corps: { decision: 'validé', forcer: true },
    });
    await waitFor(() => expect(screen.getByText('Aucune demande en attente.', { selector: '#titre-dem-iade ~ p' })).toBeInTheDocument()); // prettier-ignore
  });

  it('refus d’une demande MAR par le référent ; cadre de bloc sans formulaire', async () => {
    const mar: DemandeAbsence = { id: 2, role: 'mar', name: 'Wolter', type: 'Jour off', debut: '2027-03-02', fin: '2027-03-03', status: 'en attente' }; // prettier-ignore
    const appels = simulerApi({
      'GET /api/planning': ok({ ...DONNEES_VIDES, leaveRequests: [mar] }),
      'POST /api/demandes/2/decision': ok({
        ...DONNEES_VIDES,
        leaveRequests: [{ ...mar, status: 'refusé' }],
      }),
    });
    const u = userEvent.setup();
    const { unmount } = avecDonnees(<Demandes moi={marRef} date="2027-03-08" onDate={() => {}} aujourdhui="2027-02-01" />); // prettier-ignore
    expect(await screen.findByText(/02\/03\/2027 → 03\/03\/2027 · 2 jour\(s\)/)).toBeInTheDocument();
    const refuser = screen.getByRole('button', { name: 'Refuser' });
    await waitFor(() => expect(refuser).toBeEnabled());
    await u.click(refuser);
    expect(appels.at(-1)!.corps).toEqual({ decision: 'refusé', forcer: false });
    unmount();
    simulerApi({ 'GET /api/planning': ok(DONNEES_VIDES) });
    avecDonnees(<Demandes moi={bloc} date="2027-03-08" onDate={() => {}} aujourdhui="2027-02-01" />);
    expect(screen.getByText(/Les cadres de bloc consultent les demandes/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Envoyer la demande' })).not.toBeInTheDocument();
  });
});

describe('Échanges', () => {
  it('aperçu contrôlé par le métier, puis dépôt', async () => {
    const P = creerPlanning(ETAT_VIDE);
    let jour = '2027-03-01';
    while (!(P.iadeScheduledCode('Sylvain', jour) && P.iadeScheduledCode('Alex', jour)))
      jour = isoShift(jour, 1);
    const appels = simulerApi({
      'GET /api/planning': ok(DONNEES_VIDES),
      'POST /api/echanges': ok(DONNEES_VIDES),
    });
    const u = userEvent.setup();
    avecDonnees(<Echanges moi={lecteur} />);
    await u.type(screen.getByLabelText('Le'), jour);
    await u.selectOptions(screen.getByLabelText('Avec'), 'Alex');
    await u.type(screen.getByLabelText('Son jour'), jour);
    // créneaux préremplis avec les horaires prévus
    expect(screen.getByLabelText('Mon créneau')).toHaveValue(P.iadeScheduledCode('Sylvain', jour));
    const memes = P.iadeScheduledCode('Sylvain', jour) === P.iadeScheduledCode('Alex', jour);
    expect(screen.getByRole('status')).toHaveTextContent(
      memes ? 'Même jour et même créneau' : /Après l’échange : Le .*, Alex prend le créneau/,
    );
    await u.selectOptions(screen.getByLabelText('Mon créneau'), '11H45');
    if (P.iadeScheduledCode('Sylvain', jour) !== '11H45')
      expect(screen.getByRole('status')).toHaveTextContent('est prévu(e) en');
    await u.selectOptions(screen.getByLabelText('Mon créneau'), P.iadeScheduledCode('Sylvain', jour)!);
    if (!memes) {
      const bouton = screen.getByRole('button', { name: 'Proposer l’échange' });
      await waitFor(() => expect(bouton).toBeEnabled());
      await u.click(bouton);
      expect(appels.at(-1)!.corps).toMatchObject({
        from: 'Sylvain',
        to: 'Alex',
        dateFrom: jour,
        dateTo: jour,
      });
    }
  });

  it('liste de la profession, validation par l’éditeur ; cadre de bloc sans accès', async () => {
    const x = { id: 1, role: 'iade' as const, status: 'en attente' as const, from: 'Carol', to: 'Alex', dateFrom: '2027-01-18', codeFrom: '18H', dateTo: '2027-01-19', codeTo: '16H', motif: 'famille' }; // prettier-ignore
    const libre = {
      id: 2,
      role: 'iade' as const,
      status: 'validé' as const,
      title: 'Ancien échange',
      detail: 'libre',
    };
    const mar = { ...x, id: 3, role: 'mar' as const, codeFrom: 'salle', codeTo: 'salle' };
    const appels = simulerApi({
      'GET /api/planning': ok({ ...DONNEES_VIDES, exchanges: [x, libre, mar] }),
      'POST /api/echanges/1/decision': ok({
        ...DONNEES_VIDES,
        exchanges: [{ ...x, status: 'validé' }, libre, mar],
      }),
    });
    const u = userEvent.setup();
    const { unmount } = avecDonnees(<Echanges moi={cadre} />);
    expect(await screen.findByRole('heading', { name: '⇄ Carol ⇄ Alex' })).toBeInTheDocument();
    expect(screen.getByText('Motif : famille')).toBeInTheDocument();
    expect(
      screen.getByText(/Alex prend le créneau « 18H .* du lundi 18 janvier à la place de Carol/),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '⇄ Ancien échange' })).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 4 })).toHaveLength(2);
    const valider = within(screen.getAllByRole('listitem')[0]!).getByRole('button', { name: 'Valider' });
    await waitFor(() => expect(valider).toBeEnabled());
    await u.click(valider);
    expect(appels.at(-1)).toEqual({ cle: 'POST /api/echanges/1/decision', corps: { decision: 'validé' } });
    unmount();
    simulerApi({ 'GET /api/planning': ok(DONNEES_VIDES) });
    avecDonnees(<Echanges moi={bloc} />);
    expect(screen.getByText(/n’a pas accès au détail des demandes d’échange/)).toBeInTheDocument();
  });

  it('bourse : réponse du collègue, offre ouverte, retrait ; le cadre attend l’accord', async () => {
    const base = {
      role: 'iade' as const,
      status: 'en attente' as const,
      dateFrom: '2027-01-18',
      codeFrom: '18H',
    };
    const aMoi = { ...base, id: 1, from: 'Alex', to: 'Sylvain', dateTo: '2027-01-18', codeTo: '14H', accord: 'attendu' as const }; // prettier-ignore
    const offre = { ...base, id: 2, from: 'Alex', ouvert: true, accord: 'attendu' as const };
    const mienne = { ...aMoi, id: 3, from: 'Sylvain', to: 'Carol' };
    const donnees = { ...DONNEES_VIDES, exchanges: [aMoi, offre, mienne] };
    const P = creerPlanning(ETAT_VIDE);
    let jour = '2027-03-01';
    while (!P.iadeScheduledCode('Sylvain', jour)) jour = isoShift(jour, 1);
    const appels = simulerApi({
      'GET /api/planning': ok(donnees),
      'POST /api/echanges/1/reponse': ok(donnees),
      'DELETE /api/echanges/3': ok(donnees),
      'POST /api/echanges': ok(donnees),
    });
    const u = userEvent.setup();
    const { unmount } = avecDonnees(<Echanges moi={lecteur} />);
    expect(await screen.findByRole('heading', { name: 'Proposés à moi' })).toBeInTheDocument();
    const accepter = screen.getByRole('button', { name: 'J’accepte' });
    await waitFor(() => expect(accepter).toBeEnabled());
    await u.click(accepter);
    expect(appels.at(-1)).toEqual({ cle: 'POST /api/echanges/1/reponse', corps: { accepte: true } });
    // offre ouverte d'Alex : Sylvain peut la reprendre en donnant un de ses jours
    expect(screen.getByRole('heading', { name: '⇄ Alex → offre ouverte' })).toBeInTheDocument();
    expect(screen.getByText('Offre ouverte : en attente d’un collègue')).toBeInTheDocument();
    const reprise = screen.getByRole('form', { name: 'Reprendre l’offre de Alex' });
    expect(within(reprise).getByRole('button', { name: 'Reprendre' })).toBeDisabled();
    // ma proposition : en attente de l'accord de Carol, je peux la retirer
    expect(screen.getByText('En attente de l’accord de Carol')).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Retirer' }));
    expect(appels.at(-1)).toEqual({ cle: 'DELETE /api/echanges/3', corps: undefined });
    // publier une offre ouverte
    await u.click(screen.getByLabelText(/Toute l’équipe/));
    expect(screen.queryByLabelText('Avec')).not.toBeInTheDocument();
    await u.type(screen.getByLabelText('Le'), jour);
    expect(screen.getAllByRole('status').at(-1)).toHaveTextContent('Offre visible par toute l’équipe');
    await u.click(screen.getByRole('button', { name: 'Publier l’offre' }));
    expect(appels.at(-1)!.corps).toMatchObject({ ouvert: true, from: 'Sylvain', dateFrom: jour });
    unmount();
    // le cadre ne peut valider qu'après l'accord
    simulerApi({ 'GET /api/planning': ok(donnees) });
    avecDonnees(<Echanges moi={cadre} />);
    const carte = (await screen.findByRole('heading', { name: '⇄ Sylvain ⇄ Carol' })).closest('li')!;
    expect(within(carte).getByRole('button', { name: 'Valider' })).toBeDisabled();
  });
});

describe('Souhaits', () => {
  const cfg = { mois: '2027-01', deadline: '2026-12-15', max: 3 };
  it('recueil ouvert : dépôt du lecteur, pas de paramètres', async () => {
    const appels = simulerApi({
      'GET /api/planning': ok({ ...DONNEES_VIDES, souhaitsCfg: cfg }),
      'POST /api/souhaits': ok({ ...DONNEES_VIDES, souhaitsCfg: cfg, souhaits: [{ id: 1, role: 'iade', name: 'Sylvain', date: '2027-01-12', type: 'Repos souhaité', status: 'en attente', comment: '' }] }), // prettier-ignore
    });
    const u = userEvent.setup();
    avecDonnees(<Souhaits moi={lecteur} aujourdhui="2026-12-10" />);
    expect(await screen.findByRole('heading', { name: 'Planning de janvier 2027' })).toBeInTheDocument();
    expect(screen.getByText(/5 jour\(s\) restant\(s\)/)).toBeInTheDocument();
    expect(screen.queryByText('Paramètres du recueil')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Date')).toHaveAttribute('max', '2027-01-31');
    await u.type(screen.getByLabelText('Date'), '2027-01-12');
    const bouton = screen.getByRole('button', { name: 'Déposer le souhait' });
    await waitFor(() => expect(bouton).toBeEnabled());
    await u.click(bouton);
    expect(appels.at(-1)!.corps).toEqual({
      name: 'Sylvain',
      date: '2027-01-12',
      type: 'Repos souhaité',
      comment: '',
    });
    expect(await screen.findByRole('heading', { name: 'Sylvain · 1/3' })).toBeInTheDocument();
  });

  it('recueil clôturé ; l’éditeur règle les paramètres et décide', async () => {
    const sh = { id: 4, role: 'iade' as const, name: 'Carol', date: '2027-01-13', type: 'Repos souhaité', status: 'en attente' as const, comment: 'mariage' }; // prettier-ignore
    const appels = simulerApi({
      'GET /api/planning': ok({ ...DONNEES_VIDES, souhaitsCfg: cfg, souhaits: [sh] }),
      'PUT /api/souhaits/config': ok({ ...DONNEES_VIDES, souhaitsCfg: { ...cfg, max: 4 }, souhaits: [sh] }),
      'POST /api/souhaits/4/decision': ok({ ...DONNEES_VIDES, souhaitsCfg: cfg, souhaits: [{ ...sh, status: 'accepté' }] }), // prettier-ignore
    });
    const u = userEvent.setup();
    avecDonnees(<Souhaits moi={cadre} aujourdhui="2026-12-20" />);
    expect(screen.getByText('Recueil clôturé')).toBeInTheDocument();
    expect(await screen.findByText(/mercredi 13 janvier · mariage/)).toBeInTheDocument();
    const max = screen.getByLabelText('Maximum par personne');
    await waitFor(() => expect(max).toBeEnabled());
    await u.clear(max);
    await u.type(max, '4');
    await waitFor(() => expect(appels.some((a) => a.cle === 'PUT /api/souhaits/config')).toBe(true));
    const accepter = screen.getByRole('button', { name: 'Accepter' });
    await waitFor(() => expect(accepter).toBeEnabled());
    await u.click(accepter);
    expect(appels.at(-1)).toEqual({ cle: 'POST /api/souhaits/4/decision', corps: { decision: 'accepté' } });
    expect(await screen.findByText('accepté')).toBeInTheDocument();
  });
});
