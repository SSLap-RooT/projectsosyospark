import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { ThemeProvider } from '../../src/ui';
import { BusinessHandleField } from '../../src/business-handle';
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => {}),
}));
test('business handle preview matches the public URL and warns before saving Turkish characters', async () => {
  const field = (value: string) => (
    <ThemeProvider>
      <BusinessHandleField value={value} onChange={jest.fn()} disabled={false} current="biz_123" />
    </ThemeProvider>
  );
  const view = await render(field('İşletme'));
  expect(screen.getByText(/Türkçe karakter/)).toBeOnTheScreen();
  await view.rerender(field('@Ada-Kafe'));
  expect(screen.queryByText(/Türkçe karakter/)).toBeNull();
  expect(screen.getByText(/@ada-kafe .*sosyospark.com\/isletmeler\/ada-kafe/)).toBeOnTheScreen();
});
