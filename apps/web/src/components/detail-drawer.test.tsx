import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState, type ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { DetailDrawer, DetailTrigger, type DetailDrawerProps } from './detail-drawer';

/*
 * `DetailDrawer` yönetim listelerinin tek ayrıntı yüzeyi. Yükleme/hata/boş
 * durumlarının içeriği **gizlemesi** ve altbilginin kaydırma bölgesinin dışında
 * kalması sayfaların karar düğmelerini doğru yere koymasını sağlar; bu yüzden
 * sözleşme testle sabitlenir.
 */

function Harness({
  children,
  trigger,
  ...props
}: Omit<DetailDrawerProps, 'open' | 'onOpenChange' | 'title'> & { children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <DetailDrawer
      {...props}
      open={open}
      onOpenChange={setOpen}
      title="Kayıt ayrıntısı"
      trigger={trigger ?? <DetailTrigger>Satırı aç</DetailTrigger>}
    >
      {children ?? <p>Kayıt içeriği</p>}
    </DetailDrawer>
  );
}

describe('DetailDrawer', () => {
  it('satırı ayrıntı tetikleyicisi yapar ve ARIA bağlarını kurar', () => {
    render(<Harness />);

    const trigger = screen.getByRole('button', { name: 'Satırı aç' });
    expect(trigger).toHaveAttribute('type', 'button');
    expect(trigger).toHaveClass('adm-row-trigger');
    expect(trigger).toHaveAttribute('aria-haspopup', 'dialog');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(trigger);

    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('dialog', { name: 'Kayıt ayrıntısı' })).toBeInTheDocument();
  });

  it('hata varken içeriği göstermez', () => {
    render(<Harness error="Kayıt yüklenemedi" />);
    fireEvent.click(screen.getByRole('button', { name: 'Satırı aç' }));

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('Kayıt yüklenemedi');
    expect(dialog).not.toHaveTextContent('Kayıt içeriği');
  });

  it('yeniden dene düğmesini yalnızca etiketiyle birlikte çizer', () => {
    const { unmount } = render(<Harness error="Kayıt yüklenemedi" />);
    fireEvent.click(screen.getByRole('button', { name: 'Satırı aç' }));
    expect(screen.queryByRole('button', { name: 'Yeniden dene' })).not.toBeInTheDocument();
    unmount();

    render(<Harness error="Kayıt yüklenemedi" onRetry={() => {}} retryLabel="Yeniden dene" />);
    fireEvent.click(screen.getByRole('button', { name: 'Satırı aç' }));
    expect(screen.getByRole('button', { name: 'Yeniden dene' })).toBeInTheDocument();
  });

  it('yükleme sırasında içerik yerine yükleme durumunu gösterir', () => {
    render(<Harness loading loadingLabel="Ayrıntı yükleniyor" />);
    fireEvent.click(screen.getByRole('button', { name: 'Satırı aç' }));

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('Ayrıntı yükleniyor');
    expect(dialog).not.toHaveTextContent('Kayıt içeriği');
  });

  it('boş kayıtta içerik yerine boş durum başlığını gösterir', () => {
    render(<Harness empty emptyTitle="Teklif yok" />);
    fireEvent.click(screen.getByRole('button', { name: 'Satırı aç' }));

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('Teklif yok');
    expect(dialog).not.toHaveTextContent('Kayıt içeriği');
  });

  it('altbilgiyi kaydırılan bölgenin dışında tutar', () => {
    render(
      <Harness footer={<button type="button">Kararı kaydet</button>}>
        <p>Kayıt içeriği</p>
      </Harness>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Satırı aç' }));

    const footer = screen
      .getByRole('button', { name: 'Kararı kaydet' })
      .closest('.adm-detail__foot');
    expect(footer).not.toBeNull();
    expect(footer?.closest('.adm-detail__scroll')).toBeNull();
    expect(document.querySelector('.adm-detail__scroll')).toHaveTextContent('Kayıt içeriği');
  });

  it('karar sonrası satır listeden düşerse odağı içerik bölgesine döndürür', async () => {
    function DecidingHarness() {
      const [open, setOpen] = useState(false);
      const [hasRow, setHasRow] = useState(true);
      return (
        <div>
          <main id="admin-main" tabIndex={-1} />
          <DetailDrawer
            open={open}
            onOpenChange={setOpen}
            title="Kayıt ayrıntısı"
            {...(hasRow ? { trigger: <DetailTrigger>Satırı aç</DetailTrigger> } : {})}
          >
            <button
              type="button"
              onClick={() => {
                setHasRow(false);
                setOpen(false);
              }}
            >
              Kararı kaydet
            </button>
          </DetailDrawer>
        </div>
      );
    }

    render(<DecidingHarness />);
    fireEvent.click(screen.getByRole('button', { name: 'Satırı aç' }));
    fireEvent.click(screen.getByRole('button', { name: 'Kararı kaydet' }));

    expect(screen.queryByRole('button', { name: 'Satırı aç' })).not.toBeInTheDocument();
    await waitFor(() => {
      expect(document.activeElement).toBe(document.getElementById('admin-main'));
    });
  });
});
