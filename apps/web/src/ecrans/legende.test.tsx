/** Onglet « Légende » : sections, signes des demandes, codes horaires. */
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { HORAIRES } from '@planning/domain';
import { Legende } from './Legende';

describe('Légende', () => {
  it('sections, exemples dessinés avec les composants des écrans', () => {
    render(<Legende />);
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      'Secteurs',
      'Rôles',
      'Jours fériés',
      'Demandes dans les menus déroulants',
      'Échanges validés',
      'Poste non pourvu',
      'Codes horaires',
    ]);
    expect(screen.getByText('IADE à attribuer')).toHaveClass('manquant', 'manquant-iade');
    expect(screen.getByText('Non habilité pour cette spécialité')).toHaveClass('repere-conf');
    expect(screen.getByText('⇄ Échange validé')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'MAR', level: 4 })).toBeInTheDocument();
    const codes = screen.getByRole('heading', { name: 'Codes horaires' }).parentElement!;
    expect(within(codes).getAllByRole('term')).toHaveLength(HORAIRES.length);
    expect(codes).toHaveTextContent(`${HORAIRES[0]!.desc} · ${HORAIRES[0]!.dur}`);
  });
});
