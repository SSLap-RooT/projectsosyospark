import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { getMessages } from '../locale';
import { TopbarSearch } from './topbar-search';
import { searchPeople } from '../social/social-api';
vi.mock('../social/social-api', () => ({ searchPeople: vi.fn(async () => []) }));
vi.mock('../discover/discover-api', () => ({
  fetchCityDiscover: vi.fn(async (category: string) => ({
    events: category === 'events' ? [{ title: 'Koşu', slug: 'kosu' }] : [],
    groups: [],
    businesses: [],
  })),
}));
afterEach(cleanup);
it('opens the full results on Enter while arrow navigation targets one link', async () => {
  render(<TopbarSearch messages={getMessages('tr')} locale="tr" />);
  const field = screen.getByRole('combobox');
  fireEvent.change(field, { target: { value: 'Koşu' } });
  const row = await screen.findByRole('link', { name: 'Etkinlik · Koşu' });
  fireEvent.keyDown(field, { key: 'ArrowDown' });
  expect(row).toHaveFocus();
  fireEvent.keyDown(row, { key: 'ArrowUp' });
  expect(field).toHaveFocus();
  fireEvent.keyDown(field, { key: 'Enter' });
  expect(await screen.findByRole('dialog', { name: /Arama sonuçları/ })).toBeInTheDocument();
  expect(await screen.findByRole('link', { name: 'Etkinlik · Koşu' })).toHaveAttribute(
    'href',
    row.getAttribute('href'),
  );
});
it('reports a search failure separately from empty results', async () => {
  vi.mocked(searchPeople).mockRejectedValueOnce(new Error('offline'));
  render(<TopbarSearch messages={getMessages('tr')} locale="tr" />);
  fireEvent.change(screen.getByRole('combobox'), { target: { value: 'Koşu' } });
  expect(await screen.findByRole('alert')).toHaveTextContent('Sonuçlar alınamadı');
});
