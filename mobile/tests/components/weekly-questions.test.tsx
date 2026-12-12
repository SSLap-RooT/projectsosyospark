import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { WeeklyQuestion } from '@sosyospark/contracts';
import { AppContext, type AppContextValue } from '../../src/app-context';
import { ThemeProvider } from '../../src/ui';
import {
  CurrentWeeklyQuestions,
  NativeWeeklyStrip,
  WeeklyQuestionPage,
} from '../../src/weekly-questions';
import { api } from '../../src/runtime';

jest.mock('../../src/runtime', () => ({ api: jest.fn() }));
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => {}),
}));
const question: WeeklyQuestion = {
  id: '03b41c49-3401-4269-b6d6-42d0439416f0',
  districtId: 'district',
  district: 'İstanbul · Kadıköy',
  provinceSlug: 'istanbul',
  districtSlug: 'kadikoy',
  question: 'Yeni park nerede olmalı?',
  active: true,
  closedAt: null,
  totalVotes: 0,
  viewerOptionId: null,
  options: [
    { id: 'o1', body: 'Merkez', votes: 0 },
    { id: 'o2', body: 'Sahil', votes: 0 },
  ],
};
const navigate = jest.fn();
const provider = (child: React.ReactNode, accountKind = 'member') => (
  <ThemeProvider>
    <AppContext.Provider
      value={
        {
          user: { id: 'viewer', accountKind, location: { districtId: 'district' } },
          navigate,
          revision: 0,
        } as unknown as AppContextValue
      }
    >
      {child}
    </AppContext.Provider>
  </ThemeProvider>
);

test('the current-question list renders its array response and refreshes after a recorded vote', async () => {
  jest
    .mocked(api)
    .mockResolvedValueOnce([question])
    .mockResolvedValueOnce({ ...question, totalVotes: 1, viewerOptionId: 'o1' })
    .mockResolvedValueOnce([{ ...question, totalVotes: 1, viewerOptionId: 'o1' }]);
  await render(provider(<CurrentWeeklyQuestions />));
  await waitFor(() => expect(screen.getByText(question.question)).toBeOnTheScreen());
  await fireEvent.press(screen.getByRole('button', { name: 'Merkez · 0' }));
  await waitFor(() =>
    expect(api).toHaveBeenCalledWith(`/api/v1/neighborhood/weekly/${question.id}/vote`, {
      method: 'POST',
      body: { optionId: 'o1' },
    }),
  );
  await waitFor(() => expect(screen.getByRole('button', { name: 'Merkez · 0' })).toBeDisabled());
});
test('the feed shortcut opens the native question route', async () => {
  jest.mocked(api).mockResolvedValueOnce([question]);
  await render(provider(<NativeWeeklyStrip />));
  await waitFor(() =>
    expect(
      screen.getByRole('button', { name: `İlçenin haftalık sorusu · ${question.question}` }),
    ).toBeOnTheScreen(),
  );
  await fireEvent.press(
    screen.getByRole('button', { name: `İlçenin haftalık sorusu · ${question.question}` }),
  );
  expect(navigate).toHaveBeenCalledWith({ name: 'districtQuestion', id: question.id });
});
test('an operator can view the public question without calling member-only routes or voting', async () => {
  jest.mocked(api).mockResolvedValueOnce([question]);
  await render(provider(<WeeklyQuestionPage id={question.id} />, 'business'));
  await waitFor(() => expect(screen.getByText(question.question)).toBeOnTheScreen());
  expect(api).toHaveBeenCalledWith(`/api/v1/public/weekly-questions?post=${question.id}`);
  expect(screen.getByRole('button', { name: 'Merkez · 0' })).toBeDisabled();
});
test('an absent public question has an explicit empty state', async () => {
  jest.mocked(api).mockResolvedValueOnce([]);
  await render(provider(<WeeklyQuestionPage id={question.id} />, 'institution'));
  await waitFor(() => expect(screen.getByText('Soru bulunamadı.')).toBeOnTheScreen());
});
