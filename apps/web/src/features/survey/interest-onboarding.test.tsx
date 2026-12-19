import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { InterestSurveyPage } from './interest-onboarding';

const mocks = vi.hoisted(() => ({
  load: vi.fn(),
  save: vi.fn(),
  replace: vi.fn(),
  refresh: vi.fn(),
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: mocks.replace, refresh: mocks.refresh }),
}));
vi.mock('./survey-api', () => ({
  fetchMemberInterests: mocks.load,
  completeInterestSelection: mocks.save,
}));
vi.mock('../auth/client-session', () => ({
  clearClientSession: vi.fn(),
  fetchClientSession: async () => ({ authenticated: false }),
}));
const interest = (n: number, mandatory = false) => ({
  publicId: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
  slug: `interest-${n}`,
  name: `Alan ${n}`,
  categoryPublicId: n > 13 ? 'second' : 'first',
  categoryName: n > 13 ? 'İkinci kategori' : 'İlk kategori',
  selected: mandatory,
  mandatory,
});
beforeEach(() => {
  vi.clearAllMocks();
  mocks.save.mockResolvedValue({ interests: [] });
});

describe('category interest onboarding', () => {
  it('locks mandatory interests, permits more than twelve additional choices and advances category by category', async () => {
    mocks.load.mockResolvedValue([
      interest(0, true),
      ...Array.from({ length: 14 }, (_, n) => interest(n + 1)),
    ]);
    render(<InterestSurveyPage locale="tr" required />);
    const mandatory = await screen.findByRole('checkbox', { name: /Alan 0/ });
    expect(mandatory).toBeChecked();
    expect(mandatory).toBeDisabled();
    for (let n = 1; n <= 12; n++)
      fireEvent.click(screen.getByRole('checkbox', { name: `Alan ${n}` }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Alan 13' }));
    expect(screen.getByText('13 isteğe bağlı seçim')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Devam' }));
    expect(screen.getByRole('heading', { name: 'İkinci kategori' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Platforma devam et' }));
    await waitFor(() => expect(mocks.save).toHaveBeenCalledOnce());
    expect(mocks.save.mock.calls[0]![0]).toHaveLength(13);
    expect(mocks.save.mock.calls[0]![0]).not.toContain(interest(0).publicId);
  });

  it('selects all categories without submitting, allows exceptions and preserves mandatory choices', async () => {
    const choices = Array.from({ length: 15 }, (_, i) => interest(i + 1));
    mocks.load.mockResolvedValue([interest(0, true), ...choices]);
    render(<InterestSurveyPage locale="tr" required />);
    fireEvent.click(await screen.findByRole('button', { name: 'Tüm ilgi alanlarını seç' }));
    expect(mocks.save).not.toHaveBeenCalled();
    expect(screen.getByText('15 isteğe bağlı seçim')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Seçimleri temizle' }));
    expect(screen.getByRole('checkbox', { name: /Alan 0/ })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Alan 1' })).not.toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: 'Tüm ilgi alanlarını seç' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Alan 1' }));
    fireEvent.click(screen.getByRole('button', { name: 'Seçtiklerimle bitir' }));
    await waitFor(() =>
      expect(mocks.save).toHaveBeenCalledWith(choices.slice(1).map((i) => i.publicId)),
    );
  });
  it('preserves prior optional choices when finishing early', async () => {
    mocks.load.mockResolvedValue([interest(0, true), { ...interest(1), selected: true }]);
    render(<InterestSurveyPage locale="tr" required />);
    await screen.findByRole('checkbox', { name: 'Alan 1' });
    fireEvent.click(screen.getByRole('button', { name: 'Seçtiklerimle bitir' }));
    await waitFor(() => expect(mocks.save).toHaveBeenCalledWith([interest(1).publicId]));
  });

  it('offers a retry after loading fails and permits an empty catalog', async () => {
    mocks.load.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce([]);
    render(<InterestSurveyPage locale="tr" required />);
    fireEvent.click(await screen.findByRole('button', { name: 'Yeniden dene' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Platforma devam et' }));
    await waitFor(() => expect(mocks.save).toHaveBeenCalledWith([]));
  });
});
