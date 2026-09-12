import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Button } from './Button.js';

describe('Button', () => {
  it('renders and is keyboard activatable', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Kaydet</Button>);

    const button = screen.getByRole('button', { name: 'Kaydet' });
    button.focus();
    expect(button).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('supports disabled and loading states', () => {
    const { rerender } = render(<Button disabled>Pasif</Button>);
    expect(screen.getByRole('button', { name: 'Pasif' })).toBeDisabled();

    rerender(
      <Button loading aria-label="Kaydediliyor">
        Kaydet
      </Button>,
    );
    const loading = screen.getByRole('button', { name: 'Kaydediliyor' });
    expect(loading).toBeDisabled();
    expect(loading).toHaveAttribute('aria-busy', 'true');
  });
});
