/** Écrans de l'étape 6d : exports (agenda, planning du mois, compta), Historique, aide (API simulée). */
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DONNEES_VIDES, PAIE_VIDE } from '@planning/domain';
import { FournisseurPaie } from '../paie';
import { FournisseurPlanning } from '../planning';
import { moiFictif, simulerApi } from '../test-outils';
import { Coquille } from './Coquille';
import { Compta } from './Compta';
import { Historique } from './Historique';
import { MonPlanning } from './MonPlanning';
import { PlanningMois } from './PlanningMois';

const ok = (corps: unknown) => ({ statut: 200, corps });
const lecteur = moiFictif();
const cadre = moiFictif({ id: 2, nom: 'Cadre', mode: 'editeur_iade1', modeLibelle: 'Éditeur Cadre IADE 1' });
const bloc = moiFictif({ id: 3, nom: 'Bloc', categorie: 'bloc', mode: 'editeur_bloc' });

/** Fichiers « téléchargés » : nom et type de chaque Blob passé à un lien. */
let fichiers: { nom: string; type: string; taille: number }[];
beforeEach(() => {
  fichiers = [];
  let dernier: Blob | null = null;
  vi.stubGlobal('URL', {
    ...URL,
    createObjectURL: (b: Blob) => {
      dernier = b;
      return 'blob:test';
    },
    revokeObjectURL: () => undefined,
  });
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    fichiers.push({ nom: this.download, type: dernier!.type, taille: dernier!.size });
  });
  const memoire = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => memoire.get(k) ?? null,
    setItem: (k: string, v: string) => void memoire.set(k, v),
    removeItem: (k: string) => void memoire.delete(k),
    clear: () => memoire.clear(),
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const planning = { 'GET /api/planning': ok({ donnees: DONNEES_VIDES }) };

describe('exports', () => {
  it('Mon planning : agenda .ics et .csv sur 8 semaines', async () => {
    simulerApi(planning);
    const u = userEvent.setup();
    render(
      <FournisseurPlanning>
        <MonPlanning moi={lecteur} date="2028-01-12" aujourdhui="2028-01-12" />
      </FournisseurPlanning>,
    );
    await u.click(screen.getByRole('button', { name: 'Agenda du téléphone (.ics)' }));
    expect(fichiers[0]).toMatchObject({ nom: 'planning-sylvain.ics', type: 'text/calendar;charset=utf-8' });
    expect(
      screen.getByText(/évènement\(s\) exportés sur 8 semaines à partir du 10\/01\/2028/),
    ).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Google / Outlook (.csv)' }));
    expect(fichiers[1]!.nom).toBe('planning-sylvain.csv');
  });

  it('Mon planning : rien à exporter pour une personne hors équipes IADE et MAR', () => {
    simulerApi(planning);
    render(
      <FournisseurPlanning>
        <MonPlanning moi={bloc} date="2028-01-12" aujourdhui="2028-01-12" />
      </FournisseurPlanning>,
    );
    expect(screen.queryByRole('button', { name: /Agenda/ })).not.toBeInTheDocument();
  });

  it('Mon planning : lien d’abonnement créé, copié, remplacé puis supprimé', async () => {
    const jeton = 'a'.repeat(43);
    const appels = simulerApi({
      ...planning,
      'GET /api/agenda/lien': ok({ actif: false }),
      'POST /api/agenda/lien': ok({ jeton, creeLe: '2028-01-12T08:00:00.000Z' }),
      'DELETE /api/agenda/lien': { statut: 204 },
    });
    const u = userEvent.setup();
    render(
      <FournisseurPlanning>
        <MonPlanning moi={lecteur} date="2028-01-12" aujourdhui="2028-01-12" />
      </FournisseurPlanning>,
    );
    const abonnement = await screen.findByRole('region', { name: 'Abonnement (mise à jour automatique)' });
    await u.click(within(abonnement).getByRole('button', { name: 'Créer mon lien d’abonnement' }));
    const champ = await within(abonnement).findByRole('textbox', { name: 'Lien d’abonnement' });
    const url = `${window.location.origin}/api/agenda/${jeton}.ics`;
    expect(champ).toHaveValue(url);
    expect(within(abonnement).getByRole('link', { name: 'Ouvrir dans l’agenda' })).toHaveAttribute(
      'href',
      url.replace(/^https?:/, 'webcal:'),
    );
    await u.click(within(abonnement).getByRole('button', { name: 'Copier le lien' }));
    expect(await navigator.clipboard.readText()).toBe(url);
    expect(within(abonnement).getByText('Lien copié.')).toBeInTheDocument();
    expect(within(abonnement).getByRole('button', { name: 'Remplacer le lien' })).toBeInTheDocument();
    await u.click(within(abonnement).getByRole('button', { name: 'Supprimer le lien' }));
    expect(await within(abonnement).findByText(/Lien supprimé/)).toBeInTheDocument();
    expect(within(abonnement).queryByRole('textbox')).not.toBeInTheDocument();
    expect(appels.map((x) => x.cle).filter((c) => c.includes('agenda'))).toEqual([
      'GET /api/agenda/lien',
      'POST /api/agenda/lien',
      'DELETE /api/agenda/lien',
    ]);
  });

  it('Mon planning : lien d’abonnement déjà actif', async () => {
    simulerApi({
      ...planning,
      'GET /api/agenda/lien': ok({ actif: true, creeLe: '2028-01-02T08:00:00.000Z' }),
    });
    render(
      <FournisseurPlanning>
        <MonPlanning moi={lecteur} date="2028-01-12" aujourdhui="2028-01-12" />
      </FournisseurPlanning>,
    );
    expect(await screen.findByText('Lien actif depuis le 02/01/2028.')).toBeInTheDocument();
  });

  it('Planning du mois : PDF, tableur et planning global (éditeurs)', async () => {
    simulerApi(planning);
    const u = userEvent.setup();
    const { rerender } = render(
      <FournisseurPlanning>
        <PlanningMois
          date="2028-01-12"
          equipeParDefaut="iade"
          editeur={false}
          aujourdhui="2028-01-12"
          onOuvrirJour={() => undefined}
        />
      </FournisseurPlanning>,
    );
    expect(screen.queryByRole('button', { name: /Planning global/ })).not.toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'PDF (A4 paysage)' }));
    await u.click(screen.getByRole('button', { name: 'Tableur (.xlsx)' }));
    expect(fichiers.map((f) => [f.nom, f.type])).toEqual([
      ['planning-2028-01.pdf', 'application/pdf'],
      ['planning-2028-01.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
    ]);
    expect(screen.getByText(/Fichier exporté : planning-2028-01.xlsx/)).toBeInTheDocument();
    rerender(
      <FournisseurPlanning>
        <PlanningMois
          date="2028-01-12"
          equipeParDefaut="iade"
          editeur
          aujourdhui="2028-01-12"
          onOuvrirJour={() => undefined}
        />
      </FournisseurPlanning>,
    );
    await u.click(
      within(screen.getByRole('group', { name: 'Zone scolaire' })).getByRole('button', { name: 'Zone A' }),
    );
    await u.click(screen.getByRole('button', { name: 'Planning global du mois (PDF)' }));
    expect(fichiers[2]!.nom).toBe('planning-global-2028-01.pdf');
    expect(fichiers[2]!.taille).toBeGreaterThan(10000);
  });

  it('Compta : fiche horaire et relevés en PDF', async () => {
    simulerApi({ ...planning, 'GET /api/paie': ok({ paie: PAIE_VIDE, entrees: {} }) });
    const u = userEvent.setup();
    render(
      <FournisseurPlanning>
        <FournisseurPaie maintenant={new Date('2028-01-20T10:00:00')}>
          <Compta aujourdhui={new Date('2028-01-20T10:00:00')} />
        </FournisseurPaie>
      </FournisseurPlanning>,
    );
    await u.click(screen.getByRole('button', { name: 'Fiche du mois en PDF (A4 paysage)' }));
    expect(fichiers[0]!.nom).toBe('fiche-horaire-2028-01.pdf');
    await u.click(screen.getByRole('button', { name: 'Résumé de paie' }));
    await u.click(screen.getByRole('button', { name: 'Relevé de Sylvain en PDF' }));
    await u.click(screen.getByRole('button', { name: 'Relevés de tous les IADE (PDF)' }));
    await u.click(screen.getByRole('button', { name: 'Exporter le mois (.csv, Excel)' }));
    expect(fichiers.slice(1).map((f) => f.nom)).toEqual([
      'releve-sylvain-2028-01.pdf',
      'releves-iade-2028-01.pdf',
      'compta-2028-01.csv',
    ]);
  });
});

describe('Historique', () => {
  const entrees = [
    {
      id: 2,
      ts: '2027-03-14T10:00:00Z',
      role: 'Cadre IADE 1',
      cat: 'iade',
      text: 'Salle 3 — IADE : Nadia → Sylvain',
    },
    { id: 1, ts: '2027-03-13T10:00:00Z', role: 'Cadre de bloc', cat: 'chir', text: 'Gabarit — chirurgien' },
  ];
  it('filtres, entrées par jour, sauvegarde pour un cadre IADE', async () => {
    const appels = simulerApi({
      'GET /api/historique?filtre=tout': ok({
        filtre: 'tout',
        filtres: [
          ['tout', 'Tout'],
          ['iade', 'IADE'],
          ['chir', 'Chirurgiens'],
        ],
        entrees,
      }),
      'GET /api/historique?filtre=iade': ok({
        filtre: 'iade',
        filtres: [
          ['tout', 'Tout'],
          ['iade', 'IADE'],
        ],
        entrees: [],
      }),
      'GET /api/sauvegarde': ok({ format: 'planning-bloc/sauvegarde' }),
    });
    const u = userEvent.setup();
    render(<Historique moi={cadre} />);
    expect(await screen.findByText('Salle 3 — IADE : Nadia → Sylvain')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'dimanche 14 mars' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'samedi 13 mars' })).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'IADE' }));
    expect(await screen.findByText('Aucune modification enregistrée pour le moment.')).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Télécharger une sauvegarde (.json)' }));
    await waitFor(() => expect(fichiers[0]?.type).toBe('application/json'));
    expect(screen.getByRole('status')).toHaveTextContent(/Fichier enregistré : sauvegarde-planning-/);
    expect(appels.map((a) => a.cle)).toContain('GET /api/sauvegarde');
  });
  it('restauration : aperçu du fichier, restauration, annulation ; fichier refusé', async () => {
    const historique = ok({ filtre: 'tout', filtres: [['tout', 'Tout']], entrees: [] });
    const copie = { le: '2027-03-16T10:00:00.000Z', par: 'Cadre', exporteLe: '2027-03-15T09:00:00.000Z' };
    const appels = simulerApi({
      'GET /api/historique?filtre=tout': historique,
      'GET /api/sauvegarde/restauration': ok({ copie: null }),
      'POST /api/sauvegarde/restauration': ok({ donnees: DONNEES_VIDES, copie }),
      'POST /api/sauvegarde/restauration/annulation': ok({ donnees: DONNEES_VIDES, copie: null }),
    });
    const u = userEvent.setup();
    render(<Historique moi={cadre} />);
    const champ = await screen.findByLabelText('Fichier de sauvegarde (.json)');
    const sauvegarde = {
      format: 'planning-bloc/sauvegarde',
      version: 1,
      exporteLe: copie.exporteLe,
      exportePar: 'Cadre',
      donnees: { ...DONNEES_VIDES, souhaits: [{ id: 's1' }] },
      paie: PAIE_VIDE,
    };
    const fichier = (contenu: string, nom = 'sauvegarde.json') =>
      new File([contenu], nom, { type: 'application/json' });

    await u.upload(champ, fichier('pas du json'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Fichier illisible');
    await u.upload(champ, fichier(JSON.stringify({ format: 'autre' })));
    expect(await screen.findByText('Ce fichier n’est pas une sauvegarde du planning.')).toHaveAttribute(
      'role',
      'alert',
    );

    await u.upload(champ, fichier(JSON.stringify(sauvegarde)));
    const apercu = await screen.findByLabelText('Aperçu de la sauvegarde');
    expect(apercu).toHaveTextContent('Sauvegarde du 15/03/2027, faite par Cadre');
    expect(apercu).toHaveTextContent('Planning : 0 modification, 0 demande, 0 échange, 1 souhait');
    await u.click(within(apercu).getByRole('button', { name: 'Annuler' }));
    expect(screen.queryByLabelText('Aperçu de la sauvegarde')).not.toBeInTheDocument();

    await u.upload(champ, fichier(JSON.stringify(sauvegarde)));
    await u.click(await screen.findByRole('button', { name: 'Restaurer' }));
    expect(
      await screen.findByText('Sauvegarde du 15/03/2027 restaurée (planning et paie).'),
    ).toBeInTheDocument();
    expect(appels.find((a) => a.cle === 'POST /api/sauvegarde/restauration')?.corps).toEqual(sauvegarde);
    expect(
      screen.getByText(/Dernière restauration le .* par Cadre \(sauvegarde du 15\/03\/2027\)/),
    ).toBeInTheDocument();

    await u.click(screen.getByRole('button', { name: 'Annuler la dernière restauration' }));
    expect(
      await screen.findByText('Restauration annulée : planning et paie remis comme avant.'),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Annuler la dernière restauration' }),
    ).not.toBeInTheDocument();
  });
  it('restauration refusée par le serveur', async () => {
    simulerApi({
      'GET /api/historique?filtre=tout': ok({ filtre: 'tout', filtres: [['tout', 'Tout']], entrees: [] }),
      'GET /api/sauvegarde/restauration': ok({
        copie: { le: '2027-03-16T10:00:00.000Z', par: 'Cadre', exporteLe: '2027-03-15T09:00:00.000Z' },
      }),
      'POST /api/sauvegarde/restauration/annulation': { statut: 409, corps: { erreur: 'Aucune restauration à annuler.' } }, // prettier-ignore
    });
    const u = userEvent.setup();
    render(<Historique moi={cadre} />);
    await u.click(await screen.findByRole('button', { name: 'Annuler la dernière restauration' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Restauration impossible : Aucune restauration à annuler.',
    );
  });
  it('sans sauvegarde pour le cadre de bloc ; erreur affichée', async () => {
    simulerApi({
      'GET /api/historique?filtre=tout': {
        statut: 403,
        corps: { erreur: 'Historique réservé aux éditeurs.' },
      },
    });
    render(<Historique moi={bloc} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Historique réservé aux éditeurs.');
    expect(screen.queryByRole('button', { name: /sauvegarde/ })).not.toBeInTheDocument();
  });
});

describe('aide', () => {
  const monter = (moi = lecteur) =>
    render(
      <Coquille
        moi={moi}
        aujourdhui={new Date('2028-01-12T10:00:00')}
        onDeconnexion={() => undefined}
        onChangerMotDePasse={() => undefined}
      />,
    );

  it('visite de bienvenue à la première connexion, puis plus jamais', async () => {
    simulerApi(planning);
    const u = userEvent.setup();
    const { unmount } = monter();
    const dialogue = await screen.findByRole('dialog', { name: 'Bienvenue dans le planning du bloc' });
    expect(within(dialogue).getByText('Étape 1 sur 5')).toBeInTheDocument();
    await u.click(within(dialogue).getByRole('button', { name: 'Suivant →' }));
    expect(screen.getByRole('dialog', { name: 'Mon planning' })).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Suivant →' }));
    // l'étape ouvre son onglet
    expect(screen.getByRole('button', { name: 'Bloc général' })).toHaveAttribute('aria-current', 'page');
    await u.click(screen.getByRole('button', { name: '← Précédent' }));
    expect(screen.getByRole('dialog', { name: 'Mon planning' })).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Passer' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    unmount();
    monter();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('astuce de première ouverture et centre d’aide « ? »', async () => {
    simulerApi(planning);
    localStorage.setItem(
      'planning-bloc:aide:1',
      JSON.stringify({ done: ['welcome_lecteur_iade'], tips: [] }),
    );
    const u = userEvent.setup();
    monter();
    expect(screen.getByRole('note')).toHaveTextContent(/exportent vers votre agenda/);
    await u.click(screen.getByRole('button', { name: 'Compris' }));
    expect(screen.queryByRole('note')).not.toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Aide' }));
    const centre = screen.getByRole('dialog', { name: 'Aide' });
    expect(within(centre).getByText(/5 étapes · déjà vu ✓/)).toBeInTheDocument();
    await u.click(within(centre).getByRole('button', { name: /Proposer un échange de créneau/ }));
    expect(screen.getByRole('dialog', { name: 'Un créneau contre un autre' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Échanges' })).toHaveAttribute('aria-current', 'page');
    for (let i = 0; i < 2; i++) await u.click(screen.getByRole('button', { name: 'Suivant →' }));
    await u.click(screen.getByRole('button', { name: 'Terminer' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    // revoir : progression remise à zéro, visite de bienvenue relancée
    await u.click(screen.getByRole('button', { name: 'Aide' }));
    await u.click(screen.getByRole('button', { name: 'Revoir les astuces et la visite de bienvenue' }));
    expect(screen.getByRole('dialog', { name: 'Bienvenue dans le planning du bloc' })).toBeInTheDocument();
    await u.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem('planning-bloc:aide:1')!).done).toEqual(['welcome_lecteur_iade']);
  });

  it('cadre de bloc : Historique porté, aucun guide de bienvenue IADE', async () => {
    simulerApi({
      ...planning,
      'GET /api/historique?filtre=tout': ok({ filtre: 'tout', filtres: [['tout', 'Tout']], entrees: [] }),
    });
    const u = userEvent.setup();
    monter(bloc);
    await u.click(await screen.findByRole('button', { name: 'Passer' }));
    await u.click(screen.getByRole('button', { name: 'Journal des modifications' }));
    expect(await screen.findByText('Aucune modification enregistrée pour le moment.')).toBeInTheDocument();
    expect(screen.getByRole('note')).toHaveTextContent('Qui a modifié quoi, et quand.');
  });
});
