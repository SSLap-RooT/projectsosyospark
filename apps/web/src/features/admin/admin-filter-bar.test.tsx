import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { getMessages } from '../locale';
import { AdminFilterBar, statusOptions } from './admin-filter-bar';

/*
 * Filtre şeridi 11 yönetim sayfasının ortak parçası. `statusOptions` ham enum
 * değerini ekrana basmamalı: etiketi olmayan bir durum kodu kullanıcıya
 * `payment_pending` gibi bir kod göstermemeli.
 */

describe('statusOptions', () => {
  it('başa "tümü" seçeneğini koyar ve kodları etiketler', () => {
    const messages = getMessages('tr');
    const options = statusOptions(['draft', 'published'], messages, 'Tümü', 'Bilinmeyen durum');

    expect(options[0]).toEqual({ value: '', label: 'Tümü' });
    expect(options[1]).toEqual({ value: 'draft', label: messages.states.draft });
    expect(options[2]).toEqual({ value: 'published', label: messages.states.published });
  });

  it('etiketi olmayan kodu ham hâliyle göstermez', () => {
    const messages = getMessages('tr');
    const options = statusOptions(['kesinlikle_yok'], messages, 'Tümü', 'Bilinmeyen durum');

    expect(options[1]).toEqual({ value: 'kesinlikle_yok', label: 'Bilinmeyen durum' });
    expect(options.map((option) => option.label)).not.toContain('kesinlikle yok');
  });
});

describe('AdminFilterBar', () => {
  it('her filtreyi etiketiyle çizer ve seçimi bildirir', () => {
    const onChange = vi.fn();
    render(
      <AdminFilterBar
        filters={[
          {
            id: 'status',
            label: 'Durum',
            value: 'draft',
            options: [
              { value: '', label: 'Tümü' },
              { value: 'draft', label: 'Taslak' },
            ],
            onChange,
          },
        ]}
      />,
    );

    const select = screen.getByLabelText('Durum');
    expect(select).toHaveValue('draft');

    fireEvent.change(select, { target: { value: '' } });
    expect(onChange).toHaveBeenCalledWith('');
  });

  it('ek eylemleri filtre şeridinin içinde tutar', () => {
    const { unmount } = render(
      <AdminFilterBar filters={[]} actions={<button type="button">Yenile</button>} />,
    );
    const actions = screen
      .getByRole('button', { name: 'Yenile' })
      .closest('.adm-filterbar__actions');
    expect(actions).not.toBeNull();
    expect(actions?.closest('.adm-filterbar')).not.toBeNull();
    unmount();

    render(<AdminFilterBar filters={[]} />);
    expect(screen.queryByRole('button', { name: 'Yenile' })).not.toBeInTheDocument();
    expect(document.querySelector('.adm-filterbar__actions')).toBeNull();
  });

  it('birden çok filtreyi bağımsız çizer', () => {
    render(
      <AdminFilterBar
        filters={[
          {
            id: 'status',
            label: 'Durum',
            value: '',
            options: [{ value: '', label: 'Tümü' }],
            onChange: () => {},
          },
          {
            id: 'type',
            label: 'Tür',
            value: '',
            options: [{ value: '', label: 'Tümü' }],
            onChange: () => {},
          },
        ]}
      />,
    );

    const bar = document.querySelector('.adm-filterbar');
    expect(bar).not.toBeNull();
    expect(within(bar as HTMLElement).getAllByRole('combobox')).toHaveLength(2);
  });
});
