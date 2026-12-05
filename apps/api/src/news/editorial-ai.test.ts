import { afterEach, describe, expect, it, vi } from 'vitest';
import sharp from 'sharp';
import { checkEditorialRules, prepareEditorialArticle } from './editorial-ai.js';

const settings = {
  apiKey: 'sk-or-v1-fixture-key-do-not-use',
  textModel: 'openai/gpt-4.1-mini',
  imageModel: 'black-forest-labs/flux.2-pro',
  rules: ['Tarihleri koru.', 'Görselde yazı olmasın.'],
  sourceHosts: new Set(['example.org']),
  publisherUserId: 'fixture',
  version: 2,
};
const source = {
  title: 'Haber',
  content: '7 Aralık’ta bir etkinlik duyuruldu.',
  name: 'Kaynak',
  url: 'https://example.org/haber',
};
const article = {
  title: 'Etkinlik tarihi duyuruldu',
  summary: 'Duyuruya göre etkinlik 7 Aralık’ta yapılacak.',
  body: 'Yerel kaynağın açıklamasına göre etkinlik 7 Aralık’ta kent merkezinde yapılacak.',
};

const completion = (value: unknown) =>
  Response.json({
    choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(value) } }],
  });

describe('OpenRouter editorial pipeline', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('uses the configured models, inputs, and rules, then verifies the rendered illustration', async () => {
    const png = await sharp({
      create: { width: 64, height: 36, channels: 3, background: '#50b5ff' },
    })
      .png()
      .toBuffer();
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(
        completion({ ...article, imageBrief: 'A clearly stylized drawing of a town square.' }),
      )
      .mockResolvedValueOnce(Response.json({ data: [{ b64_json: png.toString('base64') }] }))
      .mockResolvedValueOnce(
        completion({
          factual: true,
          imageAppropriate: true,
          rules: [
            { number: 1, satisfied: true },
            { number: 2, satisfied: true },
          ],
        }),
      );
    vi.stubGlobal('fetch', fetch);

    const result = await prepareEditorialArticle(settings, source);
    expect(result.article).toEqual(article);
    expect(result.image.webp.subarray(8, 12).toString()).toBe('WEBP');
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      'https://openrouter.ai/api/v1/chat/completions',
      'https://openrouter.ai/api/v1/images',
      'https://openrouter.ai/api/v1/chat/completions',
    ]);
    const [draft, image, review] = fetch.mock.calls.map(([, init]) =>
      JSON.parse(String(init?.body)),
    );
    expect(draft.model).toBe(settings.textModel);
    expect(draft.messages[1].content).toContain(settings.rules[0]);
    expect(image).toMatchObject({ model: settings.imageModel, response_format: 'b64_json' });
    expect(image.prompt).toContain(settings.rules[1]);
    expect(review.messages[1].content[1].image_url.url).toMatch(/^data:image\/webp;base64,/);
  });

  it('rejects a rule review that omits a rule or reports a violation', async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(
        completion({
          factual: true,
          imageAppropriate: true,
          rules: [
            { number: 1, satisfied: true },
            { number: 1, satisfied: true },
          ],
        }),
      )
      .mockResolvedValueOnce(
        completion({
          factual: true,
          imageAppropriate: true,
          rules: [
            { number: 1, satisfied: true },
            { number: 2, satisfied: false },
          ],
        }),
      );
    vi.stubGlobal('fetch', fetch);
    for (let attempt = 0; attempt < 2; attempt += 1) {
      await expect(
        checkEditorialRules(settings, source, article, Buffer.from('fixture')),
      ).rejects.toMatchObject({ response: { code: 'EDITORIAL_RULES_REJECTED' } });
    }
  });
});
