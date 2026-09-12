import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import OfflinePage from './page';

describe('Offline page', () => {
  it('renders offline messaging and recovery link', () => {
    render(<OfflinePage />);
    expect(screen.getByRole('heading', { name: /Çevrimdışısınız/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Önizlemeye dön/i })).toHaveAttribute(
      'href',
      '/antalya/muratpasa',
    );
  });
});
