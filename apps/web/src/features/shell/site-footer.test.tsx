import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SiteFooter } from './site-footer';

describe('SiteFooter', () => {
  it('renders help and legal routes once and the single combined payment logo', () => {
    render(<SiteFooter />);
    const footer = screen.getByRole('contentinfo');
    const nav = within(footer).getByRole('navigation', { name: 'Kurumsal ve yasal bilgiler' });
    const expected = [
      ['Yardım ve iletişim', '/yardim'],
      ['Hakkımızda', '/hakkimizda'],
      ['Teslimat ve İade Şartları', '/teslimat-ve-iade'],
      ['Gizlilik', '/gizlilik'],
      ['Çerez Politikası', '/cerez-politikasi'],
      ['Mesafeli Satış Sözleşmesi', '/mesafeli-satis-sozlesmesi'],
    ] as const;
    expect(within(nav).getAllByRole('link')).toHaveLength(expected.length);
    for (const [label, href] of expected) {
      expect(within(nav).getByRole('link', { name: label })).toHaveAttribute('href', href);
    }
    expect(within(footer).queryByText('Kartla ödeme')).not.toBeInTheDocument();
    expect(within(footer).getAllByRole('img')).toHaveLength(1);
    const logo = within(footer).getByRole('img', { name: 'Visa, MasterCard ve iyzico ile Öde' });
    expect(logo).toHaveProperty('src', new URL('/iyzico-ile-ode.svg', window.location.href).href);
    expect(logo).toBeVisible();
    expect(within(footer).queryByText('Visa')).not.toBeInTheDocument();
    expect(within(footer).queryByText('MasterCard')).not.toBeInTheDocument();
  });
});
