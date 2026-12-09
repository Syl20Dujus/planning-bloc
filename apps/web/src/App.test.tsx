import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from './App';

describe('App', () => {
  it('affiche la date et la parité', () => {
    render(<App today={new Date(2026, 5, 15)} />);
    expect(screen.getByRole('heading', { name: 'Planning Bloc Opératoire' })).toBeInTheDocument();
    expect(screen.getByText(/15\/06\/2026/)).toBeInTheDocument();
    expect(screen.getByText(/semaine impaire/)).toBeInTheDocument();
    expect(screen.queryByRole('status')).toBeNull();
  });
  it('signale un jour férié', () => {
    render(<App today={new Date(2026, 11, 25)} />);
    expect(screen.getByRole('status')).toHaveTextContent('Noël');
  });
});
