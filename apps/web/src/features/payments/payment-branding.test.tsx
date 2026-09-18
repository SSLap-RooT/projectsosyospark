import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { IyzicoPaymentBrand } from './payment-branding';

describe('Payment branding', () => {
  it('renders only the combined local logo with meaningful alt text and its original aspect ratio', () => {
    const { container } = render(<IyzicoPaymentBrand />);
    const image = screen.getByRole('img', { name: 'Visa, MasterCard ve iyzico ile Öde' });
    expect(container.querySelectorAll('img')).toHaveLength(1);
    expect(image).toHaveProperty('src', new URL('/iyzico-ile-ode.svg', window.location.href).href);
    expect(image).toHaveAttribute('width', '429');
    expect(image).toHaveAttribute('height', '32');
    expect(image).toBeVisible();
    expect(screen.queryByText('Visa')).not.toBeInTheDocument();
    expect(screen.queryByText('MasterCard')).not.toBeInTheDocument();
    expect(screen.queryByText('Ödeme sağlayıcısı: iyzico')).not.toBeInTheDocument();
  });

  it('replaces a failed logo with provider information, not individual or imitation brands', () => {
    const { container } = render(<IyzicoPaymentBrand />);
    fireEvent.error(screen.getByRole('img'));
    expect(container.querySelector('img')).toBeNull();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.getByText('Ödeme sağlayıcısı: iyzico')).toBeVisible();
    expect(screen.queryByText('Visa')).not.toBeInTheDocument();
    expect(screen.queryByText('MasterCard')).not.toBeInTheDocument();
  });

  it('has the actual combined SVG in the public root', () => {
    const svg = readFileSync(path.resolve(process.cwd(), 'public/iyzico-ile-ode.svg'), 'utf8');
    const document = new DOMParser().parseFromString(svg, 'image/svg+xml');
    expect(document.querySelector('parsererror')).toBeNull();
    expect(document.documentElement.tagName).toBe('svg');
    expect(document.documentElement.getAttribute('viewBox')).toBe('0 0 429 32');
  });
});
