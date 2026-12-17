import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react-native';
import { eventLocalDay } from '@sosyospark/contracts';
import { NativeCalendarPage } from '../../src/calendar-page';
import { ThemeProvider } from '../../src/ui';
import { AppContext, type AppContextValue } from '../../src/app-context';
jest.mock('../../src/reference-api/calendar', () => ({
  fetchCalendar: async () => ({ events: [], nextCursor: null }),
}));
jest.mock('../../src/explore', () => ({ NativeEventCard: () => null }));
test('marks today even without events and returns to it across months', async () => {
  await render(
    <ThemeProvider>
      <AppContext.Provider
        value={{ navigate: jest.fn(), revision: 0 } as unknown as AppContextValue}
      >
        <NativeCalendarPage />
      </AppContext.Provider>
    </ThemeProvider>,
  );
  const today = 'Bugün · ' + Number(eventLocalDay().slice(-2)) + ' · 0 etkinlik';
  expect(await screen.findByLabelText(today)).toBeTruthy();
  await fireEvent.press(screen.getByText('Sonraki ay'));
  await screen.findByText('Önceki ay');
  expect(screen.queryByLabelText(today)).toBeNull();
  await fireEvent.press(screen.getByText('Bugün'));
  expect((await screen.findByLabelText(today)).props.accessibilityState.selected).toBe(true);
});
