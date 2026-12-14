import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import {
  ETAT_VIDE,
  IADE_TEAM,
  creerPlanning,
  fmtHours,
  parityFromDate,
  parseIsoDate,
  type IsoDate,
} from '@planning/domain';
import { PlanningContext } from '../planning';
import { moiFictif } from '../test-outils';
import { MonPlanning } from './MonPlanning';
import { PlanningMois } from './PlanningMois';
import { Salles } from './Salles';
import { VueGlobale } from './VueGlobale';

const MARDI: IsoDate = '2028-02-08';
const parite = parityFromDate(parseIsoDate(MARDI));
const planning = creerPlanning({
  ...ETAT_VIDE,
  overrides: [
    { id: 1, sector: null, roomId: 's3', weekday: 'mardi', demi: 'matin', parity: parite, effectiveFrom: '2028-02-01', chir: 'Berges', staff: 'Wolter', staffType: 'mar' },
    { id: 2, sector: null, roomId: 's4', weekday: 'mardi', demi: 'matin', parity: parite, effectiveFrom: '2028-02-01', chir: 'Rizk', staff: '', staffType: 'mar' },
  ],
  leaveRequests: [
    { id: 1, role: 'iade', name: 'Sylvain', type: 'Congé annuel', debut: '2028-02-09', fin: '2028-02-09', status: 'validé' },
  ],
  marExtra: { '2028-02-08': { astreinteOp: 'Wolter' } },
  souhaits: [{ name: 'Sylvain', date: '2028-02-10', type: 'Repos souhaité', status: 'accepté' }],
}); // prettier-ignore

const avecPlanning = (ui: React.ReactNode) =>
  render(<PlanningContext.Provider value={planning}>{ui}</PlanningContext.Provider>);

describe('Salles', () => {
  it('cartes du bloc, demi-journée, week-end et férié', async () => {
    const onDate = vi.fn();
    const u = userEvent.setup();
    const { rerender } = avecPlanning(<Salles secteur="bloc" date={MARDI} onDate={onDate} />);
    const cartes = screen.getAllByRole('listitem');
    expect(cartes).toHaveLength(12);
    const s3 = cartes.find((c) => within(c).queryByRole('heading', { name: 'Salle 3' }))!;
    expect(s3).toHaveTextContent('Berges');
    expect(s3).toHaveTextContent('Wolter');
    const s4 = cartes.find((c) => within(c).queryByRole('heading', { name: 'Salle 4' }))!;
    expect(s4).toHaveTextContent('MAR à attribuer');
    expect(screen.getByText(/^Semaine (paire|impaire) · mardi 8 février$/)).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Après-midi' }));
    expect(screen.getByRole('button', { name: 'Après-midi' })).toHaveAttribute('aria-pressed', 'true');
    await u.click(screen.getByRole('button', { name: /Jour suivant/ }));
    expect(onDate).toHaveBeenCalledWith('2028-02-09');
    rerender(
      <PlanningContext.Provider value={planning}>
        <Salles secteur="endo" date="2028-02-12" onDate={onDate} />
      </PlanningContext.Provider>,
    );
    expect(screen.getByText(/Pas de programmation type le week-end/)).toBeInTheDocument();
    rerender(
      <PlanningContext.Provider value={planning}>
        <Salles secteur="crori" date="2028-05-01" onDate={onDate} />
      </PlanningContext.Provider>,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Jour férié');
  });
});

describe('Planning global', () => {
  it('jour puis semaine', async () => {
    const u = userEvent.setup();
    avecPlanning(<VueGlobale date={MARDI} onDate={() => {}} />);
    const tableau = screen.getByRole('table', { name: /^Salles du/ });
    expect(within(tableau).getAllByRole('row')).toHaveLength(19);
    // vacations MAR du jour, en lecture sans droit d'édition MAR
    const vac = screen.getByRole('table', { name: /Vacations MAR/ });
    expect(within(vac).getAllByRole('row')).toHaveLength(8);
    expect(within(vac).queryByRole('combobox')).not.toBeInTheDocument();
    expect(
      within(tableau)
        .getByRole('rowheader', { name: /Salle 3/ })
        .closest('tr'),
    ).toHaveTextContent('Wolter');
    await u.click(screen.getByRole('button', { name: 'Semaine' }));
    const sem = screen.getByRole('table', { name: /Créneaux du matin, semaine du 07\/02\/2028/ });
    expect(within(sem).getByRole('columnheader', { name: /Dimanche/ })).toBeInTheDocument();
    expect(
      within(screen.getByRole('table', { name: /Vacations MAR/ })).getAllByRole('columnheader'),
    ).toHaveLength(8);
    await u.selectOptions(screen.getByLabelText('Zone scolaire'), 'A');
    expect(screen.getByLabelText('Zone scolaire')).toHaveValue('A');
  });
  it('week-end, férié et vacances scolaires', () => {
    const { rerender } = avecPlanning(<VueGlobale date="2028-02-12" onDate={() => {}} />);
    expect(screen.getByText(/Week-end/)).toBeInTheDocument();
    rerender(
      <PlanningContext.Provider value={planning}>
        <VueGlobale date="2028-05-01" onDate={() => {}} />
      </PlanningContext.Provider>,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Jour férié');
    rerender(
      <PlanningContext.Provider value={planning}>
        <VueGlobale date="2028-02-21" onDate={() => {}} />
      </PlanningContext.Provider>,
    );
    expect(screen.getByText(/Vacances scolaires/)).toBeInTheDocument();
  });
});

describe('Planning du mois', () => {
  it('IADE pour un lecteur, MAR, détail et navigation', async () => {
    const u = userEvent.setup();
    const ouvrir = vi.fn();
    avecPlanning(
      <PlanningMois
        date={MARDI}
        equipeParDefaut="iade"
        editeur={false}
        aujourdhui={MARDI}
        onOuvrirJour={ouvrir}
      />,
    );
    expect(screen.getByRole('heading', { name: 'Planning du mois — février 2028' })).toBeInTheDocument();
    expect(screen.getByRole('rowheader', { name: /IADE présents/ })).toBeInTheDocument();
    expect(screen.queryByRole('rowheader', { name: /Postes sans IADE/ })).toBeNull();
    const sylvain = screen.getByRole('rowheader', { name: /Sylvain/ }).closest('tr')!;
    expect(within(sylvain).getAllByRole('cell')[8]).toHaveTextContent('CA');
    await u.click(screen.getByRole('button', { name: /ouvrir le 03\/02\/2028/ }));
    expect(ouvrir).toHaveBeenCalledWith('2028-02-03');
    await u.click(screen.getByRole('button', { name: 'MAR' }));
    const wolter = screen.getByRole('rowheader', { name: /Wolter/ }).closest('tr')!;
    expect(within(wolter).getAllByRole('cell')[7]).toHaveTextContent('AO');
    await u.click(screen.getByRole('button', { name: 'Avec les salles' }));
    expect(within(wolter).getAllByRole('cell')[7]).toHaveTextContent('AO');
    await u.click(screen.getByRole('button', { name: /Mois suivant/ }));
    expect(screen.getByRole('heading', { name: /mars 2028/ })).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: /Mois précédent/ }));
    await u.click(screen.getByRole('button', { name: /Mois précédent/ }));
    expect(screen.getByRole('heading', { name: /janvier 2028/ })).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Légende' })).toHaveTextContent('jour off');
  });
  it('un éditeur voit les postes sans IADE', () => {
    avecPlanning(
      <PlanningMois date={MARDI} equipeParDefaut="iade" editeur aujourdhui={MARDI} onOuvrirJour={() => {}} />,
    );
    expect(screen.getByRole('rowheader', { name: /Postes sans IADE/ })).toBeInTheDocument();
  });
});

describe('Mon planning', () => {
  it('IADE : horaires, congé, souhait, total et semaines', async () => {
    const u = userEvent.setup();
    avecPlanning(<MonPlanning moi={moiFictif()} date={MARDI} aujourdhui={MARDI} />);
    expect(screen.getByRole('heading', { name: 'Ma semaine' })).toBeInTheDocument();
    const jours = screen.getAllByRole('listitem');
    expect(jours).toHaveLength(7);
    expect(jours[2]).toHaveTextContent('Congé annuel');
    expect(jours[3]).toHaveTextContent('Souhait accepté : Repos souhaité');
    expect(jours[6]).toHaveTextContent('Week-end');
    // Le jour courant (mardi) est marqué, les autres non.
    expect(jours[1]).toHaveAttribute('aria-current', 'date');
    expect(jours[1]).toHaveTextContent('Aujourd’hui');
    expect(jours.filter((j) => j.getAttribute('aria-current'))).toHaveLength(1);
    expect(screen.getByText(/Total de la semaine/)).toHaveTextContent(
      `/ ${fmtHours(Number(IADE_TEAM.find((p) => p.name === 'Sylvain')!.contrat))} au contrat`,
    );
    // Mois en minuscule ; jours sans information en ligne compacte, sauf aujourd'hui.
    expect(within(jours[1]!).getByRole('heading', { level: 3 })).toHaveTextContent(/^Mardi 8 février/);
    expect(jours[6]).toHaveClass('compacte');
    expect(jours[1]).not.toHaveClass('compacte');
    expect(screen.queryByRole('button', { name: 'Revenir à cette semaine' })).toBeNull();
    await u.click(screen.getByRole('button', { name: 'Semaine suivante' }));
    expect(screen.getByText(/14\/02 → 20\/02/)).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Revenir à cette semaine' }));
    expect(screen.getByText(/07\/02 → 13\/02/)).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Semaine précédente' }));
    expect(screen.getByText(/31\/01 → 06\/02/)).toBeInTheDocument();
  });
  it('IADE : férié', () => {
    avecPlanning(<MonPlanning moi={moiFictif()} date="2028-05-01" aujourdhui="2028-05-01" />);
    expect(screen.getAllByRole('listitem')[0]).toHaveTextContent('Férié');
  });
  it('MAR : vacations et salles', () => {
    avecPlanning(
      <MonPlanning
        moi={moiFictif({ nom: 'Wolter', categorie: 'mar', mode: 'lecteur_mar' })}
        date={MARDI}
        aujourdhui={MARDI}
      />,
    );
    const mardi = screen.getAllByRole('listitem')[1]!;
    expect(mardi).toHaveTextContent('Astreinte op');
    expect(mardi).toHaveTextContent('Salle 3');
    expect(mardi).toHaveTextContent('Dr Berges');
    expect(screen.getAllByRole('listitem')[0]).toHaveTextContent('Aucune vacation attribuée');
  });
  it('compte du bloc : pas de planning personnel', () => {
    avecPlanning(
      <MonPlanning
        moi={moiFictif({ nom: 'Cadre de bloc', categorie: 'bloc' })}
        date={MARDI}
        aujourdhui={MARDI}
      />,
    );
    expect(screen.getByText(/Aucun planning personnel/)).toBeInTheDocument();
  });
});
