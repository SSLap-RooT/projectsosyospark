import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { InfraStatus } from './infra-status';

describe('InfraStatus resilience', () => {
  it('does not crash the shell when readiness fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('network down');
      }),
    );

    render(
      <div>
        <h1>Shell</h1>
        <InfraStatus
          messages={{
            infraStatusTitle: 'Altyapı durumu',
            infraLoading: 'Yükleniyor',
            infraReady: 'Hazır',
            infraUnavailable: 'Geçici olarak erişilemiyor',
          }}
        />
      </div>,
    );

    expect(screen.getByRole('heading', { name: 'Shell' })).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByTestId('infra-status')).toHaveAttribute('data-state', 'unavailable');
    });
    expect(screen.getByText('Geçici olarak erişilemiyor')).toBeInTheDocument();

    vi.unstubAllGlobals();
  });
});
