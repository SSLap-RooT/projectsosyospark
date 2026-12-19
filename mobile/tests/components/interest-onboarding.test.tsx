import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react-native';
import { InterestOnboarding } from '../../src/onboarding';
import { api } from '../../src/runtime';
import { ThemeProvider } from '../../src/ui';

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(),
}));
jest.mock('../../src/runtime', () => ({ api: jest.fn() }));
jest.mock('../../src/forms', () => ({ SelectField: () => null, f: { text: {} } }));

const interests = Array.from({ length: 16 }, (_, index) => ({
  publicId: `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
  categoryPublicId: index < 14 ? 'one' : 'two',
  categoryName: index < 14 ? 'Sanat' : 'Spor',
  name: `Alan ${index}`,
  mandatory: index === 0,
  selected: index < 13,
}));
async function open() {
  const onComplete = jest.fn();
  jest
    .mocked(api)
    .mockReset()
    .mockResolvedValueOnce({ interests })
    .mockResolvedValueOnce({ interests })
    .mockResolvedValueOnce({ user: { id: 'member' } });
  await render(
    <ThemeProvider>
      <InterestOnboarding onComplete={onComplete} />
    </ThemeProvider>,
  );
  await screen.findByText('Sanat');
  return onComplete;
}
test('selects all categories at once, clears optional selections only and finishes without stepping through all categories', async () => {
  const complete = await open();
  expect(screen.getByText('12 isteğe bağlı seçim')).toBeOnTheScreen();
  await fireEvent.press(screen.getByText('Tüm ilgi alanlarını seç'));
  expect(screen.getByText('15 isteğe bağlı seçim')).toBeOnTheScreen();
  expect(api).toHaveBeenCalledTimes(1);
  await fireEvent.press(screen.getByText('Seçimleri temizle'));
  expect(screen.getByText('0 isteğe bağlı seçim')).toBeOnTheScreen();
  expect(screen.getByRole('checkbox', { name: /Alan 0/ })).toBeDisabled();
  expect(screen.getByRole('checkbox', { name: /Alan 0/ })).toBeChecked();
  await fireEvent.press(screen.getByText('Tüm ilgi alanlarını seç'));
  await fireEvent.press(screen.getByText('Seçtiklerimle bitir'));
  await waitFor(() => expect(complete).toHaveBeenCalledWith({ id: 'member' }));
  expect(api).toHaveBeenCalledWith('/api/v1/survey/selection', {
    method: 'POST',
    body: { interestPublicIds: interests.slice(1).map((i) => i.publicId) },
  });
});
test('continues selecting by hand after twelve choices and allows exceptions after bulk selection', async () => {
  await open();
  await fireEvent.press(screen.getByText('Alan 13'));
  expect(screen.getByText('13 isteğe bağlı seçim')).toBeOnTheScreen();
  await fireEvent.press(screen.getByText('Devam'));
  await fireEvent.press(screen.getByText('Tüm ilgi alanlarını seç'));
  await fireEvent.press(screen.getByText('Alan 15'));
  await fireEvent.press(screen.getByText('Platforma devam et'));
  expect(api).toHaveBeenCalledWith('/api/v1/survey/selection', {
    method: 'POST',
    body: { interestPublicIds: interests.slice(1, -1).map((i) => i.publicId) },
  });
});
