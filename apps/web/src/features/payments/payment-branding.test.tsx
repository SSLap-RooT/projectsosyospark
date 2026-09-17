import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CardPaymentBrands, IyzicoPaymentBrand } from './payment-branding';

describe('Payment branding', () => {
  it('uses only the three agreed local asset paths with hidden pending images and visible fallback text', () => {
    const { container } = render(
      <>
        <CardPaymentBrands />
        <IyzicoPaymentBrand />
      </>,
    );
    const images = [...container.querySelectorAll('img')];
    // Next/Image can normalize src to an absolute URL; still require the exact local assets.
    expect(images.map((image) => image.src)).toEqual(
      ['/payment/visa.svg', '/payment/mastercard.svg', '/payment/iyzico-ile-ode.svg'].map(
        (path) => new URL(path, window.location.href).href,
      ),
    );
    images.forEach((image) => expect(image).not.toBeVisible());
    for (const label of ['Visa', 'MasterCard', 'iyzico ile Öde']) {
      expect(screen.getByRole('img', { name: label })).toBeVisible();
      expect(screen.getByText(label)).toBeVisible();
    }
  });

  it('removes failed images while retaining accessible text for every missing asset', () => {
    const { container } = render(
      <>
        <CardPaymentBrands />
        <IyzicoPaymentBrand />
      </>,
    );
    container.querySelectorAll('img').forEach((image) => fireEvent.error(image));
    expect(container.querySelector('img')).toBeNull();
    for (const label of ['Visa', 'MasterCard', 'iyzico ile Öde']) {
      expect(screen.getByText(label)).toBeVisible();
      expect(screen.getByRole('img', { name: label })).toBeVisible();
    }
  });

  it('reveals only successfully loaded assets and keeps fallback for the others', async () => {
    const { container } = render(<CardPaymentBrands />);
    const image = container.querySelector('img');
    if (!image) throw new Error('Expected a pending local image');
    fireEvent.load(image);
    // Next/Image invokes onLoad asynchronously after its decode promise settles.
    await waitFor(() => expect(image).toBeVisible());
    expect(within(screen.getByRole('img', { name: 'Visa' })).queryByText('Visa')).toBeNull();
    expect(screen.getByText('MasterCard')).toBeVisible();
    expect(within(screen.getByRole('img', { name: 'MasterCard' })).getByAltText('')).not.toBeVisible();
    fireEvent.error(image);
    expect(screen.getByText('Visa')).toBeVisible();
    expect(image).not.toBeInTheDocument();
  });
});
