import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { WalletPage, WalletTopupPage, WalletTransactionsPage } from './finance-pages';

describe('Retired personal wallet screens', () => {
  it.each([WalletPage, WalletTopupPage, WalletTransactionsPage])(
    'does not offer a balance, top-up or purchase',
    (Page) => {
      render(<Page />);
      expect(screen.getByText('Bu hizmet artık sunulmuyor.')).toBeVisible();
      expect(screen.queryByRole('button')).not.toBeInTheDocument();
      expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
      expect(screen.queryByRole('spinbutton')).not.toBeInTheDocument();
    },
  );
});
