import { act, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import userEvent from '@testing-library/user-event';
import type { WeeklyQuestion } from '@sosyospark/contracts';
import { WeeklyQuestionDetail } from './weekly-poll';
import { WeeklyEditor } from './weekly';
const question: WeeklyQuestion = {
  id: 'q1',
  districtId: 'd1',
  district: 'Amasya · Merkez',
  provinceSlug: 'amasya',
  districtSlug: 'merkez',
  question: 'İlk nereyi gezelim?',
  options: [
    { id: 'o1', body: 'Kale', votes: 2 },
    { id: 'o2', body: 'Müze', votes: 2 },
  ],
  totalVotes: 4,
  viewerOptionId: null,
  active: true,
  closedAt: null,
};
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
describe('platform questions', () => {
  it('renders live public results without author or time and returns to the selected district', async () => {
    const events = new EventTarget();
    const close = vi.fn();
    vi.stubGlobal(
      'EventSource',
      class {
        addEventListener = events.addEventListener.bind(events);
        close = close;
      },
    );
    let current = question;
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: true, json: async () => [current] })),
    );
    const { unmount } = render(
      <WeeklyQuestionDetail
        id="q1"
        locale="tr"
        authenticated={false}
        canVote={false}
        homeHref="/amasya/merkez"
      />,
    );
    expect(await screen.findAllByText('50% · 2')).toHaveLength(2);
    expect(screen.getByText('SosyoSpark · Amasya · Merkez')).toBeInTheDocument();
    expect(screen.queryByRole('time')).toBeNull();
    expect(screen.getByRole('link', { name: 'Geri' })).toHaveAttribute('href', '/amasya/merkez');
    current = {
      ...question,
      totalVotes: 5,
      options: [{ ...question.options[0]!, votes: 3 }, question.options[1]!],
    };
    act(() => events.dispatchEvent(new Event('question-changed')));
    expect(await screen.findByText('60% · 3')).toBeInTheDocument();
    unmount();
    expect(close).toHaveBeenCalledTimes(1);
  });
  it('edits and removes a question through the administrator controls', async () => {
    const user = userEvent.setup();
    vi.spyOn(document, 'getElementById').mockReturnValue(null);
    const fetcher = vi.fn(async (url: string, init?: RequestInit) => ({
      ok: true,
      json: async () =>
        init?.method === 'POST'
          ? { ok: true }
          : url.endsWith('/districts')
            ? [{ id: 'd1', name: question.district }]
            : [question],
    }));
    vi.stubGlobal('fetch', fetcher);
    render(<WeeklyEditor locale="tr" />);
    await user.click(await screen.findByRole('button', { name: 'Düzenle' }));
    const field = screen.getByLabelText('Soru');
    await user.clear(field);
    await user.type(field, 'Başka nereleri gezelim?');
    await user.click(screen.getByRole('button', { name: 'Değişiklikleri kaydet' }));
    await waitFor(() =>
      expect(fetcher).toHaveBeenCalledWith(
        '/api/v1/admin/neighborhood/weekly/q1/edit',
        expect.objectContaining({
          body: JSON.stringify({
            question: 'Başka nereleri gezelim?',
            options: ['Kale', 'Müze'],
            resetVotes: false,
          }),
        }),
      ),
    );
    await user.click(screen.getByRole('button', { name: 'Sil' }));
    await user.click(screen.getByRole('button', { name: 'Anketi sil' }));
    await waitFor(() =>
      expect(fetcher).toHaveBeenCalledWith(
        '/api/v1/admin/neighborhood/weekly/q1/delete',
        expect.objectContaining({ method: 'POST' }),
      ),
    );
  });
});
