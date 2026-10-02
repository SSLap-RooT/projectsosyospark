import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { getMessages } from '../locale';
import { copy } from './admin-copy';
import { DecisionBar, LoadMoreButton, QueueShell, useRowReasons } from './admin-queue';

/*
 * Kuyruk iskeletinin üç durumu (yetki yok / hata / boş) birbirine karışmamalı:
 * hata varken "kayıt yok" demek yanıltıcıdır. `useRowReasons` ise karar
 * gerekçesini satır bazında tutar; paylaşılan tek kutu, bir satıra yazılan
 * metnin başka bir kayda işlenmesine yol açıyordu.
 */

describe('useRowReasons', () => {
  function ReasonsProbe() {
    const { get, set, clear } = useRowReasons();
    return (
      <div>
        <output data-testid="a">{get('a')}</output>
        <output data-testid="b">{get('b')}</output>
        <button type="button" onClick={() => set('a', 'ilk gerekçe')}>
          a yaz
        </button>
        <button type="button" onClick={() => set('b', 'ikinci gerekçe')}>
          b yaz
        </button>
        <button type="button" onClick={() => clear('a')}>
          a temizle
        </button>
      </div>
    );
  }

  it('gerekçeleri satır bazında ayrı tutar', () => {
    render(<ReasonsProbe />);

    expect(screen.getByTestId('a')).toHaveTextContent('');
    expect(screen.getByTestId('b')).toHaveTextContent('');

    fireEvent.click(screen.getByRole('button', { name: 'a yaz' }));
    expect(screen.getByTestId('a')).toHaveTextContent('ilk gerekçe');
    expect(screen.getByTestId('b')).toHaveTextContent('');

    fireEvent.click(screen.getByRole('button', { name: 'b yaz' }));
    expect(screen.getByTestId('a')).toHaveTextContent('ilk gerekçe');
    expect(screen.getByTestId('b')).toHaveTextContent('ikinci gerekçe');

    fireEvent.click(screen.getByRole('button', { name: 'a temizle' }));
    expect(screen.getByTestId('a')).toHaveTextContent('');
    expect(screen.getByTestId('b')).toHaveTextContent('ikinci gerekçe');
  });
});

describe('QueueShell', () => {
  const base = {
    locale: 'tr' as const,
    forbidden: false,
    error: null,
    emptyTitle: 'Kayıt yok',
    onRetry: () => {},
    children: <p>Kayıt satırı</p>,
  };

  it('yetki yoksa listeyi hiç çizmez', () => {
    const messages = getMessages('tr');
    render(<QueueShell {...base} forbidden items={[]} />);

    expect(screen.getByText(messages.shell.forbiddenTitle)).toBeInTheDocument();
    expect(screen.queryByText('Kayıt satırı')).not.toBeInTheDocument();
    expect(screen.queryByText('Kayıt yok')).not.toBeInTheDocument();
  });

  it('hata varken boş durumu göstermez ve yeniden dene sunar', () => {
    const messages = getMessages('tr');
    render(<QueueShell {...base} error="Liste yüklenemedi" items={[]} />);

    expect(screen.getByRole('alert')).toHaveTextContent('Liste yüklenemedi');
    expect(screen.queryByText('Kayıt yok')).not.toBeInTheDocument();
    expect(screen.queryByText('Kayıt satırı')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: messages.shell.retry })).toBeInTheDocument();
  });

  it('liste gelmeden iskeleti gösterir', () => {
    const { container } = render(<QueueShell {...base} items={null} />);

    expect(container.querySelector('.ss-skeleton')).not.toBeNull();
    expect(screen.queryByText('Kayıt yok')).not.toBeInTheDocument();
  });

  it('boş liste ile dolu listeyi ayırır', () => {
    const { unmount } = render(<QueueShell {...base} items={[]} />);
    expect(screen.getByText('Kayıt yok')).toBeInTheDocument();
    expect(screen.queryByText('Kayıt satırı')).not.toBeInTheDocument();
    unmount();

    render(<QueueShell {...base} items={[{ id: '1' }]} />);
    expect(screen.getByText('Kayıt satırı')).toBeInTheDocument();
    expect(screen.queryByText('Kayıt yok')).not.toBeInTheDocument();
  });

  it('panel başlığı verilmediğinde boş bir başlık çizmez', () => {
    const { container } = render(<QueueShell {...base} items={[{ id: '1' }]} />);

    expect(container.querySelectorAll('h1, h2, h3, h4, h5, h6')).toHaveLength(0);
  });

  it('sayımı yalnız hata yokken gösterir', () => {
    const count = `1 ${copy.tr.itemsListed}`;
    const { unmount } = render(<QueueShell {...base} items={[{ id: '1' }]} />);
    expect(screen.getByText(count)).toBeInTheDocument();
    unmount();

    render(<QueueShell {...base} error="Liste yüklenemedi" items={[]} />);
    expect(screen.queryByText(count)).not.toBeInTheDocument();
  });
});

describe('DecisionBar', () => {
  it('gerekçeyi yazar ve meşgulken kilitler', () => {
    const onReason = vi.fn();
    const { unmount } = render(
      <DecisionBar
        t={{ reason: 'Gerekçe' }}
        busy={false}
        reason=""
        onReason={onReason}
        actions={<button type="button">Onayla</button>}
      />,
    );

    fireEvent.change(screen.getByLabelText('Gerekçe'), { target: { value: 'uygun' } });
    expect(onReason).toHaveBeenCalledWith('uygun');
    unmount();

    render(
      <DecisionBar
        t={{ reason: 'Gerekçe' }}
        busy
        reason="uygun"
        onReason={onReason}
        actions={<button type="button">Onayla</button>}
      />,
    );
    expect(screen.getByLabelText('Gerekçe')).toBeDisabled();
  });
});

describe('LoadMoreButton', () => {
  it('yüklenirken etiketi değiştirir ve düğmeyi kilitler', () => {
    const onClick = vi.fn();
    const { unmount } = render(
      <LoadMoreButton
        t={{ loadMore: 'Daha fazla', loading: 'Yükleniyor' }}
        loading={false}
        onClick={onClick}
      />,
    );

    const button = screen.getByRole('button', { name: 'Daha fazla' });
    expect(button).toBeEnabled();
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
    unmount();

    render(
      <LoadMoreButton
        t={{ loadMore: 'Daha fazla', loading: 'Yükleniyor' }}
        loading
        onClick={onClick}
      />,
    );
    expect(screen.getByRole('button', { name: 'Yükleniyor' })).toBeDisabled();
  });
});
