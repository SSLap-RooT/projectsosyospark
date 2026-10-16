/** Isolated real-component preview; never connects to production. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { renderToStaticMarkup } from 'react-dom/server';
import { postSchema } from '@sosyospark/contracts';
import { PostCard } from '../src/features/feed/post-card';
import { getMessages, type Locale } from '../src/features/locale';

const id = '00000000-0000-4000-8000-000000000001';
const css = (
  await Promise.all(
    [
      ...['tokens', 'base', 'components'].map(
        (name) => `../../../packages/ui/src/styles/${name}.css`,
      ),
      ...['tokens', 'base', 'layout', 'components', 'social'].map(
        (name) => `../src/design/${name}.css`,
      ),
    ].map((file) => readFile(new URL(file, import.meta.url), 'utf8')),
  )
).join('\n');
const browser = await chromium.launch({ headless: true });
try {
  for (const locale of ['tr', 'en', 'de'] as Locale[]) {
    for (const name of ['Doğa yürüyüşü', 'UzunKesintisizİlgiAlanı'.repeat(5)]) {
      const post = postSchema.parse({
        publicId: id,
        author: {
          userId: id,
          username: 'preview',
          displayName: 'Örnek Kullanıcı',
          avatarKey: null,
          avatarUrl: null,
        },
        organization: null,
        scope: 'district',
        visibility: 'same_city',
        status: 'published',
        kind: 'standard',
        provinceId: id,
        districtId: null,
        provinceSlug: 'antalya',
        districtSlug: null,
        body: 'Bugün yürüyüş rotamdan paylaşmak istedim.',
        publishedAt: '2026-10-16T12:00:00.000Z',
        editedAt: null,
        media: [],
        likeCount: 0,
        commentCount: 0,
        likedByViewer: false,
        viewerCanDelete: false,
        originalPost: null,
        poll: null,
        mentions: [],
        friendTags: [],
        businessTags: [],
        event: null,
        interest: { publicId: id, slug: 'hiking', name },
        showInFeed: true,
        boosted: false,
      });
      const markup = renderToStaticMarkup(
        <PostCard post={post} messages={getMessages(locale)} locale={locale} interactive={false} />,
      );
      for (const width of [320, 390, 768, 1280]) {
        const page = await browser.newPage({ viewport: { width, height: 844 } });
        await page.route('**/*', (route) => route.abort());
        await page.setContent(
          `<meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style><main style="max-width:640px;margin:16px auto">${markup}</main>`,
        );
        assert.equal(await page.locator('.post__interest-tag').textContent(), name);
        const metrics = await page.evaluate(() => {
          const tag = document.querySelector<HTMLElement>('.post__interest-tag')!;
          return {
            page: document.documentElement.scrollWidth,
            tag: tag.scrollWidth,
            visibleTag: tag.clientWidth,
          };
        });
        assert.ok(metrics.page <= width, `${locale}/${width}: page overflow`);
        assert.ok(metrics.tag <= metrics.visibleTag, `${locale}/${width}: interest clipped`);
        if (
          locale === 'tr' &&
          width === 390 &&
          name === 'Doğa yürüyüşü' &&
          process.env.POST_INTEREST_PREVIEW
        ) {
          await page.locator('.post').screenshot({ path: process.env.POST_INTEREST_PREVIEW });
        }
        await page.close();
      }
    }
  }
  console.log('POST_INTEREST_LAYOUT=PASS (24 cases; isolated component, not live E2E)');
} finally {
  await browser.close();
}
