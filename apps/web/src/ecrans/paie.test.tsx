/** Écrans de l'étape 6b : Mon contrat, Compta (fiche horaire, résumé de paie), Alertes (API simulée). */
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DONNEES_VIDES, PAIE_VIDE, type DonneesPaie, type DonneesPlanning } from '@planning/domain';
import type { ReponsePaie } from '../api';
import { FournisseurPaie } from '../paie';
import { FournisseurPlanning } from '../planning';
import { moiFictif, simulerApi } from '../test-outils';
import { Alertes } from './Alertes';
import { ATraiter, PastilleATraiter } from './ATraiter';
import { Compta } from './Compta';
import { EquiteHeures } from './EquiteHeures';
import { MesCompteurs } from './MesCompteurs';
import { MonContrat } from './MonContrat';

const maintenant = new Date('2028-01-15T10:00:00');
const lecteur = moiFictif();
const cadre = moiFictif({ id: 2, nom: 'Cadre', mode: 'editeur_iade1', modeLibelle: 'Éditeur Cadre IADE 1' });
const marRef = moiFictif({ id: 4, nom: 'Ref', categorie: 'mar', mode: 'editeur_mar' });

const paie = (p: Partial<DonneesPaie> = {}): ReponsePaie => ({
  paie: { ...PAIE_VIDE, ...p },
  entrees: { Sylvain: { dateEntree: '2021-11-01', anciennetePrecedente: 0 } },
});
const ok = (corps: unknown) => ({ statut: 200, corps });
const base = (r: ReponsePaie) => ({
  'GET /api/planning': ok({ donnees: DONNEES_VIDES }),
  'GET /api/paie': ok(r),
});
const monter = (ui: React.ReactNode, horloge = maintenant) =>
  render(
    <FournisseurPlanning>
      <FournisseurPaie maintenant={horloge}>{ui}</FournisseurPaie>
    </FournisseurPlanning>,
  );

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Mes compteurs (bandeau de Mon planning)', () => {
  it('un IADE voit ses soldes et ouvre le détail', async () => {
    simulerApi(
      base(
        paie({
          ecritures: [
            { id: 1, name: 'Sylvain', date: '2027-12-01', kind: 'credit', heures: 4, note: 'garde' },
          ],
          soldesDepart: { Sylvain: '+2:00' },
        }),
      ),
    );
    const detail = vi.fn();
    const u = userEvent.setup();
    monter(<MesCompteurs moi={lecteur} onDetail={detail} />);
    const bandeau = await screen.findByRole('region', { name: 'Mes compteurs' });
    expect(within(bandeau).getByText('Congés à prendre avant le 31/05/2028')).toBeInTheDocument();
    expect(within(bandeau).getByText(/j en cours d’acquisition/)).toBeInTheDocument();
    expect(within(bandeau).getByText('Heures sup. à récupérer')).toBeInTheDocument();
    expect(
      within(bandeau).getByText('6h réelles, avant majoration · contingent 2028 : 0h sur 220h'),
    ).toBeInTheDocument();
    expect(within(bandeau).getByText('Jours fériés à récupérer')).toBeInTheDocument();
    await u.click(within(bandeau).getByRole('button', { name: 'Détail dans Mon contrat' }));
    expect(detail).toHaveBeenCalledOnce();
  });

  it('rien pour une personne hors équipe IADE', async () => {
    simulerApi(base(paie()));
    const { container } = monter(<MesCompteurs moi={marRef} onDetail={() => {}} />);
    await waitFor(() => expect(container).toBeEmptyDOMElement());
  });
});

describe('Mon contrat', () => {
  it('un IADE lecteur voit sa fiche et son compteur, sans les actions des cadres', async () => {
    simulerApi(
      base(
        paie({
          ecritures: [
            { id: 1, name: 'Sylvain', date: '2027-12-01', kind: 'credit', heures: 4, note: 'garde' },
          ],
          soldesDepart: { Sylvain: '+2:00' },
        }),
      ),
    );
    monter(<MonContrat moi={lecteur} date="2028-01-10" />);
    expect(screen.getByRole('heading', { name: 'Sylvain' })).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Personne' })).not.toBeInTheDocument();
    expect(screen.getByText(/Ancienneté/)).toBeInTheDocument();
    expect(await screen.findByText('Heures en plus · 4 h')).toBeInTheDocument();
    expect(screen.getByText('Solde de départ · 2 h')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Supprimer' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Nouvelle écriture' })).not.toBeInTheDocument();
  });

  it('congés en deux soldes avec leur détail, jauge du contingent et dépassement', async () => {
    simulerApi(
      base(
        paie({
          ecritures: [{ id: 1, name: 'Sylvain', date: '2028-01-03', kind: 'credit', heures: 230, note: '' }],
        }),
      ),
    );
    monter(<MonContrat moi={lecteur} date="2028-01-10" />);
    expect(screen.getByText('Congés à prendre avant le 31/05/2028')).toBeInTheDocument();
    expect(
      screen.getByText(/^Congés en cours d’acquisition \(01\/06\/2027 → 31\/05\/2028\)/),
    ).toBeInTheDocument();
    const detail = screen.getByRole('table', { name: 'Mouvements des congés payés' });
    expect(
      within(detail).getByRole('cell', { name: 'Acquis du 01/06/2026 au 31/05/2027' }),
    ).toBeInTheDocument();
    const jauge = await screen.findByRole('meter', { name: /Contingent 2028 : 230h sur 220h/ });
    expect(jauge).toHaveAttribute('value', '220');
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Contingent dépassé de 10h : 5h de repos obligatoire dus.',
    );
  });

  it('un cadre choisit la personne, prévisualise et enregistre une écriture, en supprime une', async () => {
    const avant = paie({
      ecritures: [{ id: 1, name: 'Alex', date: '2027-12-01', kind: 'credit', heures: 3, note: '' }],
    });
    const appels = simulerApi({
      ...base(avant),
      'POST /api/paie/ecritures': ok(avant),
      'DELETE /api/paie/ecritures/1': ok(paie()),
      'PUT /api/paie/soldes-depart': ok(paie({ soldesDepart: { Alex: '+1:00' } })),
    });
    const u = userEvent.setup();
    monter(<MonContrat moi={cadre} date="2028-01-10" />);
    await u.selectOptions(screen.getByRole('combobox', { name: 'Personne' }), 'iade:Alex');
    expect(screen.getByRole('heading', { name: 'Alex' })).toBeInTheDocument();
    await u.selectOptions(screen.getByRole('combobox', { name: 'Type' }), 'credit');
    await u.clear(screen.getByLabelText('Date'));
    await u.type(screen.getByLabelText('Date'), '2028-01-11');
    await u.type(screen.getByLabelText('Heures'), '10');
    expect(screen.getByRole('status')).toHaveTextContent('8 h à +25% + 2 h à +50% → +13 h majorées');
    await u.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(appels.find((a) => a.cle === 'POST /api/paie/ecritures')?.corps).toEqual({
      name: 'Alex',
      date: '2028-01-11',
      kind: 'credit',
      heures: 10,
      note: '',
    });
    await u.click(await screen.findByRole('button', { name: 'Supprimer' }));
    await waitFor(() => expect(appels.at(-1)?.cle).toBe('DELETE /api/paie/ecritures/1'));
    await u.type(screen.getByLabelText('Solde de départ au 30/09/2026 (h:mm)'), '1:00');
    await u.click(screen.getByRole('button', { name: 'Enregistrer le solde' }));
    await waitFor(() =>
      expect(appels.at(-1)).toEqual({
        cle: 'PUT /api/paie/soldes-depart',
        corps: { name: 'Alex', solde: '1:00' },
      }),
    );
  });

  it('le MAR référent ne voit que les fiches MAR', () => {
    simulerApi(base(paie()));
    monter(<MonContrat moi={marRef} date="2028-01-10" />);
    const options = within(screen.getByRole('combobox', { name: 'Personne' })).getAllByRole('option');
    expect(options.every((o) => o.textContent!.endsWith('(MAR)'))).toBe(true);
  });
});

describe('Compta', () => {
  it('résumé de paie : visa, clôture confirmée, export', async () => {
    const appels = simulerApi({
      ...base(paie()),
      'PUT /api/paie/visas': ok(paie({ visas: { '2028-01': { Sylvain: '2028-01-15' } } })),
      'POST /api/paie/clotures': ok(paie()),
    });
    const u = userEvent.setup();
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    monter(<Compta aujourdhui={maintenant} />);
    await u.click(screen.getByRole('button', { name: 'Résumé de paie' }));
    expect(screen.getByRole('heading', { name: 'Mois provisoire' })).toBeInTheDocument();
    const ligne = screen.getByRole('row', { name: /^Sylvain/ });
    expect(within(ligne).getByText('151,67 h')).toBeInTheDocument();
    await u.click(within(ligne).getByRole('checkbox'));
    await waitFor(() =>
      expect(appels.find((a) => a.cle === 'PUT /api/paie/visas')?.corps).toEqual({
        ym: '2028-01',
        name: 'Sylvain',
        vise: true,
      }),
    );
    expect(
      await within(screen.getByRole('row', { name: /^Sylvain/ })).findByText('visé le 15/01'),
    ).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: /Valider et clôturer/ }));
    expect(screen.getByText(/Ce mois n’est pas terminé/)).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Confirmer la clôture' }));
    await waitFor(() =>
      expect(appels.at(-1)).toEqual({ cle: 'POST /api/paie/clotures', corps: { ym: '2028-01' } }),
    );
    await u.click(screen.getByRole('button', { name: /Exporter le mois/ }));
    expect(URL.createObjectURL).toHaveBeenCalled();
  });

  it('mois clôturé : régularisations et annulation de la dernière clôture', async () => {
    // clôture fictive : chiffres figés vides et une régularisation reprise
    const clotures = {
      '2028-01': {
        at: '2028-02-01T08:00:00.000Z',
        by: 'Cadre',
        snap: {},
        base: {},
        reguls: [
          {
            ym: '2027-12',
            name: 'Alex',
            k: 'cp' as const,
            label: 'Congés payés',
            u: 'j' as const,
            from: 0,
            to: 2,
            delta: 2,
          },
        ],
      },
    };
    simulerApi({ ...base(paie({ clotures })), 'DELETE /api/paie/clotures/2028-01': ok(paie()) });
    const u = userEvent.setup();
    monter(<Compta aujourdhui={maintenant} />);
    await u.click(screen.getByRole('button', { name: 'Résumé de paie' }));
    expect(
      await screen.findByRole('heading', { name: /Mois clôturé le 01\/02\/2028 par Cadre/ }),
    ).toBeInTheDocument();
    expect(screen.getByText(/décembre 2027 — Alex — Congés payés : 0 j → 2 j/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /🔒 Janv\./ })).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Annuler la clôture' }));
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Mois provisoire' })).toBeInTheDocument());
  });

  it('fiche horaire : correction d’une case', async () => {
    const appels = simulerApi({
      ...base(paie()),
      'PUT /api/planning/fiche': ok({ donnees: DONNEES_VIDES }),
    });
    const u = userEvent.setup();
    const { container } = monter(<Compta aujourdhui={maintenant} />);
    expect(screen.getByRole('heading', { name: 'Fiche horaire — JANVIER 2028' })).toBeInTheDocument();
    // après le planning réel, la fiche se déduit du planning du mois (horaires des jours travaillés)
    expect(container.querySelectorAll('td.fc-h').length).toBeGreaterThan(0);
    await u.click(container.querySelector('td.fc-vide')!);
    const champ = screen.getByRole('textbox');
    await u.type(champ, '7:45-18:30');
    await u.click(screen.getByRole('button', { name: 'Enregistrer' }));
    const envoi = appels.find((a) => a.cle === 'PUT /api/planning/fiche');
    expect(envoi?.corps).toMatchObject({ saisie: '7:45-18:30' });
    await u.click(screen.getByRole('button', { name: 'Année précédente' }));
    expect(screen.getByRole('heading', { name: 'Fiche horaire — JANVIER 2027' })).toBeInTheDocument();
  });
});

describe('Alertes', () => {
  it('cadre IADE : congé d’été non posé (mars à octobre)', () => {
    simulerApi(base(paie()));
    monter(<Alertes moi={cadre} />, new Date('2028-04-10T10:00:00'));
    expect(screen.getByRole('heading', { name: 'Congé principal d’été 2028 non posé' })).toBeInTheDocument();
    expect(screen.getAllByText(/aucun congé posé dans l’application/).length).toBeGreaterThan(0);
  });

  it('cadre IADE : paliers d’ancienneté des 60 prochains jours', () => {
    simulerApi(base(paie()));
    monter(<Alertes moi={cadre} />, new Date('2027-12-15T10:00:00'));
    expect(screen.queryByRole('heading', { name: /Congé principal/ })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Cindy — 3 ans le 01/01/2028' })).toBeInTheDocument();
    expect(screen.getAllByText('prime à 4%').length).toBeGreaterThan(0);
  });

  it('cadre IADE : aucune alerte en cours', () => {
    simulerApi(base(paie()));
    monter(<Alertes moi={cadre} />, new Date('2027-02-10T10:00:00'));
    expect(screen.getByText('Aucune alerte en cours.')).toBeInTheDocument();
  });

  it('autres éditeurs : pas d’alerte de cette nature', () => {
    simulerApi(base(paie()));
    const { container } = monter(<Alertes moi={marRef} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('Équité des heures hors roulement (tableau de bord des cadres)', () => {
  it('12 mois glissants, une ligne par IADE', async () => {
    simulerApi(base(paie()));
    monter(<EquiteHeures aujourdhui="2028-01-15" />);
    const tableau = await screen.findByRole('table', { name: 'Heures hors roulement par IADE' });
    expect(screen.getByText(/du 16\/01\/2027 au 15\/01\/2028/)).toBeInTheDocument();
    expect(within(tableau).getByRole('rowheader', { name: 'Sylvain' })).toBeInTheDocument();
    expect(within(tableau).getAllByRole('row').length).toBeGreaterThan(5);
  });
});

describe('À traiter (remplace Alertes)', () => {
  const planning = (d: Partial<DonneesPlanning>) => ({ donnees: { ...DONNEES_VIDES, ...d } });
  const donnees = {
    exchanges: [
      { id: 1, role: 'iade' as const, status: 'en attente' as const, accord: 'attendu' as const, from: 'Alex', to: 'Sylvain', dateFrom: '2028-04-11', codeFrom: '18H', dateTo: '2028-04-11', codeTo: '14H' }, // prettier-ignore
    ],
    leaveRequests: [
      { id: 1, role: 'iade' as const, name: 'Alex', type: 'Congé annuel', debut: '2028-05-02', fin: '2028-05-05', status: 'en attente' as const }, // prettier-ignore
    ],
  };

  it('lecteur : l’échange qu’on lui propose, pastille et lien vers l’écran', async () => {
    simulerApi({ ...base(paie()), 'GET /api/planning': ok(planning(donnees)) });
    const ouvrir = vi.fn();
    const u = userEvent.setup();
    monter(
      <>
        <PastilleATraiter moi={lecteur} aujourdhui="2028-04-10" />
        <ATraiter moi={lecteur} aujourdhui="2028-04-10" onOuvrir={ouvrir} />
      </>,
    );
    expect(
      await screen.findByRole('heading', { name: 'Échanges qu’on vous propose (1)' }),
    ).toBeInTheDocument();
    expect(screen.getByText('(1 en attente)')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Demandes d’absence/ })).not.toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Ouvrir Échanges' }));
    expect(ouvrir).toHaveBeenCalledWith('echanges');
  });

  it('cadre IADE : demandes à décider, puis les alertes de l’équipe ; rien sinon', async () => {
    simulerApi({ ...base(paie()), 'GET /api/planning': ok(planning(donnees)) });
    const { unmount } = monter(
      <ATraiter moi={cadre} aujourdhui="2028-04-10" onOuvrir={() => {}} />,
      new Date('2028-04-10T10:00:00'),
    );
    expect(
      await screen.findByRole('heading', { name: 'Demandes d’absence à décider (1)' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Du 02/05/2028 au 05/05/2028')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ouvrir Absences' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Alertes de l’équipe IADE' })).toBeInTheDocument();
    unmount();
    simulerApi(base(paie()));
    monter(<ATraiter moi={marRef} aujourdhui="2028-04-10" onOuvrir={() => {}} />);
    expect(screen.getByText('Rien à traiter pour le moment.')).toBeInTheDocument();
  });
});
