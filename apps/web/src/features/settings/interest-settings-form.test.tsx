import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MemberInterest } from '@sosyospark/contracts';
import { getMessages } from '../locale';
import { fetchMemberInterests, updateMemberInterests } from '../survey/survey-api';
import { invalidateRequestCache } from '../auth/client-request-cache';
import { InterestSettingsForm } from './interest-settings-form';

const refresh = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));
vi.mock('../survey/survey-api', () => ({
  fetchMemberInterests: vi.fn(),
  updateMemberInterests: vi.fn(),
}));
vi.mock('../auth/client-request-cache', () => ({ invalidateRequestCache: vi.fn() }));

const catalog: MemberInterest[] = [
  {
    publicId: 'required',
    slug: 'required',
    name: 'Zorunlu ilgi',
    categoryPublicId: 'category',
    categoryName: 'Yaşam',
    mandatory: true,
    selected: true,
  },
  ...Array.from({ length: 13 }, (_, i) => ({
    publicId: `optional-${i}`,
    slug: `optional-${i}`,
    name: `Seçenek ${i + 1}`,
    categoryPublicId: 'category',
    categoryName: 'Yaşam',
    mandatory: false,
    selected: i < 12,
  })),
];
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(fetchMemberInterests).mockResolvedValue(catalog);
  vi.mocked(updateMemberInterests).mockImplementation(async (ids) =>
    catalog.map((item) => ({ ...item, selected: item.mandatory || ids.includes(item.publicId) })),
  );
});

describe('interest settings', () => {
  it('starts with categories, locks required interests and permits more than twelve optional choices', async () => {
    render(<InterestSettingsForm locale="tr" messages={getMessages('tr')} />);
    await screen.findByRole('button', { name: /Yaşam/ });
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Yaşam/ }));
    expect(screen.getByRole('checkbox', { name: /Zorunlu ilgi/ })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: /Zorunlu ilgi/ })).toBeDisabled();
    expect(screen.getByRole('checkbox', { name: 'Seçenek 13' })).not.toBeDisabled();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Seçenek 13' }));
    fireEvent.click(screen.getByRole('button', { name: 'Kaydet' }));
    await screen.findByText(getMessages('tr').profile.saveSuccess);
    const saved = vi.mocked(updateMemberInterests).mock.calls[0]?.[0];
    expect(saved).toHaveLength(13);
    expect(saved).not.toContain('required');
    expect(saved).toContain('optional-0');
    expect(saved).toContain('optional-12');
    expect(invalidateRequestCache).toHaveBeenCalledWith('feed:');
    expect(invalidateRequestCache).toHaveBeenCalledWith('post:eligibility');
    expect(refresh).toHaveBeenCalledOnce();
  });
  it('saves optional interests from every category and allows clearing them', async () => {
    const extra = {
      ...catalog[1]!,
      publicId: 'extra',
      categoryPublicId: 'other',
      categoryName: 'Sanat',
      selected: false,
    };
    vi.mocked(fetchMemberInterests).mockResolvedValueOnce([...catalog, extra]);
    render(<InterestSettingsForm locale="tr" messages={getMessages('tr')} />);
    fireEvent.click(await screen.findByRole('button', { name: /Yaşam/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Tüm ilgi alanlarını seç' }));
    expect(updateMemberInterests).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Kaydet' }));
    await screen.findByText(getMessages('tr').profile.saveSuccess);
    expect(updateMemberInterests).toHaveBeenCalledWith(
      [...catalog.slice(1), extra].map((item) => item.publicId),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Seçimleri temizle' }));
    expect(screen.getByRole('checkbox', { name: /Zorunlu ilgi/ })).toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: 'Kaydet' }));
    await waitFor(() => expect(updateMemberInterests).toHaveBeenLastCalledWith([]));
  });
  it('allows retrying an unavailable catalogue', async () => {
    vi.mocked(fetchMemberInterests).mockRejectedValueOnce(new Error('offline'));
    const messages = getMessages('tr');
    render(<InterestSettingsForm locale="tr" messages={messages} />);
    fireEvent.click(await screen.findByRole('button', { name: messages.shell.retry }));
    await waitFor(() => expect(screen.getByRole('button', { name: /Yaşam/ })).toBeInTheDocument());
  });
});
