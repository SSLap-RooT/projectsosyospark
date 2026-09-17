import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SiteFooter } from './site-footer';

describe('SiteFooter', () => {
  it('renders all four public routes once and compact card branding', () => {
    render(<SiteFooter />);
    const footer = screen.getByRole('contentinfo');
    const nav = within(footer).getByRole('navigation', { name: 'Kurumsal ve yasal bilgiler' });
    const expected = [
      ['Hakkımızda', '/hakkimizda'],
      ['Teslimat ve İade Şartları', '/teslimat-ve-iade'],
      ['Gizlilik', '/gizlilik'],
      ['Mesafeli Satış Sözleşmesi', '/mesafeli-satis-sozlesmesi'],
    ];
    expect(within(nav).getAllByRole('link')).toHaveLength(expected.length);
    for (const [label, href] of expected) {
      expect(within(nav).getByRole('link', { name: label })).toHaveAttribute('href', href);
    }
    expect(within(footer).getByText('Kartla ödeme')).toBeInTheDocument();
    expect(within(footer).getByRole('img', { name: 'Visa' })).toBeInTheDocument();
    expect(within(footer).getByRole('img', { name: 'MasterCard' })).toBeInTheDocument();
  });
});
