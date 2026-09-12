import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { StatusPage } from './status-page';

describe('StatusPage', () => {
  it('renders infrastructure status essentials', () => {
    render(
      <StatusPage appEnv="development" webStatus="ok">
        <li className="row">
          <span className="label">API readiness</span>
          <span className="status-ok">Hazır</span>
        </li>
      </StatusPage>,
    );

    expect(screen.getByRole('heading', { name: 'SosyoSpark' })).toBeInTheDocument();
    expect(screen.getByText('Geliştirme altyapısı hazır')).toBeInTheDocument();
    expect(screen.getByText('Web servisi')).toBeInTheDocument();
    expect(screen.getByText('API readiness')).toBeInTheDocument();
    expect(screen.getByText('development')).toBeInTheDocument();
  });
});
