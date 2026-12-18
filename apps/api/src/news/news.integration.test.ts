import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { StreamableFile } from '@nestjs/common';
import { buildDatabaseUrl, loadDatabaseEnv, type ApiEnv } from '@sosyospark/config';
import {
  createDatabaseClient,
  seedTurkiyeLocations,
  type DatabaseClient,
} from '@sosyospark/database';
import {
  editorialAiSettingsUpdateSchema,
  newsItemSchema,
  type NewsSubmission,
} from '@sosyospark/contracts';
import type { ViewerScope } from '../locations/viewer-scope.js';
import type { RateLimitService } from '../auth/rate-limit.service.js';
import { PostsRepository } from '../posts/posts.repository.js';
import { BadgesService } from '../badges/badges.service.js';
import type { ObjectStorageService } from '../posts/object-storage.service.js';
import { EditorialAgentsService } from './editorial-agents.service.js';
import { EditorialAutomationService } from './editorial-automation.service.js';
import { EditorialNewsService } from './editorial-news.service.js';
import { EditorialSettingsService } from './editorial-settings.service.js';
import {
  checkEditorialRules,
  preflightEditorialModels,
  prepareEditorialArticle,
} from './editorial-ai.js';
import { editorialError } from './editorial-error.js';
import * as editorialSource from './editorial-source.js';
import { NewsRepository } from './news.repository.js';
import { PublicNewsService } from './public-news.service.js';

vi.mock('./editorial-ai.js', () => ({
  preflightEditorialModels: vi.fn(),
  prepareEditorialArticle: vi.fn(),
  prepareEditorialImage: vi.fn(),
  checkEditorialRules: vi.fn(),
}));
vi.mock('./editorial-source.js', async (load) => ({
  ...(await load<typeof editorialSource>()),
  fetchEditorialDocument: vi.fn(),
  fetchEditorialSource: vi.fn(),
}));

describe('province news repository (real PostgreSQL)', () => {
  let db: DatabaseClient;
  let news: NewsRepository;
  let posts: PostsRepository;
  let badges: BadgesService;
  let provinceId: string;
  let districtId: string;
  let otherDistrictId: string;
  let otherProvinceId: string;
  let outsideDistrictId: string;
  let admin: ViewerScope;
  let districtAdmin: ViewerScope;

  beforeAll(async () => {
    db = createDatabaseClient({ connectionString: buildDatabaseUrl(loadDatabaseEnv()), max: 5 });
    news = new NewsRepository(db);
    posts = new PostsRepository(db);
    badges = new BadgesService(db, {} as ObjectStorageService);
    await seedTurkiyeLocations(db);
    const locations =
      await db.sql`select p.id as province, d.id as district, p.slug, d.slug as district_slug
      from provinces p join districts d on d.province_id = p.id
      where (p.slug = 'amasya' and d.slug in ('merkez','merzifon')) or (p.slug = 'izmir' and d.slug = 'konak')`;
    provinceId = locations.find((l) => l.slug === 'amasya')!.province;
    districtId = locations.find((l) => l.district_slug === 'merkez')!.district;
    otherDistrictId = locations.find((l) => l.district_slug === 'merzifon')!.district;
    otherProvinceId = locations.find((l) => l.slug === 'izmir')!.province;
    outsideDistrictId = locations.find((l) => l.district_slug === 'konak')!.district;
    admin = await member('super_admin');
    districtAdmin = await member('district_admin');
  });
  afterAll(async () => {
    await db?.close();
  });

  async function member(
    role: ViewerScope['platformRole'] = 'standard_user',
    province = provinceId,
    district = districtId,
  ): Promise<ViewerScope> {
    const name = `news_${randomUUID().replaceAll('-', '').slice(0, 20)}`;
    const [user] = await db.sql`insert into users (email, normalized_email, email_verified_at)
      values (${`${name}@example.com`}, ${`${name}@example.com`}, now()) returning id`;
    await db.sql`insert into user_profiles (user_id, username, normalized_username, first_name, last_name, birth_date)
      values (${user!.id}, ${name}, ${name}, 'News', 'Fixture', '1990-01-01')`;
    await db.sql`insert into user_locations (user_id, province_id, district_id) values (${user!.id}, ${province}, ${district})`;
    const adminProvinceId =
      role === 'province_admin' || role === 'district_admin' ? province : null;
    const adminDistrictId = role === 'district_admin' ? district : null;
    if (role !== 'standard_user')
      await db.sql`insert into platform_role_assignments (user_id, role, province_id, district_id)
      values (${user!.id}, ${role}, ${adminProvinceId}, ${adminDistrictId})`;
    return {
      userId: user!.id,
      provinceId: province,
      districtId: district,
      provinceSlug: 'amasya',
      districtSlug: 'merkez',
      locationChangedAt: new Date(),
      nextLocationChangeAt: new Date(),
      platformRole: role,
      adminProvinceId,
      adminDistrictId,
    };
  }
  async function upload(user: ViewerScope, mediaType = 'image', hasAudio: boolean | null = null) {
    const [row] =
      await db.sql`insert into post_media_uploads (owner_user_id, storage_key, media_type, mime_type, size_bytes, width, height, has_audio)
      values (${user.userId}, ${`news-fixture/${randomUUID()}`}, ${mediaType}, ${mediaType === 'video' ? 'video/mp4' : 'image/webp'}, 100, 100, 100, ${hasAudio}) returning id`;
    return row!.id as string;
  }
  async function input(user: ViewerScope): Promise<NewsSubmission> {
    return {
      title: 'Yerel haber başlığı',
      body: 'Kendi çekimlerimle yerel haber metni.',
      originalMediaConfirmed: true,
      mediaTokens: [await upload(user)],
    };
  }
  async function approve(publicId: string, revision = 1, reviewer = admin) {
    await news.decide(reviewer, publicId, {
      decision: 'approve',
      expectedRevision: revision,
      reason: 'İçerik ve konum incelendi.',
    });
  }
  async function ageSubmissions(user: ViewerScope) {
    // Only this fixture author's news; simulate separate submission days without changing the server clock.
    await db.sql`update local_news set created_at = now() - interval '2 days' where author_user_id = ${user.userId}`;
  }
  async function fails(promise: Promise<unknown>, code: string) {
    await expect(promise).rejects.toMatchObject({ response: { code } });
  }

  function editorialSettings() {
    return new EditorialSettingsService(db, {
      NEWS_IMPORT_HOSTS: '',
      SESSION_SECRET: 'local-news-integration-fixture-key',
    } as ApiEnv);
  }

  it('only exposes approved, explicitly public news and withdraws access when consent is removed', async () => {
    const author = await member();
    const archive = new PublicNewsService(db, {} as ObjectStorageService);
    const original = {
      ...(await input(author)),
      title: 'Arşiv için onaylanacak haber',
      publicArchive: true,
      category: 'culture' as const,
    };
    const id = await news.submit(author, original);
    await fails(archive.article(id), 'PUBLIC_NEWS_NOT_FOUND');
    await approve(id);
    const article = await archive.article(id);
    expect(article.title).toBe(original.title);
    expect(article.category).toBe('culture');
    expect(article.media).toHaveLength(1);
    expect(article.slug).toBe(`arsiv-icin-onaylanacak-haber-${id}`);
    expect(await archive.article(article.slug)).toEqual(article);
    expect(article.publisherUsername).toBeTruthy();
    expect(article.publisherDisplayName).toBe('News Fixture');
    await db.sql`update user_profiles set hide_last_name = true where user_id = ${author.userId}`;
    expect(
      (await archive.list({ publisher: article.publisherUsername!, limit: 10 })).entries[0],
    ).toMatchObject({ slug: article.slug, publisherDisplayName: 'News' });
    const [published] = await db.sql<
      { post_id: string }[]
    >`select post_id from local_news where public_id = ${id}`;
    expect((await posts.listNewsForPosts([published!.post_id]))[0]?.publicSlug).toBe(article.slug);
    expect(
      (await archive.list({ province: 'amasya', category: 'culture', limit: 50 })).entries,
    ).toEqual(expect.arrayContaining([expect.objectContaining({ slug: article.slug })]));

    await news.submit(
      author,
      { ...original, title: 'Haberin güncellenmiş başlığı', expectedRevision: 1 },
      id,
    );
    expect((await archive.article(article.slug)).title).toBe(original.title);
    await approve(id, 2);
    expect((await archive.article(id)).slug).toBe(article.slug);
    expect(await archive.article(article.slug)).toMatchObject({
      title: 'Haberin güncellenmiş başlığı',
      publishedAt: article.publishedAt,
    });

    await news.submit(author, { ...original, publicArchive: false, expectedRevision: 2 }, id);
    await fails(archive.article(id), 'PUBLIC_NEWS_NOT_FOUND');
    await fails(archive.article(article.slug), 'PUBLIC_NEWS_NOT_FOUND');
    const mediaId = article.media[0]!.url.split('/').at(-1)!;
    await fails(archive.media(id, mediaId), 'PUBLIC_NEWS_NOT_FOUND');
    expect((await posts.listNewsForPosts([published!.post_id]))[0]?.publicSlug).toBeNull();
    expect(
      (await archive.list({ province: 'amasya', category: 'culture', limit: 50 })).entries,
    ).not.toEqual(expect.arrayContaining([expect.objectContaining({ slug: article.slug })]));
    expect((await archive.sitemapEntries()).map((entry) => entry.slug)).not.toContain(article.slug);
  });

  it('lists older public stories across archive sitemap files and keeps them out of the recent news sitemap', async () => {
    const archive = new PublicNewsService(db, {} as ObjectStorageService);
    const suffix = randomUUID();
    await db.sql`
      insert into editorial_news (slug, province_id, source_url, source_name, category, title,
        summary, body, status, published_at, created_by_user_id, updated_by_user_id)
      select 'sitemap-' || i || '-' || ${suffix}, ${provinceId},
        'https://example.org/sitemap/' || ${suffix} || '/' || i, 'SosyoSpark', 'news',
        'Arşiv haberi ' || i, 'Yerel topluluk etkinliğine ilişkin arşiv özeti.',
        'Önceden düzenlenen yerel etkinliğin ayrıntıları haber arşivinde yer alıyor.',
        'published', '2020-02-29T23:59:59Z'::timestamptz, ${admin.userId}, ${admin.userId}
      from generate_series(1, 1001) as list(i)`;

    expect(await archive.sitemapIndex()).toContainEqual({ month: '2020-02', pages: 2 });
    const first = await archive.sitemapEntries({ month: '2020-02', page: 1 });
    const second = await archive.sitemapEntries({ month: '2020-02', page: 2 });
    expect(first).toHaveLength(1000);
    expect(second).toHaveLength(1);
    expect(new Set([...first, ...second].map((entry) => entry.slug)).size).toBe(1001);
    expect(await archive.sitemapEntries({ month: '2020-03', page: 1 })).toEqual([]);
    expect((await archive.sitemapEntries()).some((entry) => entry.slug.endsWith(suffix))).toBe(
      false,
    );
  });

  it('keeps old published articles readable and protects their unpublished drafts', async () => {
    const editorial = new EditorialNewsService(
      db,
      editorialSettings(),
      {} as RateLimitService,
      {} as ObjectStorageService,
      new EditorialAgentsService(db, editorialSettings()),
    );
    const archive = new PublicNewsService(db, {} as ObjectStorageService);
    const slug = `amasya-etkinlik-takvimi-${randomUUID()}`;
    const sourceUrl = `https://example.org/${slug}`;
    const [item] = await db.sql<{ public_id: string }[]>`
      insert into editorial_news (slug, province_id, source_url, source_name, category, title,
        summary, body, created_by_user_id, updated_by_user_id)
      values (${slug}, ${provinceId}, ${sourceUrl}, 'Yerel takvim', 'culture',
        'Amasya etkinlik takvimi', 'Amasya etkinlik takvimi duyuruldu.',
        'Amasya etkinlik takvimi duyuruldu. Şehirdeki kültür etkinlikleri takvimde listeleniyor.',
        ${admin.userId}, ${admin.userId}) returning public_id
    `;
    const draft = (await editorial.list(admin.userId)).items.find((row) => row.slug === slug)!;
    expect(draft.publishedAt).toBeNull();
    await fails(archive.article(slug), 'PUBLIC_NEWS_NOT_FOUND');
    await fails(
      editorial.update(admin.userId, item!.public_id, {
        title: draft.title,
        summary: draft.summary,
        body: draft.body,
        category: draft.category,
        status: 'published',
        expectedVersion: draft.version,
      }),
      'EDITORIAL_AI_DISABLED',
    );
    await db.sql`update editorial_news set status = 'published', published_at = now() where public_id = ${item!.public_id}`;
    expect(await archive.article(slug)).toMatchObject({
      title: draft.title,
      sourceName: 'Yerel takvim',
      sourceUrl,
      publishedAt: expect.any(String),
    });
  });

  it('enforces stored AI settings and publishes generated media to the selected member’s province feed', async () => {
    const publisher = await member();
    const [profile] = await db.sql<
      { username: string }[]
    >`select username from user_profiles where user_id = ${publisher.userId}`;
    const settings = editorialSettings();
    const rate = { assertUserAction: vi.fn() } as unknown as RateLimitService;
    const webp = Buffer.from('fixture image bytes');
    const putObject = vi.fn(async () => {});
    const storage = {
      putObject,
      getObject: vi.fn(async () => ({ file: new StreamableFile(webp), contentType: 'image/webp' })),
    } as unknown as ObjectStorageService;
    const editorial = new EditorialNewsService(
      db,
      settings,
      rate,
      storage,
      new EditorialAgentsService(db, settings),
    );
    const archive = new PublicNewsService(db, storage);
    const link = `https://example.org/${randomUUID()}`;
    const source = {
      url: link,
      title: 'Yerel haber',
      name: 'Yerel kaynak',
      content: 'Haber kaynağından doğrulanmış bilgi.',
    };
    const article = {
      title: 'Belediye etkinlik duyurusu',
      summary: 'Belediye etkinlik tarihini duyurdu.',
      body: 'Amasya Belediyesi kültür etkinliğinin tarihini ve yapılacağı yeri duyurdu.',
    };
    const attempt = { sourceUrl: link, provinceId, category: 'culture' as const, publish: true };
    vi.mocked(editorialSource.fetchEditorialSource).mockResolvedValue(source);
    vi.mocked(prepareEditorialArticle).mockResolvedValue({
      article,
      image: {
        webp,
        width: 1280,
        height: 720,
        source: { buffer: webp, mimeType: 'image/webp', width: 1280, height: 720 },
      },
    });
    await fails(editorial.import(admin.userId, attempt), 'EDITORIAL_AI_DISABLED');
    await fails(settings.settings(publisher.userId), 'SUPER_ADMIN_ONLY');
    const previous = await settings.settings(admin.userId);
    const changes = {
      enabled: true,
      apiBaseUrl: 'https://gateway.example.org/v1/chat/completions',
      textModel: 'news-writer',
      imageModel: 'vendor/art/news',
      publisherUsername: profile!.username,
      rules: 'Resmî kaynağa atıf yap.',
      sourceHosts: ['example.org'],
    };
    const edited = await settings.update(
      admin.userId,
      editorialAiSettingsUpdateSchema.parse({
        ...changes,
        sourceHosts: [link, 'https://WWW.example.net/arsiv?bolge=amasya'],
        expectedVersion: previous.version,
        apiKey: 'sk-or-v1-fixture-only-api-key',
      }),
    );
    expect(edited.hasApiKey).toBe(true);
    expect(edited.apiBaseUrl).toBe('https://gateway.example.org/v1');
    expect(edited.sourceHosts).toEqual(['example.org', 'www.example.net']);
    expect(JSON.stringify(edited)).not.toContain('sk-or-v1');
    await fails(
      settings.update(admin.userId, {
        ...changes,
        apiBaseUrl: 'https://different.example.org/v1',
        expectedVersion: edited.version,
      }),
      'EDITORIAL_ENDPOINT_KEY_REQUIRED',
    );
    const [encrypted] = await db.sql`select encrypted_key from editorial_ai_settings where id = 1`;
    expect(encrypted?.encrypted_key).toMatch(/^v1:/);
    expect(encrypted?.encrypted_key).not.toContain('sk-or-v1');
    const testInput = { sourceUrl: link, expectedVersion: edited.version };
    await fails(editorial.testConnection(publisher.userId, testInput), 'SUPER_ADMIN_ONLY');
    vi.mocked(preflightEditorialModels).mockRejectedValueOnce(
      editorialError('EDITORIAL_PROVIDER_MODEL_UNLISTED', 422, { stage: 'image' }),
    );
    await expect(editorial.testConnection(admin.userId, testInput)).resolves.toEqual({
      error: { code: 'EDITORIAL_PROVIDER_MODEL_UNLISTED', stage: 'image' },
    });
    await expect(editorial.testConnection(admin.userId, testInput)).resolves.toMatchObject({
      ...article,
      rulesChecked: 1,
      imageUrl: `data:image/webp;base64,${webp.toString('base64')}`,
      textModel: changes.textModel,
      imageModel: changes.imageModel,
    });
    expect(putObject).not.toHaveBeenCalled();
    expect(await db.sql`select id from editorial_news where source_url = ${link}`).toHaveLength(0);
    const draft = await editorial.import(admin.userId, { ...attempt, publish: false });
    expect(draft.imageUrl).toBeTruthy();
    await fails(archive.article(draft.slug), 'PUBLIC_NEWS_NOT_FOUND');
    expect(putObject).toHaveBeenCalledOnce();
    expect(prepareEditorialArticle).toHaveBeenCalledWith(
      expect.objectContaining({
        apiBaseUrl: edited.apiBaseUrl,
        textModel: changes.textModel,
        imageModel: changes.imageModel,
        rules: [changes.rules],
      }),
      source,
    );
    const newer = await settings.update(admin.userId, {
      ...changes,
      rules: 'Kaynaktaki tarihi aynen kullan.',
      expectedVersion: edited.version,
    });
    const publish = {
      ...article,
      category: 'culture' as const,
      status: 'published' as const,
      expectedVersion: draft.version,
    };
    vi.mocked(checkEditorialRules).mockRejectedValueOnce({
      response: { code: 'EDITORIAL_RULES_REJECTED' },
    });
    await fails(
      editorial.update(admin.userId, draft.publicId, publish),
      'EDITORIAL_RULES_REJECTED',
    );
    await fails(archive.article(draft.slug), 'PUBLIC_NEWS_NOT_FOUND');
    const published = await editorial.update(admin.userId, draft.publicId, publish);
    expect(checkEditorialRules).toHaveBeenLastCalledWith(
      expect.objectContaining({ rules: [newer.rules] }),
      source,
      article,
      webp,
      true,
    );
    expect(published.publisherUsername).toBe(profile!.username);
    const [post] = await db.sql<
      { id: string; public_id: string; author_user_id: string; province_id: string }[]
    >`
      select p.id, p.public_id, p.author_user_id, p.province_id from posts p join editorial_news n on n.post_id = p.id
      where n.public_id = ${draft.publicId} and p.status = 'published' and p.scope = 'province' and p.show_in_feed`;
    expect(post).toMatchObject({ author_user_id: publisher.userId, province_id: provinceId });
    const publicArticle = await archive.article(draft.slug);
    expect(publicArticle).toMatchObject({
      publisherUsername: profile!.username,
      publisherDisplayName: 'News Fixture',
    });
    expect(publicArticle.imageGenerated).toBe(true);
    expect(publicArticle.media).toHaveLength(1);
    expect(await archive.media(draft.publicId, draft.publicId)).toHaveProperty(
      'contentType',
      'image/webp',
    );
    await editorial.update(admin.userId, draft.publicId, {
      ...publish,
      status: 'withdrawn',
      expectedVersion: published.version,
    });
    await fails(archive.media(draft.publicId, draft.publicId), 'PUBLIC_NEWS_NOT_FOUND');
    expect((await db.sql`select status from posts where id = ${post!.id}`)[0]?.status).toBe(
      'deleted',
    );
    const directUrl = `https://example.org/${randomUUID()}`;
    vi.mocked(editorialSource.fetchEditorialSource).mockResolvedValueOnce({
      ...source,
      url: directUrl,
      title: 'Belediye kültür etkinliğinin takvimini duyurdu',
      content: article.body,
    });
    const direct = await editorial.import(admin.userId, { ...attempt, sourceUrl: directUrl });
    expect(direct).toMatchObject({ status: 'published', publisherUsername: profile!.username });
    const [directPost] = await db.sql<{ post_id: string }[]>`
      select post_id from editorial_news where public_id = ${direct.publicId}`;
    expect(await posts.listNewsForPosts([directPost!.post_id])).toMatchObject([
      {
        editorialSlug: direct.slug,
        editorialBody: article.title + '\n\n' + article.body,
        imageGenerated: true,
      },
    ]);
    expect(await archive.article(direct.slug)).toMatchObject({
      imageGenerated: true,
      publisherUsername: profile!.username,
    });
    await settings.update(admin.userId, {
      ...changes,
      enabled: false,
      imageModel: '',
      expectedVersion: newer.version,
    });
    await fails(editorial.import(admin.userId, attempt), 'EDITORIAL_AI_DISABLED');

    const manualSource = {
      ...source,
      url: `https://example.org/${randomUUID()}`,
      title: 'Mahalle kütüphanesi ziyaretçilere açıldı',
      content: 'Mahalle kütüphanesi onarımın ardından hafta içi yeniden ziyaretçi kabul ediyor.',
    };
    vi.mocked(editorialSource.fetchEditorialSource)
      .mockResolvedValueOnce(manualSource)
      .mockResolvedValueOnce(manualSource);
    const manualDraft = await editorial.import(admin.userId, {
      ...attempt,
      sourceUrl: manualSource.url,
      publish: false,
      manual: true,
    });
    expect(manualDraft).toMatchObject({ status: 'draft', imageGenerated: false });
    await fails(archive.article(manualDraft.slug), 'PUBLIC_NEWS_NOT_FOUND');
    const imageWrites = putObject.mock.calls.length;
    const manual = await editorial.update(admin.userId, manualDraft.publicId, {
      ...publish,
      expectedVersion: manualDraft.version,
      manual: true,
    });
    expect(manual).toMatchObject({
      status: 'published',
      publisherUsername: profile!.username,
      imageGenerated: false,
    });
    expect(putObject).toHaveBeenCalledTimes(imageWrites);
    const [manualPost] = await db.sql<{ post_id: string }[]>`
      select post_id from editorial_news where public_id = ${manual.publicId}`;
    expect(await posts.listNewsForPosts([manualPost!.post_id])).toMatchObject([
      { editorialSlug: manual.slug, imageGenerated: false },
    ]);
  });

  it('publishes only one draft when different sources report the same event concurrently', async () => {
    const publisher = await member();
    const [profile] = await db.sql<{ username: string }[]>`
      select username from user_profiles where user_id = ${publisher.userId}`;
    const settings = editorialSettings();
    const current = await settings.settings(admin.userId);
    await settings.update(admin.userId, {
      ...current,
      enabled: false,
      apiKey: 'fixture-key-for-story-deduplication',
      publisherUsername: profile!.username,
      sourceHosts: ['north.example.org', 'local.example.org'],
      expectedVersion: current.version,
    });
    const webp = Buffer.from('deduplication fixture image');
    const storage = {
      putObject: vi.fn(async () => {}),
      getObject: vi.fn(async () => ({ file: new StreamableFile(webp), contentType: 'image/webp' })),
    } as unknown as ObjectStorageService;
    const makeService = () =>
      new EditorialNewsService(
        db,
        settings,
        { assertUserAction: vi.fn() } as unknown as RateLimitService,
        storage,
        new EditorialAgentsService(db, settings),
      );
    const a = makeService();
    const b = makeService();
    const sources = [
      {
        url: 'https://north.example.org/kar-yagisi-koy-yollari',
        title: 'Amasya genelinde kar yağışı nedeniyle 30 köy yolu ulaşıma kapandı',
        content:
          'Yoğun kar yağışı Amasya genelinde 30 köy yolunu kapattı. İl Özel İdaresi ekipleri kapanan yolları yeniden ulaşıma açmak için çalışmalarını sürdürüyor.',
        name: 'North',
      },
      {
        url: 'https://local.example.org/amasya-kardan-kapanan-yollar',
        title: "Amasya'da 30 Köyün Yolu Kardan Kapandı!",
        content:
          'Amasya’da kar yüzünden kapanan 30 köy yoluna İl Özel İdaresi ekipleri müdahale ediyor. Çalışmaların ardından yolların yeniden açılması bekleniyor.',
        name: 'Local',
      },
    ];
    const article = {
      title: 'Amasya’da kar nedeniyle 30 köy yoluna ulaşım kapandı',
      summary: 'İl Özel İdaresi, kapanan 30 köy yolunda çalışma yürütüyor.',
      body: 'Amasya’da yağan kar nedeniyle 30 köy yolu kapandı. İl Özel İdaresi ekipleri ulaşımı sağlamak için çalışmalarına devam ediyor.',
    };
    vi.mocked(editorialSource.fetchEditorialSource).mockImplementation(async (url) =>
      sources.find((source) => source.url === url.href)!,
    );
    vi.mocked(prepareEditorialArticle).mockResolvedValue({
      article,
      image: {
        webp,
        width: 640,
        height: 360,
        source: { buffer: webp, mimeType: 'image/webp', width: 640, height: 360 },
      },
    });
    const draft = (service: EditorialNewsService, sourceUrl: string) =>
      service.import(admin.userId, {
        sourceUrl,
        provinceId,
        category: 'news',
        manual: true,
        publish: false,
      });
    const [first, second] = [await draft(a, sources[0]!.url), await draft(b, sources[1]!.url)];
    const publish = (service: EditorialNewsService, candidate: typeof first) =>
      service.update(admin.userId, candidate.publicId, {
        ...article,
        category: 'news',
        status: 'published',
        manual: true,
        expectedVersion: candidate.version,
      });
    const results = await Promise.allSettled([publish(a, first), publish(b, second)]);
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(results.find((result) => result.status === 'rejected')).toMatchObject({
      reason: { response: { code: 'EDITORIAL_STORY_ALREADY_PUBLISHED' } },
    });
    const rows = await db.sql<{ status: string; post_id: string | null }[]>`
      select status, post_id from editorial_news where public_id in (${first.publicId}, ${second.publicId})`;
    expect(rows.filter((row) => row.status === 'published' && row.post_id)).toHaveLength(1);
    expect(rows).toContainEqual({ status: 'draft', post_id: null });
  });

  it('publishes only fresh articles to assigned regions and exempts selected publishers from the news quota', async () => {
    const districtPublisher = await member();
    const otherPublisher = await member('standard_user', otherProvinceId, outsideDistrictId);
    const usernames = await db.sql<{ user_id: string; username: string }[]>`
      select user_id, username from user_profiles where user_id in (${districtPublisher.userId}, ${otherPublisher.userId})`;
    const nameFor = (id: string) => usernames.find((user) => user.user_id === id)!.username;
    const settings = editorialSettings();
    const agents = new EditorialAgentsService(db, settings);
    const storage = { putObject: vi.fn(async () => {}) } as unknown as ObjectStorageService;
    const editorial = new EditorialNewsService(
      db,
      settings,
      {} as RateLimitService,
      storage,
      agents,
    );
    const scanner = new EditorialAutomationService(db, editorial, { NODE_ENV: 'test' } as ApiEnv);
    const global = await settings.settings(admin.userId);
    await settings.update(admin.userId, {
      ...global,
      enabled: false,
      expectedVersion: global.version,
      apiKey: 'fixture-key-for-automation',
    });
    const first = {
      name: 'Yerel ilçe haberleri',
      sourceUrl: 'https://amasya.example.org/',
      provinceId,
      districtId,
      publisherUsername: nameFor(districtPublisher.userId),
      category: 'news' as const,
      textModel: 'amasya-writer',
      imageModel: '',
      rules: 'Yeri koru.',
    };
    await fails(
      agents.save(admin.userId, { ...first, publisherUsername: nameFor(otherPublisher.userId) }),
      'EDITORIAL_AGENT_PUBLISHER_REGION',
    );
    const district = await agents.save(admin.userId, first);
    const city = await agents.save(admin.userId, {
      ...first,
      name: 'İzmir haberleri',
      sourceUrl: 'https://izmir.example.net/',
      provinceId: otherProvinceId,
      districtId: null,
      publisherUsername: nameFor(otherPublisher.userId),
      textModel: 'izmir-writer',
      imageModel: 'izmir-image',
    });
    expect(district).toMatchObject({ enabled: false, activatedAt: null });
    const toggles = [district, city].map(({ id, version }) => ({ id, version }));
    await fails(
      agents.toggle(districtPublisher.userId, { enabled: true, agents: toggles }),
      'SUPER_ADMIN_ONLY',
    );
    const active = (await agents.toggle(admin.userId, { enabled: true, agents: toggles })).agents;
    expect(active.filter((row) => row.enabled && row.activatedAt)).toHaveLength(2);

    const now = Date.now();
    await db.sql`update editorial_ai_agents set activated_at = ${new Date(now - 10_000).toISOString()}
      where id in (${district.id}, ${city.id})`;
    const old = new Date(now - 15_000).toUTCString();
    const recent = new Date(now - 2000).toUTCString();
    vi.mocked(editorialSource.fetchEditorialDocument)
      .mockClear()
      .mockImplementation(async (url) => ({
        url,
        body: `<rss><channel>
          <item><link>${url.origin}/eski-haber</link><pubDate>${old}</pubDate></item>
          <item><link>${url.origin}/yeni-haber</link><pubDate>${recent}</pubDate></item>
          <item><link>${url.origin}/tarihsiz-haber</link></item>
        </channel></rss>`,
      }));
    vi.mocked(editorialSource.fetchEditorialSource)
      .mockClear()
      .mockImplementation(async (url) => ({
        url: url.href,
        title: url.hostname.startsWith('amasya')
          ? 'Amasya’da taş köprü onarılıyor'
          : 'İzmir vapur hatları değişiyor',
        name: 'Kaynak',
        content: url.hostname.startsWith('amasya')
          ? 'Amasya kent merkezinde bulunan tarihi taş köprünün onarımı için belediye çalışma başlattı.'
          : 'İzmir Körfezi’nde çalışan vapurlar yaz sezonunda iskeleler arasında yeni bir tarife uygulayacak.',
      }));
    const webp = Buffer.from('automation test image');
    vi.mocked(prepareEditorialArticle)
      .mockClear()
      .mockResolvedValue({
        article: {
          title: 'Yerel gelişme duyuruldu',
          summary: 'Kentte beklenen gelişme kamuoyuna duyuruldu.',
          body: 'Kentte beklenen gelişme hakkında yerel kaynaktan kamuoyuna açıklama yapıldı.',
        },
        image: {
          webp,
          width: 1280,
          height: 720,
          source: { buffer: webp, mimeType: 'image/webp', width: 1280, height: 720 },
        },
      });
    await scanner.runNext();
    await scanner.runNext();
    expect(
      vi
        .mocked(editorialSource.fetchEditorialDocument)
        .mock.calls.map(([url]) => url.href)
        .sort(),
    ).toEqual(['https://amasya.example.org/', 'https://izmir.example.net/']);
    expect(vi.mocked(prepareEditorialArticle)).toHaveBeenCalledTimes(2);
    expect(prepareEditorialArticle).toHaveBeenCalledWith(
      expect.objectContaining({
        textModel: 'amasya-writer',
        imageModel: '',
        rules: expect.arrayContaining([expect.stringContaining('Amasya'), 'Yeri koru.']),
      }),
      expect.objectContaining({ url: 'https://amasya.example.org/yeni-haber' }),
    );
    const actual = await db.sql<
      { slug: string; agent_id: string }[]
    >`select n.slug, n.agent_id, n.source_url, p.scope, p.district_id, p.province_id, p.author_user_id
      from editorial_news n join posts p on n.post_id = p.id where n.agent_id in (${district.id}, ${city.id})`;
    expect(actual).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          agent_id: district.id,
          scope: 'district',
          district_id: districtId,
          province_id: provinceId,
          author_user_id: districtPublisher.userId,
          source_url: 'https://amasya.example.org/yeni-haber',
        }),
        expect.objectContaining({
          agent_id: city.id,
          scope: 'province',
          district_id: null,
          province_id: otherProvinceId,
          author_user_id: otherPublisher.userId,
          source_url: 'https://izmir.example.net/yeni-haber',
        }),
      ]),
    );
    const districtArticle = actual.find((row) => row.agent_id === district.id);
    const archive = new PublicNewsService(db, storage);
    expect(await archive.article(districtArticle!.slug)).toMatchObject({
      imageGenerated: false,
      media: [{ type: 'image', url: expect.stringMatching(/^\/api\/v1\/public\/news\//) }],
    });
    expect(storage.putObject).toHaveBeenCalledWith({
      key: expect.stringMatching(/\.webp$/),
      body: webp,
      mimeType: 'image/webp',
    });
    expect(actual).toHaveLength(2);
    expect(
      await new PublicNewsService(db, storage).article(
        actual.find((row) => row.agent_id === district.id)!.slug,
      ),
    ).toMatchObject({ districtName: 'Merkez' });
    expect((await news.eligibility(districtPublisher)).unlimited).toBe(true);
    for (let index = 0; index < 3; index++)
      await news.submit(districtPublisher, await input(districtPublisher));
    expect(await news.eligibility(districtPublisher)).toMatchObject({
      submissionsToday: 3,
      unlimited: true,
    });
    const paused = await agents.toggle(admin.userId, {
      enabled: false,
      agents: active.map(({ id, version }) => ({ id, version })),
    });
    expect(paused.agents.every((row) => !row.enabled)).toBe(true);
    const count = vi.mocked(editorialSource.fetchEditorialDocument).mock.calls.length;
    await scanner.runNext();
    expect(vi.mocked(editorialSource.fetchEditorialDocument)).toHaveBeenCalledTimes(count);
    const resume = paused.agents.map(({ id, version }) => ({ id, version }));
    await agents.toggle(admin.userId, { enabled: true, agents: resume });
    await scanner.runNext();
    await scanner.runNext();
    expect(vi.mocked(prepareEditorialArticle)).toHaveBeenCalledTimes(2);
    expect(
      (await agents.list(admin.userId)).agents.every(({ lastResult }) => lastResult === 'waiting'),
    ).toBe(true);

    await db.sql`update editorial_ai_agents set next_scan_at = now(), activated_at = ${new Date(now - 10_000).toISOString()}
      where id = ${district.id}`;
    vi.mocked(editorialSource.fetchEditorialDocument).mockResolvedValueOnce({
      url: new URL(first.sourceUrl),
      body: `<rss><channel><item><link>/okunamayan-haber</link><pubDate>${recent}</pubDate></item></channel></rss>`,
    });
    vi.mocked(editorialSource.fetchEditorialSource).mockRejectedValueOnce(
      editorialError('EDITORIAL_SOURCE_NO_ARTICLE'),
    );
    await scanner.runNext();
    expect((await agents.lookup(district.id)).last_result).toBe(
      'EDITORIAL_AGENT_SOURCE_UNREADABLE',
    );
    expect(prepareEditorialArticle).toHaveBeenCalledTimes(2);
    const attempts = vi.mocked(editorialSource.fetchEditorialSource).mock.calls.length;
    const unreadable = {
      url: new URL(first.sourceUrl),
      body: `<rss><channel><item><link>/okunamayan-haber</link><pubDate>${recent}</pubDate></item></channel></rss>`,
    };
    await db.sql`update editorial_ai_agents set next_scan_at=now() where id=${district.id}`;
    vi.mocked(editorialSource.fetchEditorialDocument).mockResolvedValueOnce(unreadable);
    await scanner.runNext();
    expect(editorialSource.fetchEditorialSource).toHaveBeenCalledTimes(attempts);
    await db.sql`update editorial_ai_agent_skips set skipped_at=now()-interval '61 minutes' where agent_id=${district.id} and source_url like '%/okunamayan-haber'`;
    await db.sql`update editorial_ai_agents set next_scan_at=now() where id=${district.id}`;
    vi.mocked(editorialSource.fetchEditorialDocument).mockResolvedValueOnce(unreadable);
    vi.mocked(editorialSource.fetchEditorialSource).mockRejectedValueOnce(
      editorialError('EDITORIAL_SOURCE_NO_ARTICLE'),
    );
    await scanner.runNext();
    expect(editorialSource.fetchEditorialSource).toHaveBeenCalledTimes(attempts + 1);
    const [retry] =
      await db.sql`select skipped_at>now()-interval '1 minute' as refreshed from editorial_ai_agent_skips where agent_id=${district.id} and source_url like '%/okunamayan-haber'`;
    expect(retry!.refreshed).toBe(true);
  });

  it('keeps submissions and media private until scoped review, then reaches all province districts without interests', async () => {
    const author = await member();
    const neighbor = await member('standard_user', provinceId, otherDistrictId);
    const outsider = await member('standard_user', otherProvinceId, outsideDistrictId);
    const payload = await input(author);
    const id = await news.submit(author, payload);
    const pending = newsItemSchema.parse(await news.detail(author, id));
    expect(pending.status).toBe('pending');
    expect(pending.postPublicId).toBeNull();
    await fails(news.detail(neighbor, id), 'NEWS_NOT_FOUND');
    await fails(news.mediaKey(outsider, id, payload.mediaTokens[0]!), 'NEWS_NOT_FOUND');
    expect(await news.mediaKey(districtAdmin, id, payload.mediaTokens[0]!)).toMatch(
      /^news-fixture/,
    );
    await approve(id, 1, districtAdmin);
    const published = await news.detail(author, id);
    expect(published.status).toBe('approved');
    expect(published.postPublicId).toBeTruthy();
    expect(
      (await posts.listVisibleFeed({ scope: neighbor, limit: 50 })).some(
        (p) => p.publicId === published.postPublicId,
      ),
    ).toBe(true);
    expect(await posts.findVisiblePostByPublicId(outsider, published.postPublicId!)).toBeNull();
    const [post] =
      await db.sql`select id, interest_id from posts where public_id = ${published.postPublicId}`;
    expect(post!.interest_id).toBeNull();
    expect((await posts.listNewsForPosts([post!.id]))[0]).toMatchObject({
      publicId: id,
      title: payload.title,
      isReporter: false,
    });
    const [message] =
      await db.sql`select body, cta_path from system_messages where recipient_user_id = ${author.userId} and subject = 'Haberin onaylandı'`;
    expect(message!.body).toContain('incelendi');
    expect(message!.cta_path).toBe('/profil#news-composer');
    expect((await news.history(author, id)).events.some((e) => e.action === 'approve')).toBe(true);
    await db.sql`insert into user_blocks (blocker_user_id, blocked_user_id) values (${neighbor.userId}, ${author.userId})`;
    expect(await posts.findVisiblePostByPublicId(neighbor, published.postPublicId!)).toBeNull();
  });

  it('accepts only an active super admin approval for a pending own story and audits the decision', async () => {
    const selfId = await news.submit(admin, await input(admin));
    const queue = await news.list(admin, { limit: 50, status: 'pending' }, true);
    expect(queue.items.find((n) => n.publicId === selfId)).toMatchObject({
      reviewable: true,
      approvalOnly: true,
    });
    await fails(approve(selfId, 2), 'NEWS_REVISION_CONFLICT');
    for (const decision of ['reject', 'request_changes'] as const) {
      await fails(
        news.decide(admin, selfId, { decision, expectedRevision: 1, reason: 'Yönetici işlemi.' }),
        'NEWS_REVIEW_FORBIDDEN',
      );
    }
    await approve(selfId);
    expect(await news.detail(admin, selfId)).toMatchObject({
      status: 'approved',
      publishedRevision: 1,
    });
    await fails(approve(selfId), 'NEWS_NOT_PENDING');
    const entries =
      await db.sql`select metadata->>'reason' as reason from admin_audit_events where actor_user_id=${admin.userId} and target_public_id=${selfId} and action='news.self_approved'`;
    expect(entries).toHaveLength(1);
    expect(entries[0]?.reason).toBe('İçerik ve konum incelendi.');
    const revoked = await member('super_admin');
    const otherId = await news.submit(revoked, await input(revoked));
    await db.sql`update platform_role_assignments set active=false,revoked_at=now() where user_id=${revoked.userId}`;
    await fails(approve(otherId, 1, revoked), 'NEWS_REVIEW_FORBIDDEN');
  });
  it('rejects regional self approval, out-of-scope admins and revoked assignment snapshots', async () => {
    for (const reviewer of [districtAdmin, await member('province_admin'), await member()]) {
      const selfId = await news.submit(reviewer, await input(reviewer));
      await fails(approve(selfId, 1, reviewer), 'NEWS_REVIEW_FORBIDDEN');
      if (reviewer.platformRole !== 'standard_user') {
        const queue = await news.list(reviewer, { limit: 50, status: 'pending' }, true);
        expect(queue.items.find((n) => n.publicId === selfId)).toMatchObject({
          reviewable: false,
          approvalOnly: false,
        });
      }
    }
    const author = await member('standard_user', provinceId, otherDistrictId);
    const id = await news.submit(author, await input(author));
    await fails(approve(id, 1, districtAdmin), 'NEWS_REVIEW_FORBIDDEN');
    const wrongProvince = await member('province_admin', otherProvinceId, outsideDistrictId);
    await fails(approve(id, 1, wrongProvince), 'NEWS_REVIEW_FORBIDDEN');
    const stale = await member('province_admin');
    await db.sql`update platform_role_assignments set active = false, revoked_at = now() where user_id = ${stale.userId}`;
    await fails(approve(id, 1, stale), 'NEWS_REVIEW_FORBIDDEN');
    expect(
      (await news.list(districtAdmin, { limit: 50 }, true)).items.some((n) => n.publicId === id),
    ).toBe(false);
    const queue = await news.list(admin, { limit: 50, status: 'pending' }, true);
    expect(queue.items.find((n) => n.publicId === id)).toMatchObject({ reviewable: true });
    expect((await news.pendingCount(admin)).pending).toBeGreaterThan(
      (await news.pendingCount(districtAdmin)).pending,
    );
    await fails(news.pendingCount(author), 'NEWS_REVIEW_FORBIDDEN');
  });

  it('serializes concurrent daily submissions and does not refund rejected or removed news', async () => {
    const author = await member();
    const payloads = await Promise.all([input(author), input(author), input(author)]);
    const results = await Promise.allSettled(payloads.map((p) => news.submit(author, p)));
    const successful = results.filter(
      (r): r is PromiseFulfilledResult<string> => r.status === 'fulfilled',
    );
    expect(successful).toHaveLength(2);
    expect(results.find((r) => r.status === 'rejected')).toMatchObject({
      reason: { response: { code: 'NEWS_DAILY_LIMIT' } },
    });
    await news.decide(admin, successful[0]!.value, {
      decision: 'reject',
      reason: 'Haber doğrulanamadı.',
      expectedRevision: 1,
    });
    await news.decide(author, successful[1]!.value, {
      decision: 'remove',
      reason: 'Haberi geri çekiyorum.',
      expectedRevision: 1,
    });
    expect((await news.eligibility(author)).submissionsToday).toBe(2);
    await fails(news.submit(author, await input(author)), 'NEWS_DAILY_LIMIT');
    const [unclaimed] =
      await db.sql`select count(*)::int as count from post_media_uploads where owner_user_id = ${author.userId} and status = 'pending'`;
    expect(unclaimed!.count).toBe(2); // Rejected quota transactions do not claim uploads.
  });

  it('keeps the old approved body/media visible until revision approval and guards lost updates', async () => {
    const author = await member();
    const first = await input(author);
    const id = await news.submit(author, first);
    await approve(id);
    const initial = await news.detail(author, id);
    const second = {
      ...(await input(author)),
      title: 'Düzeltilmiş yeni haber',
      expectedRevision: 1,
    };
    await news.submit(author, second, id);
    await fails(news.submit(author, second, id), 'NEWS_REVISION_CONFLICT');
    const [publishedPost] =
      await db.sql`select id from posts where public_id=${initial.postPublicId}`;
    expect((await posts.listNewsForPosts([publishedPost!.id]))[0]?.title).toBe(first.title);
    expect((await posts.findVisiblePostByPublicId(author, initial.postPublicId!))!.body).toContain(
      first.title,
    );
    await news.decide(admin, id, {
      decision: 'request_changes',
      reason: 'Kaynağı daha açık belirt.',
      expectedRevision: 2,
    });
    expect((await news.detail(author, id)).publishedRevision).toBe(1);
    await news.submit(author, { ...second, expectedRevision: 2 }, id);
    await approve(id, 3);
    expect((await posts.findVisiblePostByPublicId(author, initial.postPublicId!))!.body).toContain(
      second.title,
    );
    expect((await news.eligibility(author)).approvedCount).toBe(1);
    expect((await news.eligibility(author)).submissionsToday).toBe(1);
    await news.decide(author, id, {
      decision: 'remove',
      reason: 'Haberimi geri çekiyorum.',
      expectedRevision: 3,
    });
    expect(await posts.findVisiblePostByPublicId(author, initial.postPublicId!)).toBeNull();
    await fails(news.submit(author, { ...second, expectedRevision: 3 }, id), 'NEWS_REMOVED');
  });

  it('requires ten distinct approvals, honors revocation and only permits super-admin reinstatement', async () => {
    const author = await member();
    for (let i = 0; i < 9; i++) {
      await ageSubmissions(author);
      const id = await news.submit(author, await input(author));
      await approve(id);
    }
    expect((await news.eligibility(author)).reporterStatus).toBe('none');
    await ageSubmissions(author);
    const tenth = await news.submit(author, await input(author));
    await approve(tenth);
    expect(await news.eligibility(author)).toMatchObject({
      approvedCount: 10,
      reporterStatus: 'active',
    });
    expect(await badges.listForUser(author.userId)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ slug: 'reporter-amasya', source: 'local_news' }),
      ]),
    );
    const direct = await news.submit(author, await input(author));
    expect((await news.detail(author, direct)).status).toBe('approved');
    expect((await news.eligibility(author)).approvedCount).toBe(10);
    await fails(
      news.setReporter(districtAdmin, author.userId, provinceId, {
        action: 'revoke',
        reason: 'İnceleme nedeniyle geri al.',
      }),
      'NEWS_SUPER_ADMIN_REQUIRED',
    );
    await news.setReporter(admin, author.userId, provinceId, {
      action: 'revoke',
      reason: 'İhlal nedeniyle geri alındı.',
    });
    expect((await badges.listForUser(author.userId)).some((b) => b.source === 'local_news')).toBe(
      false,
    );
    await ageSubmissions(author);
    const afterRevoke = await news.submit(author, await input(author));
    expect((await news.detail(author, afterRevoke)).status).toBe('pending');
    await approve(afterRevoke);
    expect((await news.eligibility(author)).reporterStatus).toBe('revoked');
    await news.setReporter(admin, author.userId, provinceId, {
      action: 'reinstate',
      reason: 'İnceleme tamamlandı, geri ver.',
    });
    expect((await news.eligibility(author)).reporterStatus).toBe('active');
    const audit =
      await db.sql`select action from admin_audit_events where target_public_id = ${author.userId} and action like 'news.reporter_%'`;
    expect(audit.map((a) => a.action).sort()).toEqual([
      'news.reporter_reinstate',
      'news.reporter_revoke',
    ]);
  });

  it('does not transfer a province badge or reset the daily quota after moving', async () => {
    const author = await member();
    await db.sql`insert into local_reporters (user_id, province_id, status) values (${author.userId}, ${provinceId}, 'active')`;
    const first = await news.submit(author, await input(author));
    await db.sql`update user_locations set province_id = ${otherProvinceId}, district_id = ${outsideDistrictId} where user_id = ${author.userId} and is_active`;
    const moved = { ...author, provinceId: otherProvinceId, districtId: outsideDistrictId };
    expect((await badges.listForUser(author.userId)).some((b) => b.source === 'local_news')).toBe(
      false,
    );
    expect(await news.eligibility(moved)).toMatchObject({
      submissionsToday: 1,
      approvedCount: 0,
      reporterStatus: 'none',
    });
    await fails(news.submit(author, await input(author)), 'NEWS_LOCATION_CHANGED');
    await fails(
      news.submit(moved, { ...(await input(author)), expectedRevision: 1 }, first),
      'NEWS_LOCATION_CHANGED',
    );
    const second = await news.submit(moved, await input(author));
    expect((await news.detail(moved, second)).status).toBe('pending');
    await fails(news.submit(moved, await input(author)), 'NEWS_DAILY_LIMIT');
  });

  it('rejects borrowed, silent, mixed or unverified video media, but accepts verified audio', async () => {
    const author = await member();
    const stranger = await member();
    const base = await input(author);
    await fails(news.submit(stranger, base), 'NEWS_MEDIA_INVALID');
    for (const audio of [false, null])
      await fails(
        news.submit(author, { ...base, mediaTokens: [await upload(author, 'video', audio)] }),
        'NEWS_MEDIA_INVALID',
      );
    await fails(
      news.submit(author, {
        ...base,
        mediaTokens: [base.mediaTokens[0]!, await upload(author, 'video', true)],
      }),
      'NEWS_MEDIA_INVALID',
    );
    const id = await news.submit(author, {
      ...base,
      body: '',
      mediaTokens: [await upload(author, 'video', true)],
    });
    expect((await news.detail(author, id)).media[0]!.hasAudio).toBe(true);
    expect((await news.eligibility(author)).submissionsToday).toBe(1);
  });

  it('filters the pending review queue and paginates reporter management without a fixed 100-user cap', async () => {
    const author = await member();
    const id = await news.submit(author, await input(author));
    expect(
      (await news.list(admin, { limit: 50, status: 'pending' }, true)).items.some(
        (n) => n.publicId === id,
      ),
    ).toBe(true);
    await approve(id);
    expect(
      (await news.list(admin, { limit: 50, status: 'pending' }, true)).items.some(
        (n) => n.publicId === id,
      ),
    ).toBe(false);
    expect((await news.list(author, { limit: 1, status: 'approved' })).items[0]?.publicId).toBe(id);
    const second = await member();
    for (const person of [author, second])
      await db.sql`insert into local_reporters (user_id, province_id, status)
      values (${person.userId}, ${provinceId}, 'active')`;
    const firstPage = await news.reporters(admin, { offset: 0, limit: 1, search: 'news_' });
    expect(firstPage.reporters).toHaveLength(1);
    expect(firstPage.nextOffset).toBe(1);
    const nextPage = await news.reporters(admin, {
      offset: firstPage.nextOffset!,
      limit: 1,
      search: 'news_',
    });
    expect(nextPage.reporters[0]?.userId).not.toBe(firstPage.reporters[0]?.userId);
    await fails(
      news.reporters(districtAdmin, { offset: 0, limit: 20, search: '' }),
      'NEWS_SUPER_ADMIN_REQUIRED',
    );
  });

  it('does not let news or reporter authority bypass posting sanctions and inactive accounts', async () => {
    const author = await member();
    const pending = await news.submit(author, await input(author));
    await db.sql`insert into local_reporters (user_id, province_id, status)
      values (${author.userId}, ${provinceId}, 'active')`;
    await db.sql`insert into moderation_sanctions
      (target_user_id, sanction_type, restriction_scope, reason_code, admin_note, issued_by_user_id, expires_at)
      values (${author.userId}, 'temporary_restriction', 'posting', 'other', 'Isolated news test', ${admin.userId}, now() + interval '1 day')`;
    await fails(news.submit(author, await input(author)), 'MODERATION_SANCTION_ACTIVE');
    await fails(approve(pending), 'MODERATION_SANCTION_ACTIVE');
    expect((await news.detail(author, pending)).status).toBe('pending');
    await db.sql`update moderation_sanctions set status = 'revoked' where target_user_id = ${author.userId}`;
    await db.sql`update users set status = 'suspended' where id = ${author.userId}`;
    await fails(news.submit(author, await input(author)), 'NEWS_ACCOUNT_INACTIVE');
    await fails(approve(pending), 'NEWS_ACCOUNT_INACTIVE');
  });
});
