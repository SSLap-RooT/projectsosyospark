import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { Button } from './Button.js';
import { Dialog } from './Dialog.js';

describe('Dialog focus behavior', () => {
  it('returns focus to the external action opening a controlled dialog', async () => {
    function ControlledDialog() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <Button onClick={() => setOpen(true)}>Değişiklikleri kaydet</Button>
          <Dialog
            open={open}
            onOpenChange={setOpen}
            title="Kaydet"
            description="Değişiklikleri kontrol edin."
          >
            <input aria-label="Açıklama" />
          </Dialog>
        </>
      );
    }
    const user = userEvent.setup();
    render(<ControlledDialog />);
    const action = screen.getByRole('button', { name: 'Değişiklikleri kaydet' });
    await user.click(action);
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(action).toHaveFocus());
  });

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
