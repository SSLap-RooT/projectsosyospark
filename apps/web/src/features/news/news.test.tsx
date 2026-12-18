import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { newsItemSchema } from '@sosyospark/contracts';
import { useIsSuperAdmin } from '../admin/admin-role';
import { AuthApiError } from '../auth/api';
import { uploadPostMedia } from '../feed/feed-api';
import type * as FeedApi from '../feed/feed-api';
import { ShareKindPicker } from '../feed/share-kind-picker';
import { NewsComposer } from './news-composer';
import { NewsAdminPage } from './news-admin-page';
import { NewsCards } from './public-news';
import { EditorialAdmin } from './editorial-admin';
import { EditorialAgentsPanel } from './editorial-agents-panel';
import { EditorialSettingsPanel } from './editorial-settings-panel';
import {
  decideNews,
  decideReporter,
  fetchNews,
  fetchNewsEligibility,
  fetchReporters,
  submitNews,
} from './news-api';

vi.mock('./news-api', () => ({
  fetchNews: vi.fn(),
  fetchNewsEligibility: vi.fn(),
  fetchNewsHistory: vi.fn(),
  submitNews: vi.fn(),
  decideNews: vi.fn(),
  fetchReporters: vi.fn(),
  decideReporter: vi.fn(),
}));
vi.mock('../admin/admin-role', () => ({ useIsSuperAdmin: vi.fn() }));
vi.mock('../feed/feed-api', async (original) => ({
  ...(await original<typeof FeedApi>()),
  uploadPostMedia: vi.fn(),
}));

const id = '00000000-0000-4000-8000-000000000001';
const token = '00000000-0000-4000-8000-000000000002';
const item = newsItemSchema.parse({
  publicId: id,
  postPublicId: null,
  authorUserId: id,
  username: 'muhabir',
  provinceId: id,
  provinceName: 'Amasya',
  districtName: 'Merkez',
  status: 'pending',
  revision: 1,
  title: 'Mahallede yeni bir gelişme',
  body: 'Kendi çekimimle haber metni.',
  reason: null,
  createdAt: '2026-10-17T12:00:00.000Z',
  publishedRevision: null,
  media: [{ token, mediaType: 'image', url: '/fixture.webp', hasAudio: null }],
});
const eligibility = {
  provinceId: id,
  provinceName: 'Amasya',
  submissionsToday: 0,
  dailyLimit: 2 as const,
  approvedCount: 3,
  reporterThreshold: 10 as const,
  reporterStatus: 'none' as const,
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(fetchNewsEligibility).mockResolvedValue(eligibility);
  vi.mocked(fetchNews).mockResolvedValue({ items: [], nextCursor: null });
  vi.mocked(fetchReporters).mockResolvedValue({ reporters: [], nextOffset: null });
  vi.mocked(useIsSuperAdmin).mockReturnValue(false);
  vi.mocked(submitNews).mockResolvedValue(item);
  vi.mocked(decideNews).mockResolvedValue(item);
  Object.defineProperty(URL, 'createObjectURL', {
    configurable: true,
    value: vi.fn(() => 'blob:fixture'),
  });
  Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() });
});

describe('local news UI', () => {
  it('credits the publishing member on the archive card', () => {
    render(
      <NewsCards
        locale="tr"
        items={[
          {
            slug: 'amasya-haberi',
            title: item.title,
            summary: item.body,
            category: 'news',
            provinceSlug: 'amasya',
            provinceName: 'Amasya',
            districtName: 'Merkez',
            sourceName: 'Amasyagram',
            sourceUrl: 'https://example.org/haber',
            publisherUsername: 'AmasyaHaber',
            publisherDisplayName: 'Amasya Haber',
            imageUrl: null,
            publishedAt: item.createdAt,
            updatedAt: item.createdAt,
          },
        ]}
      />,
    );
    const card = screen.getByRole('link', { name: /Amasya Haber/ });
    expect(card).toHaveAttribute('href', '/haberler/amasya-haberi');
    expect(within(card).queryByText('Amasyagram')).not.toBeInTheDocument();
  });

  it('explains the local test limit when the server responds with HTTP 429', async () => {
    const testConnection = vi
      .fn()
      .mockRejectedValue(
        new AuthApiError({ code: 'RATE_LIMITED', message: 'Too many requests', status: 429 }),
      );
    render(
      <EditorialSettingsPanel
        locale="tr"
        settings={{
          enabled: false,
          hasApiKey: true,
          apiBaseUrl: 'https://gateway.example.org/v1',
          textModel: 'news-writer',
          imageModel: '',
          rules: '',
          publisherUsername: 'muhabir',
          sourceHosts: ['example.org'],
          version: 1,
        }}
        save={vi.fn()}
        testConnection={testConnection}
        onSaved={vi.fn()}
        errorMessage={() => 'İşlem tamamlanamadı.'}
      />,
    );
    fireEvent.change(screen.getByLabelText('Denenecek haber bağlantısı'), {
      target: { value: 'https://example.org/haber' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Kaydedilen ayarları test et' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Bir saat içinde en fazla 6 test');
  });

  it('enables the assistant with the selected publisher and rules without resending the stored key', async () => {
    const settings = {
      enabled: false,
      hasApiKey: true,
      apiBaseUrl: 'https://gateway.example.org/v1',
      textModel: 'openai/gpt-4.1-mini',
      imageModel: 'black-forest-labs/flux.2-pro',
      rules: '',
      publisherUsername: 'yerel-haber',
      sourceHosts: ['example.org'],
      version: 1,
    };
    const saved = { ...settings, enabled: true, rules: 'Tarihleri koru.', version: 2 };
    const save = vi.fn().mockResolvedValue(saved);
    const onSaved = vi.fn();
    render(
      <EditorialSettingsPanel
        settings={settings}
        locale="tr"
        save={save}
        testConnection={vi.fn()}
        onSaved={onSaved}
        errorMessage={() => 'Hata'}
      />,
    );
    expect(screen.getByLabelText(/api anahtarı/i)).toHaveValue('');
    expect(screen.getByLabelText(/api adresi/i)).toHaveValue(settings.apiBaseUrl);
    fireEvent.change(screen.getByLabelText(/yayın kuralları/i), { target: { value: saved.rules } });
    fireEvent.click(screen.getByRole('button', { name: 'Etkinleştir' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(saved));
    expect(save).toHaveBeenCalledWith({
      enabled: true,
      expectedVersion: 1,
      publisherUsername: 'yerel-haber',
      sourceHosts: ['example.org'],
      apiBaseUrl: settings.apiBaseUrl,
      rules: saved.rules,
      textModel: settings.textModel,
      imageModel: settings.imageModel,
    });
  });

  it.each([
    ['news-art', 'Yapay zekâ ile üretilen temsili görsel'],
    ['', 'Haber kaynağından alınan görsel'],
  ])('previews the reviewed article image with the saved model %j', async (imageModel, alt) => {
    const sourceUrl = 'https://example.org/haber';
    const imageUrl = 'data:image/webp;base64,AAAAAAAA';
    const settings = {
      enabled: false,
      hasApiKey: true,
      apiBaseUrl: 'https://gateway.example.org/v1',
      textModel: 'news-writer',
      imageModel,
      rules: 'Tarihleri koru.',
      publisherUsername: null,
      sourceHosts: ['example.org'],
      version: 2,
    };
    const run = vi.fn().mockResolvedValue({
      title: 'Mahallede yeni bir etkinlik düzenleniyor',
      summary: 'Etkinliğin tarihi ve yeri belli oldu.',
      body: 'Belediyenin duyurusuna göre mahalle etkinliğinin tarihi ve yeri belli oldu.',
      rulesChecked: 1,
      imageUrl,
      textModel: settings.textModel,
      imageModel: settings.imageModel,
    });
    const save = vi.fn();
    render(
      <EditorialSettingsPanel
        settings={settings}
        locale="tr"
        save={save}
        testConnection={run}
        onSaved={vi.fn()}
        errorMessage={() => 'Hata'}
      />,
    );
    fireEvent.change(screen.getByLabelText('Denenecek haber bağlantısı'), {
      target: { value: sourceUrl },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Kaydedilen ayarları test et' }));
    expect(await screen.findByRole('status')).toHaveTextContent('1 kural doğrulandı.');
    expect(screen.getByText(/news-writer/)).toHaveTextContent(imageModel || alt);
    expect(screen.getByRole('img', { name: alt })).toHaveAttribute('src', imageUrl);
    expect(run).toHaveBeenCalledWith({ sourceUrl, expectedVersion: settings.version });
    expect(save).not.toHaveBeenCalled();
  });

  it('shows the rejected rule returned by the reviewer in the saved-settings test', async () => {
    const settings = {
      enabled: false,
      hasApiKey: true,
      apiBaseUrl: 'https://gateway.example.org/v1',
      textModel: 'news-writer',
      imageModel: '',
      rules: 'Herhangi bir kaynak belirtme',
      publisherUsername: null,
      sourceHosts: ['example.org'],
      version: 2,
    };
    const run = vi.fn().mockResolvedValue({
      error: {
        code: 'EDITORIAL_RULES_REJECTED',
        stage: 'review',
        reviewIssues: ['rules'],
        rejectedRules: ['Herhangi bir kaynak belirtme'],
      },
    });
    render(
      <EditorialSettingsPanel
        settings={settings}
        locale="tr"
        save={vi.fn()}
        testConnection={run}
        onSaved={vi.fn()}
        errorMessage={() => 'Genel hata'}
      />,
    );
    fireEvent.change(screen.getByLabelText('Denenecek haber bağlantısı'), {
      target: { value: 'https://example.org/haber' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Kaydedilen ayarları test et' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Yayın denetimi. Karşılanmayan yayın kuralları. Herhangi bir kaynak belirtme',
    );
    expect(screen.queryByText('Genel hata')).not.toBeInTheDocument();
  });

  it('saves the source image option by clearing the image model', async () => {
    const settings = {
      enabled: true,
      hasApiKey: true,
      apiBaseUrl: 'https://gateway.example.org/v1',
      textModel: 'news-writer',
      imageModel: 'news-art',
      rules: '',
      publisherUsername: 'yerel-haber',
      sourceHosts: ['example.org'],
      version: 1,
    };
    const saved = { ...settings, imageModel: '', version: 2 };
    const save = vi.fn().mockResolvedValue(saved);
    const onSaved = vi.fn();
    render(
      <EditorialSettingsPanel
        settings={settings}
        locale="tr"
        save={save}
        testConnection={vi.fn()}
        onSaved={onSaved}
        errorMessage={() => 'Hata'}
      />,
    );
    fireEvent.change(screen.getByLabelText(/görsel modeli/i), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ayarları kaydet' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(saved));
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ imageModel: '' }));
  });

  it('explains nested source validation failures returned by the settings API', async () => {
    const settings = {
      enabled: false,
      hasApiKey: false,
      apiBaseUrl: 'https://gateway.example.org/v1',
      textModel: 'news-writer',
      imageModel: 'news-art',
      rules: '',
      publisherUsername: null,
      sourceHosts: [],
      version: 1,
    };
    const fetch = vi.fn(async (input: string, init?: RequestInit) => {
      if (init?.method === 'PATCH') {
        return Response.json(
          {
            code: 'VALIDATION_FAILED',
            message: 'Validation failed',
            requestId: id,
            fieldErrors: {
              'sourceHosts.0': ['INVALID_STRING'],
              'sourceHosts.1': ['INVALID_STRING'],
            },
          },
          { status: 400 },
        );
      }
      if (input.endsWith('/settings')) return Response.json(settings);
      if (input.endsWith('/agents')) return Response.json({ agents: [] });
      if (input.endsWith('/locations/provinces')) return Response.json({ provinces: [] });
      return Response.json({ configured: false, items: [], nextCursor: null });
    });
    vi.stubGlobal('fetch', fetch);
    try {
      render(<EditorialAdmin locale="tr" />);
      fireEvent.change(await screen.findByLabelText(/İzinli kaynak alan adları/), {
        target: { value: 'geçersiz kaynak\nbaşka bir geçersiz kaynak' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Ayarları kaydet' }));
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Kaynaklar alanına en fazla 40 geçerli alan adı veya haber bağlantısı gir.',
      );
      expect(fetch).toHaveBeenCalledWith(
        '/api/v1/admin/editorial-news/settings',
        expect.objectContaining({ method: 'PATCH' }),
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('previews and publishes a manual article with the direct-publish setting paused', async () => {
    const sourceUrl = 'https://example.org/haber';
    const settings = {
      enabled: false,
      hasApiKey: true,
      apiBaseUrl: 'https://gateway.example.org/v1',
      textModel: 'news-writer',
      imageModel: '',
      rules: 'Tarihleri koru.',
      publisherUsername: 'yerel-haber',
      sourceHosts: ['example.org'],
      version: 1,
    };
    const draft = {
      publicId: id,
      slug: 'mahalle-etkinligi',
      provinceSlug: 'amasya',
      provinceName: 'Amasya',
      category: 'news',
      title: 'Mahallede yeni bir etkinlik düzenleniyor',
      summary: 'Etkinliğin tarihi ve yeri belli oldu.',
      body: 'Belediyenin duyurusuna göre mahalle etkinliğinin tarihi ve yeri belli oldu.',
      sourceName: 'Yerel kaynak',
      sourceUrl,
      publishedAt: null,
      updatedAt: '2026-10-17T12:00:00.000Z',
      status: 'draft',
      version: 1,
      imageUrl: `/api/v1/admin/editorial-news/${id}/image`,
      imageGenerated: false,
    };
    const fetch = vi.fn(async (input: string, init?: RequestInit) => {
      if (input.endsWith('/settings')) return Response.json(settings);
      if (input.endsWith('/agents')) return Response.json({ agents: [] });
      if (input.endsWith('/locations/provinces'))
        return Response.json({ provinces: [{ id, code: 5, name: 'Amasya', slug: 'amasya' }] });
      if (input.endsWith('/import')) return Response.json(draft, { status: 201 });
      if (input.endsWith(`/${id}`) && init?.method === 'PATCH')
        return Response.json({
          ...draft,
          status: 'published',
          publishedAt: draft.updatedAt,
          version: 2,
        });
      return Response.json({ configured: false, items: [], nextCursor: null });
    });
    vi.stubGlobal('fetch', fetch);
    try {
      render(<EditorialAdmin locale="tr" />);
      const panel = within(await screen.findByRole('region', { name: 'Manuel haber paylaşımı' }));
      fireEvent.change(panel.getByLabelText('Haberin HTTPS bağlantısı'), {
        target: { value: sourceUrl },
      });
      fireEvent.change(panel.getByLabelText('İl'), { target: { value: id } });
      fireEvent.click(panel.getByRole('button', { name: 'Önizleme hazırla' }));
      expect(await panel.findByRole('heading', { name: draft.title })).toBeVisible();
      expect(panel.getByText('Haber kaynağından alınan görsel')).toBeVisible();
      expect(fetch).toHaveBeenCalledWith(
        '/api/v1/admin/editorial-news/import',
        expect.objectContaining({
          body: JSON.stringify({
            sourceUrl,
            provinceId: id,
            category: 'news',
            publish: false,
            manual: true,
          }),
        }),
      );
      expect(fetch.mock.calls.some(([, init]) => init?.method === 'PATCH')).toBe(false);
      fireEvent.click(panel.getByRole('button', { name: 'Akışta yayımla' }));
      expect(await panel.findByRole('link', { name: 'Yayımlanan haberi aç' })).toHaveAttribute(
        'href',
        `/haberler/${draft.slug}`,
      );
      expect(fetch).toHaveBeenCalledWith(
        `/api/v1/admin/editorial-news/${id}`,
        expect.objectContaining({
          method: 'PATCH',
          body: JSON.stringify({
            title: draft.title,
            summary: draft.summary,
            body: draft.body,
            category: draft.category,
            status: 'published',
            expectedVersion: draft.version,
            manual: true,
          }),
        }),
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('switches selected regional assistants using their current settings versions', async () => {
    const settings = {
      enabled: false,
      hasApiKey: true,
      apiBaseUrl: 'https://gateway.example.org/v1',
      textModel: 'news-writer',
      imageModel: 'news-art',
      rules: 'Tarihleri koru.',
      publisherUsername: null,
      sourceHosts: [],
      version: 1,
    };
    const agents = [
      {
        id,
        name: 'Amasya Haberleri',
        sourceUrl: 'https://example.org/',
        provinceId: id,
        provinceName: 'Amasya',
        districtId: null,
        districtName: null,
        publisherUsername: 'amasya-haber',
        category: 'news',
        textModel: 'news-writer',
        imageModel: 'news-art',
        rules: '',
        enabled: false,
        activatedAt: null,
        lastScanAt: null,
        lastPublishedAt: null,
        lastResult: null,
        version: 1,
      },
    ];
    const request = vi.fn(async (_path: string, method?: string) => ({
      agents: method === 'POST' ? [{ ...agents[0], enabled: true, version: 2 }] : agents,
    }));
    render(
      <EditorialAgentsPanel
        locale="tr"
        provinces={[{ id, code: 5, name: 'Amasya', slug: 'amasya' }]}
        settings={settings}
        request={request}
        errorMessage={() => 'Hata'}
      />,
    );
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Amasya Haberleri' }));
    fireEvent.click(screen.getByRole('button', { name: 'Seçilenleri etkinleştir' }));
    expect(await screen.findByText('Etkin')).toBeInTheDocument();
    expect(request).toHaveBeenCalledWith('/agents/status', 'POST', {
      enabled: true,
      agents: [{ id, version: 1 }],
    });
  });

  it('offers news, event and free choices in the approved compact order', () => {
    const select = vi.fn();
    render(<ShareKindPicker locale="tr" quota="3/3" onSelect={select} />);
    const buttons = screen.getAllByRole('button');
    expect(buttons).toHaveLength(3);
    expect(buttons[0]).toHaveTextContent('Haber paylaşımı');
    expect(buttons[1]).toHaveTextContent('Etkinlik paylaşımı');
    expect(buttons[2]).toHaveTextContent('Serbest paylaşım');
    fireEvent.click(buttons[0]!);
    expect(select).toHaveBeenLastCalledWith('news');
    fireEvent.click(buttons[1]!);
    expect(select).toHaveBeenLastCalledWith('events');
    fireEvent.click(buttons[2]!);
    expect(select).toHaveBeenLastCalledWith('free');
  });

  it.each([true, false])(
    'requires ownership and media, then submits and resets (public archive: %s)',
    async (publicArchive) => {
      vi.mocked(uploadPostMedia).mockResolvedValue({
        mediaToken: token,
        media: { mediaType: 'image' },
      } as Awaited<ReturnType<typeof uploadPostMedia>>);
      render(<NewsComposer locale="tr" />);
      expect(await screen.findByText('2/2')).toBeInTheDocument();
      const archive = screen.getByRole('checkbox', { name: /herkese açık arşivde yayımla/i });
      expect(archive).toBeChecked();
      if (!publicArchive) fireEvent.click(archive);
      const submit = screen.getByRole('button', {
        name: publicArchive ? 'Herkese açık haber olarak onaya gönder' : 'Onaya gönder',
      });
      expect(submit).toBeDisabled();
      fireEvent.change(screen.getByLabelText('Haber başlığı'), { target: { value: item.title } });
      fireEvent.change(screen.getByLabelText('Haber metni'), { target: { value: item.body } });
      fireEvent.change(screen.getByLabelText('Galeriden fotoğraf / sesli video seç'), {
        target: { files: [new File(['image'], 'camera.jpg', { type: 'image/jpeg' })] },
      });
      await waitFor(() => expect(uploadPostMedia).toHaveBeenCalledOnce());
      await screen.findByRole('button', { name: 'Kaldır 1' });
      expect(submit).toBeDisabled();
      fireEvent.click(screen.getByRole('checkbox', { name: /paylaşım hakkı bana ait/i }));
      await waitFor(() => expect(submit).toBeEnabled());
      fireEvent.click(submit);
      await waitFor(() =>
        expect(submitNews).toHaveBeenCalledWith(
          {
            title: item.title,
            body: item.body,
            mediaTokens: [token],
            originalMediaConfirmed: true,
            publicArchive,
          },
          undefined,
        ),
      );
      await screen.findByText('Haberin kaydedildi.');
      expect(screen.getByLabelText('Haber başlığı')).toHaveValue('');
      expect(screen.getByRole('checkbox', { name: /herkese açık arşivde yayımla/i })).toBeChecked();
      expect(screen.getByRole('checkbox', { name: /paylaşım hakkı bana ait/i })).not.toBeChecked();
      expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:fixture');
    },
  );

  it('shows exhausted daily allowance without hiding revision controls', async () => {
    vi.mocked(fetchNewsEligibility).mockResolvedValue({ ...eligibility, submissionsToday: 2 });
    vi.mocked(fetchNews).mockResolvedValue({ items: [item], nextCursor: null });
    render(<NewsComposer locale="tr" />);
    expect(await screen.findByText('0/2')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /onaya gönder/i })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Düzenle' }));
    expect(screen.getByLabelText('Haber başlığı')).toHaveValue(item.title);
    expect(screen.getByRole('button', { name: 'Düzeltmeyi gönder' })).toBeDisabled();
    expect(
      screen.getByRole('checkbox', { name: /herkese açık arşivde yayımla/i }),
    ).not.toBeChecked();
  });

  it('uses direct publishing only when the province reporter authority is active', async () => {
    vi.mocked(fetchNewsEligibility).mockResolvedValue({ ...eligibility, reporterStatus: 'active' });
    render(<NewsComposer locale="tr" />);
    expect(await screen.findByRole('button', { name: 'Herkese açık yayımla' })).toBeDisabled();
    fireEvent.click(screen.getByRole('checkbox', { name: /herkese açık arşivde yayımla/i }));
    expect(screen.getByRole('button', { name: 'Haberi yayımla' })).toBeDisabled();
    expect(screen.getByText('Bu ilin SosyoSpark muhabirisin')).toBeInTheDocument();
  });

  it('offers only a reasoned approval to a super admin for their own pending story', async () => {
    vi.mocked(useIsSuperAdmin).mockReturnValue(true);
    vi.mocked(fetchNews).mockResolvedValueOnce({
      items: [{ ...item, reviewable: true, approvalOnly: true }],
      nextCursor: null,
    });
    render(<NewsAdminPage locale="tr" />);
    const button = await screen.findByRole('button', { name: 'Kendi haberimi onayla' });
    const form = button.closest('form')!;
    expect(within(form).queryByRole('combobox')).not.toBeInTheDocument();
    const reason = within(form).getByRole('textbox');
    expect(reason).toBeRequired();
    fireEvent.click(button);
    expect(decideNews).not.toHaveBeenCalled();
    fireEvent.change(reason, { target: { value: 'İçerik ve kaynak kontrol edildi.' } });
    fireEvent.click(button);
    await waitFor(() =>
      expect(decideNews).toHaveBeenCalledWith(id, {
        decision: 'approve',
        reason: 'İçerik ve kaynak kontrol edildi.',
        expectedRevision: 1,
      }),
    );
    await waitFor(() => expect(screen.queryByText(item.title)).not.toBeInTheDocument());
  });
  it('shows regional admins their own pending mobile submissions without decision controls and refreshes the queue', async () => {
    vi.mocked(useIsSuperAdmin).mockReturnValue(false);
    vi.mocked(fetchReporters).mockResolvedValue({ reporters: [], nextOffset: null });
    vi.mocked(fetchNews).mockResolvedValue({
      items: [{ ...item, reviewable: false }],
      nextCursor: null,
    });
    render(<NewsAdminPage locale="tr" />);
    expect(await screen.findByText(item.title)).toBeVisible();
    expect(screen.getByText(/Bu haberi siz gönderdiniz/)).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Kararı kaydet' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Kendi haberimi onayla' })).not.toBeInTheDocument();
    vi.mocked(fetchNews).mockResolvedValue({
      items: [{ ...item, reviewable: true, title: 'Yeni bir haber', publicId: token }],
      nextCursor: null,
    });
    fireEvent(window, new Event('news-queue-changed'));
    expect(await screen.findByText('Yeni bir haber')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Kararı kaydet' })).toBeVisible();
  });
  it('starts admin review with pending reports and requires a reason plus expected revision', async () => {
    vi.mocked(fetchNews).mockResolvedValue({ items: [item], nextCursor: null });
    render(<NewsAdminPage locale="tr" />);
    await screen.findByText(item.title);
    expect(fetchNews).toHaveBeenCalledWith(true, undefined, 'pending');
    expect(fetchReporters).not.toHaveBeenCalled();
    const form = screen.getByRole('button', { name: 'Kararı kaydet' }).closest('form')!;
    expect(within(form).getByLabelText('Karar / kaldırma gerekçesi')).toBeRequired();
    fireEvent.change(within(form).getByLabelText('Karar / kaldırma gerekçesi'), {
      target: { value: 'Konum ve içerik doğrulandı.' },
    });
    fireEvent.submit(form);
    await waitFor(() =>
      expect(decideNews).toHaveBeenCalledWith(id, {
        decision: 'approve',
        expectedRevision: 1,
        reason: 'Konum ve içerik doğrulandı.',
      }),
    );
  });

  it('restricts reporter management to super admins and records a revocation reason', async () => {
    vi.mocked(useIsSuperAdmin).mockReturnValue(true);
    vi.mocked(fetchReporters).mockResolvedValue({
      reporters: [
        {
          userId: id,
          provinceId: id,
          username: 'yerelmuhabir',
          provinceName: 'Amasya',
          status: 'active',
        },
      ],
      nextOffset: null,
    });
    render(<NewsAdminPage locale="tr" />);
    const revoke = await screen.findByRole('button', { name: 'Yetkiyi geri al' });
    const form = revoke.closest('form')!;
    fireEvent.change(within(form).getByLabelText('Karar / kaldırma gerekçesi'), {
      target: { value: 'İnceleme süresince yetki geri alındı.' },
    });
    fireEvent.submit(form);
    await waitFor(() =>
      expect(decideReporter).toHaveBeenCalledWith(id, id, {
        action: 'revoke',
        reason: 'İnceleme süresince yetki geri alındı.',
      }),
    );
  });
});
