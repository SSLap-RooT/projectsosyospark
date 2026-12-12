import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Pages } from '../../src/screen-kit';
import { ThemeProvider, Txt } from '../../src/ui';

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => {}),
}));
const row = (id: string) => ({ id });
const nearBottom = {
  nativeEvent: {
    contentOffset: { y: 700 },
    layoutMeasurement: { height: 600 },
    contentSize: { height: 1400 },
  },
};
const farFromBottom = {
  nativeEvent: {
    contentOffset: { y: 0 },
    layoutMeasurement: { height: 600 },
    contentSize: { height: 1400 },
  },
};
const feed = (load: jest.Mock) => (
  <ThemeProvider>
    <Pages
      autoLoadMore
      identity="feed"
      load={load}
      itemKey={(i) => i.id}
      empty="Empty"
      render={(item) => <Txt>{item.id}</Txt>}
    />
  </ThemeProvider>
);
test('scrolling loads one cursor at a time, retains old posts and deduplicates overlap', async () => {
  let release: (page: unknown) => void = () => {};
  const load = jest
    .fn()
    .mockResolvedValueOnce({ items: [row('a'), row('b')], nextCursor: 'page-2' })
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          release = resolve;
        }),
    )
    .mockResolvedValueOnce({ items: [row('d')], nextCursor: null });
  await render(feed(load));
  await waitFor(() => expect(screen.getByText('a')).toBeOnTheScreen());
  expect(screen.queryByRole('button', { name: /Daha fazla/ })).toBeNull();
  const scroll = screen.getByLabelText('Ana akış');
  await fireEvent.scroll(scroll, farFromBottom);
  expect(load).toHaveBeenCalledTimes(1);
  await fireEvent.scroll(scroll, nearBottom);
  await fireEvent.scroll(scroll, nearBottom);
  expect(load).toHaveBeenCalledTimes(2);
  expect(load.mock.calls[1][0]).toBe('page-2');
  await act(async () => release({ items: [row('b'), row('c')], nextCursor: 'page-3' }));
  expect(screen.getAllByText('b')).toHaveLength(1);
  expect(screen.getByText('a')).toBeOnTheScreen();
  expect(screen.getByText('c')).toBeOnTheScreen();
  await fireEvent.scroll(scroll, nearBottom);
  await waitFor(() => expect(screen.getByText('d')).toBeOnTheScreen());
  await fireEvent.scroll(scroll, nearBottom);
  expect(load).toHaveBeenCalledTimes(3);
});
test('a failed automatic page waits for explicit retry and preserves visible posts', async () => {
  const load = jest
    .fn()
    .mockResolvedValueOnce({ items: [row('a')], nextCursor: 'next' })
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({ items: [row('b')], nextCursor: null });
  await render(feed(load));
  await waitFor(() => expect(screen.getByText('a')).toBeOnTheScreen());
  const scroll = screen.getByLabelText('Ana akış');
  await fireEvent.scroll(scroll, nearBottom);
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Tekrar dene' })).toBeOnTheScreen(),
  );
  await fireEvent.scroll(scroll, nearBottom);
  expect(load).toHaveBeenCalledTimes(2);
  expect(screen.getByText('a')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Tekrar dene' }));
  await waitFor(() => expect(screen.getByText('b')).toBeOnTheScreen());
});
test('a repeated cursor cannot cause an endless request loop', async () => {
  const load = jest
    .fn()
    .mockResolvedValueOnce({ items: [row('a')], nextCursor: 'same' })
    .mockResolvedValueOnce({ items: [row('b')], nextCursor: 'same' });
  await render(feed(load));
  await waitFor(() => expect(screen.getByText('a')).toBeOnTheScreen());
  const scroll = screen.getByLabelText('Ana akış');
  await fireEvent.scroll(scroll, nearBottom);
  await waitFor(() => expect(screen.getByText('b')).toBeOnTheScreen());
  await fireEvent.scroll(scroll, nearBottom);
  expect(load).toHaveBeenCalledTimes(2);
});
