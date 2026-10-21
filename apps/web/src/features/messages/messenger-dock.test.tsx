import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MessengerProvider, useMessenger } from './messenger-dock';
import { conversationPath } from '../auth/routes';

vi.mock('next/navigation', () => ({ usePathname: () => '/mesajlar' }));
vi.mock('./dm-thread', () => ({
  DmThread: ({ publicId, active }: { publicId: string; active: boolean }) => (
    <textarea aria-label={publicId} data-active={active} />
  ),
}));
vi.mock('./conversation-list', () => ({
  ConversationList: ({ onSelect }: { onSelect: (item: unknown) => void }) => (
    <>
      <p>Sohbet listesi</p>
      <button onClick={() => onSelect({ publicId: ids[0], peer: { displayName: 'Ada' } })}>
        Ada ile sohbet
      </button>
    </>
  ),
}));
const ids = [1, 2, 3].map((n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`);
let desktop = true;
function Controls() {
  const messenger = useMessenger()!;
  return (
    <>
      {ids.map((id, index) => (
        <button key={id} onClick={() => messenger.open(id)}>
          Aç {index}
        </button>
      ))}
      <a href={conversationPath('tr', ids[0]!)}>Sohbet bağlantısı</a>
    </>
  );
}
function mount() {
  return render(
    <MessengerProvider locale="tr" unreadCount={3}>
      <Controls />
    </MessengerProvider>,
  );
}
beforeEach(() => {
  desktop = true;
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1440 });
  window.matchMedia = vi.fn().mockImplementation(() => ({ matches: desktop }));
});
describe('desktop and mobile messenger', () => {
  it('keeps drafts when chats overflow or minimize, while only two threads are active', () => {
    const view = mount();
    for (let n = 0; n < 3; n++) fireEvent.click(screen.getByRole('button', { name: `Aç ${n}` }));
    const threads = view.container.querySelectorAll('textarea');
    expect(threads).toHaveLength(3);
    expect([...threads].map((node) => node.dataset.active)).toEqual(['false', 'true', 'true']);
    expect(screen.getByText('Diğer açık sohbetler (1)')).toBeInTheDocument();
    fireEvent.change(threads[2]!, { target: { value: 'Kaybolmasın' } });
    fireEvent.click(screen.getAllByRole('button', { name: /Küçült:/ })[1]!);
    expect(threads[2]).toHaveAttribute('data-active', 'false');
    fireEvent.click(screen.getByRole('button', { name: /Sohbeti aç:/ }));
    expect(threads[2]).toHaveValue('Kaybolmasın');
    expect(threads[2]).toHaveAttribute('data-active', 'true');
    fireEvent.click(screen.getAllByRole('button', { name: /Kapat:/ })[1]!);
    expect(view.container.querySelectorAll('textarea')).toHaveLength(2);
  });

  it('adapts to a narrow desktop without overlapping three full panels', () => {
    const view = mount();
    fireEvent.click(screen.getByRole('button', { name: 'Aç 0' }));
    fireEvent.click(screen.getByRole('button', { name: 'Aç 1' }));
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 900 });
    fireEvent(window, new Event('resize'));
    expect(view.container.querySelectorAll('textarea[data-active="true"]')).toHaveLength(1);
  });

  it('opens the same messenger on mobile and preserves drafts across back and close', () => {
    desktop = false;
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });
    const view = mount();
    const trigger = screen.getByRole('button', { name: 'Aç 0' });
    trigger.focus();
    fireEvent.click(trigger);
    let dialog = screen.getByRole('dialog', { name: 'Mesajlar' });
    const draft = within(dialog).getByRole('textbox');
    fireEvent.change(draft, { target: { value: 'Mobil taslak' } });
    expect(draft).toHaveAttribute('data-active', 'true');
    expect(document.body.style.overflow).toBe('hidden');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Geri' }));
    expect(draft).toHaveAttribute('data-active', 'false');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Ada ile sohbet' }));
    expect(draft).toHaveValue('Mobil taslak');
    expect(draft).toHaveAttribute('data-active', 'true');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.body.style.overflow).not.toBe('hidden');
    expect(trigger).toHaveFocus();
    expect(view.container.querySelectorAll('textarea')).toHaveLength(1);

    const link = screen.getByRole('link', { name: 'Sohbet bağlantısı' });
    const click = new MouseEvent('click', { bubbles: true, cancelable: true });
    let intercepted = true;
    // Observe after the provider's document-capture handler, then prevent
    // jsdom's unsupported real navigation without changing what we assert.
    link.addEventListener(
      'click',
      (event) => {
        intercepted = event.defaultPrevented;
        event.preventDefault();
      },
      { once: true },
    );
    fireEvent(link, click);
    expect(intercepted).toBe(true);
    dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('textbox')).toHaveValue('Mobil taslak');
  });

  it('preserves modified clicks on mobile', () => {
    desktop = false;
    mount();
    const click = new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true });
    const link = screen.getByRole('link', { name: 'Sohbet bağlantısı' });
    let intercepted = true;
    link.addEventListener(
      'click',
      (event) => {
        intercepted = event.defaultPrevented;
        event.preventDefault();
      },
      { once: true },
    );
    link.dispatchEvent(click);
    expect(intercepted).toBe(false);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('opens a searchable list from the desktop launcher', () => {
    mount();
    fireEvent.click(screen.getByRole('button', { name: /Mesajlar/ }));
    const list = screen.getByRole('region', { name: 'Mesajlar' });
    expect(within(list).getByText('Sohbet listesi')).toBeInTheDocument();
    expect(within(list).getByRole('link', { name: 'Tüm mesajlar' })).toHaveAttribute(
      'href',
      '/mesajlar',
    );
  });
});
