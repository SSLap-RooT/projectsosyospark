import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { Button } from './Button.js';
import { Dialog } from './Dialog.js';

describe('Dialog focus behavior', () => {
  it('traps focus and restores it on Escape', async () => {
    const user = userEvent.setup();
    render(
      <Dialog
        title="Önizleme"
        description="Arayüz önizlemesi"
        trigger={<Button>Aç</Button>}
        closeLabel="Kapat"
      >
        <button type="button">İçeride</button>
      </Dialog>,
    );

    const trigger = screen.getByRole('button', { name: 'Aç' });
    await user.click(trigger);

    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Kapat' })).toBeInTheDocument();

    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(trigger).toHaveFocus();
  });
});
