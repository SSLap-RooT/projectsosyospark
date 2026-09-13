import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PassportResponse } from '@sosyospark/contracts';
import { PassportPage } from './passport-page';
import { fetchPassport, updatePassportVisibility } from './passport-api';

vi.mock('./passport-api', () => ({
  fetchPassport: vi.fn(),
  updatePassportVisibility: vi.fn(),
  updatePassportShare: vi.fn(),
}));
vi.mock('./passport-book', () => ({
  PassportBook: ({ badges }: { badges: { title: string }[] }) => (
    <div>
      {badges.length ? (
        badges.map((badge) => <p key={badge.title}>{badge.title}</p>)
      ) : (
        <p>Henüz kazanılmış rozet yok.</p>
      )}
    </div>
  ),
}));
const data: PassportResponse = {
  profile: {
    userId: '00000000-0000-4000-8000-000000000001',
    username: 'ada',
    displayName: 'Ada',
    avatarUrl: null,
    memberSince: '2026-01-01T12:00:00.000Z',
  },
  badges: [
    { slug: 'real', title: 'GERÇEK ROZET', earnedAt: '2026-09-01T12:00:00.000Z', iconUrl: null },
  ],
  attendance: [],
  visibility: 'private',
  isOwner: true,
  stats: { earnedStampCount: 1 },
  stamps: [
    {
      code: 'first_event',
      title: 'İLK ADIM',
      description: 'Doğrulanmış katılım',
      iconKey: 'calendar',
      category: 'participation',
      earnedAt: '2026-09-01T12:00:00.000Z',
    },
    {
      code: 'events_5',
      title: 'SOSYAL 5',
      description: '5 katılım',
      iconKey: 'star',
      category: 'participation',
      earnedAt: null,
    },
  ],
};
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(fetchPassport).mockResolvedValue(data);
});
describe('Sosyal Pasaport arayüzü', () => {
  it('yanıt beklenirken yüklenme durumunu gösterir', () => {
    vi.mocked(fetchPassport).mockReturnValue(new Promise(() => {}));
    render(<PassportPage />);
    expect(screen.getByRole('status')).toHaveTextContent('Pasaportun yükleniyor…');
    expect(screen.queryByText('İLK ADIM')).not.toBeInTheDocument();
  });
  it('sahibinin kilitli koleksiyonunda kazanım yoksa boş durumu gösterir', async () => {
    vi.mocked(fetchPassport).mockResolvedValue({
      ...data,
      stats: { earnedStampCount: 0 },
      badges: [],
      stamps: data.stamps.map((stamp) => ({ ...stamp, earnedAt: null })),
    });
    render(<PassportPage />);
    expect(await screen.findByText('Henüz kazanılmış rozet yok.')).toBeInTheDocument();
    expect(screen.queryByText('SOSYAL 5')).not.toBeInTheDocument();
  });
  it('başkasının boş pasaportunda koleksiyon ilerlemesi göstermez', async () => {
    vi.mocked(fetchPassport).mockResolvedValue({
      ...data,
      isOwner: false,
      stats: { earnedStampCount: 0 },
      badges: [],
      stamps: [],
    });
    render(<PassportPage username="ada" />);
    expect(await screen.findByText('Henüz kazanılmış rozet yok.')).toBeInTheDocument();
    expect(screen.queryByText('SOSYAL 5')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Pasaport görünürlüğü')).not.toBeInTheDocument();
  });
  it('resmi belge uyarısı, profil ve kilitli koleksiyonu gösterir', async () => {
    render(<PassportPage />);
    expect(screen.getByText(/Resmi belge değildir/)).toBeInTheDocument();
    expect(await screen.findByText('GERÇEK ROZET')).toBeInTheDocument();
    expect(screen.queryByText('Henüz kazanılmadı')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Pasaport görünürlüğü')).toHaveValue('private');
  });
  it('görünürlüğü backend onayı sonrası günceller', async () => {
    vi.mocked(updatePassportVisibility).mockResolvedValue({ visibility: 'friends' });
    render(<PassportPage />);
    fireEvent.change(await screen.findByLabelText('Pasaport görünürlüğü'), {
      target: { value: 'friends' },
    });
    await waitFor(() => expect(updatePassportVisibility).toHaveBeenCalledWith('friends'));
    expect(await screen.findByText('Görünürlük kaydedildi.')).toBeInTheDocument();
  });
  it('başkasının pasaportunda ayar ve locked damga yok', async () => {
    vi.mocked(fetchPassport).mockResolvedValue({
      ...data,
      isOwner: false,
      stamps: [data.stamps[0]!],
    });
    render(<PassportPage username="ada" />);
    await screen.findByText('GERÇEK ROZET');
    expect(screen.queryByLabelText('Pasaport görünürlüğü')).not.toBeInTheDocument();
    expect(screen.queryByText('SOSYAL 5')).not.toBeInTheDocument();
  });
  it('erişim hatasında veri göstermez ve tekrar denemeyi sunar', async () => {
    vi.mocked(fetchPassport).mockRejectedValue(new Error('404'));
    render(<PassportPage />);
    expect(await screen.findByRole('button', { name: 'Yeniden dene' })).toBeInTheDocument();
    expect(screen.queryByText('İLK ADIM')).not.toBeInTheDocument();
  });
  it('ayar kaydedilemezse eski görünürlük korunur', async () => {
    vi.mocked(updatePassportVisibility).mockRejectedValue(new Error('offline'));
    render(<PassportPage />);
    fireEvent.change(await screen.findByLabelText('Pasaport görünürlüğü'), {
      target: { value: 'public' },
    });
    await screen.findByText('Görünürlük kaydedilemedi. Lütfen yeniden deneyin.');
    expect(screen.getByLabelText('Pasaport görünürlüğü')).toHaveValue('private');
  });
});
