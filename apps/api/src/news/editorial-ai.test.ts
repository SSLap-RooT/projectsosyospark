import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, expect, it, vi } from 'vitest';
import sharp from 'sharp';
import {
  checkEditorialRules,
  preflightEditorialModels,
  prepareEditorialArticle,
} from './editorial-ai.js';
import {
  assertEditorialEndpointAllowed,
  normalizeEditorialEndpoint,
} from './editorial-provider.js';
import * as provider from './editorial-provider.js';

const dateRule = 'Tarihleri koru.';
const illustrationRule = 'Görselde yazı olmasın.';
const settings = {
  apiKey: 'fixture-gateway-key-do-not-use',
  textModel: 'turkish-news',
  imageModel: 'vendor/images/editorial-v2',
  rules: [dateRule, illustrationRule],
  sourceHosts: new Set(['example.org']),
  trustedPrivate: true,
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
const approved = {
  factual: true,
  imageAppropriate: true,
  rules: [
    { number: 1, satisfied: true },
    { number: 2, satisfied: true },
  ],
};
const completion = (value: unknown) => ({
  choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(value) } }],
});

type GatewayRequest = {
  path: string;
  method: string | undefined;
  authorization: string | undefined;
  body: unknown;
};
type GatewayResponse = { output?: unknown; status?: number; location?: string };

async function withGateway(
  respond: (request: GatewayRequest, index: number) => GatewayResponse,
  run: (endpoint: string, requests: GatewayRequest[]) => Promise<void>,
) {
  const requests: GatewayRequest[] = [];
  const server = createServer(async (incoming, response) => {
    const chunks: Buffer[] = [];
    for await (const chunk of incoming) chunks.push(Buffer.from(chunk));
    const body = Buffer.concat(chunks).toString('utf8');
    const request = {
      path: incoming.url ?? '',
      method: incoming.method,
      authorization: incoming.headers.authorization,
      body: body ? (JSON.parse(body) as unknown) : undefined,
    };
    const { output, status = 200, location } = respond(request, requests.push(request) - 1);
    response.writeHead(status, location ? { Location: location } : {});
    response.end(Buffer.isBuffer(output) ? output : JSON.stringify(output));
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  try {
    const address = server.address() as AddressInfo;
    await run(`http://127.0.0.1:${address.port}/v1`, requests);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  }
}

describe('OmniRoute editorial pipeline', () => {
  const draft = completion({
    ...article,
    imageBrief: 'A clearly stylized drawing of a town square.',
  });

  it('reports a model absent from the authenticated catalog before generating anything', async () => {
    await withGateway(
      () => ({ output: { data: [{ id: settings.textModel }] } }),
      async (apiBaseUrl, requests) => {
        await expect(preflightEditorialModels({ ...settings, apiBaseUrl })).rejects.toMatchObject({
          response: { code: 'EDITORIAL_PROVIDER_MODEL_UNLISTED', stage: 'image' },
        });
        expect(requests).toEqual([
          {
            method: 'GET',
            path: '/v1/models',
            authorization: `Bearer ${settings.apiKey}`,
            body: undefined,
          },
        ]);
      },
    );
  });

  it('downloads and verifies the source photo without using an image model', async () => {
    const png = await sharp({
      create: { width: 64, height: 36, channels: 3, background: '#50b5ff' },
    })
      .png()
      .toBuffer();
    const download = vi
      .spyOn(provider, 'downloadEditorialSourceImage')
      .mockResolvedValueOnce(Buffer.from('unreadable photo'))
      .mockResolvedValueOnce(png);
    const imageUrls = ['https://example.org/cover.jpg', 'https://cdn.example.org/market.png'];
    try {
      await withGateway(
        (request, index) => ({
          output:
            request.method === 'GET'
              ? { data: [{ id: settings.textModel }] }
              : completion(index === 1 ? article : approved),
        }),
        async (apiBaseUrl, requests) => {
          const config = { ...settings, apiBaseUrl, imageModel: '' };
          await preflightEditorialModels(config);
          const result = await prepareEditorialArticle(config, { ...source, imageUrls });
          expect(result.article).toEqual(article);
          expect(result.image.webp.subarray(8, 12).toString()).toBe('WEBP');
          expect(download.mock.calls.map(([url]) => url)).toEqual(imageUrls);
          expect(requests.map(({ path }) => path)).toEqual([
            '/v1/models',
            '/v1/chat/completions',
            '/v1/chat/completions',
          ]);
          const draftRequest = JSON.stringify(requests[1]?.body);
          expect(draftRequest).not.toContain('imageBrief');
          expect(draftRequest).not.toContain('cover.jpg');
          expect(requests[2]?.body).toMatchObject({
            messages: [
              { content: expect.stringContaining('Görsel haber kaynağından alınmıştır.') },
              {
                content: [
                  expect.anything(),
                  { image_url: { url: expect.stringMatching(/^data:image\/webp;base64,/) } },
                ],
              },
            ],
          });
        },
      );
    } finally {
      download.mockRestore();
    }
  });

  it('reports a missing source image without asking the provider to create one', async () => {
    await withGateway(
      () => ({ output: draft }),
      async (apiBaseUrl, requests) => {
        await expect(
          prepareEditorialArticle({ ...settings, apiBaseUrl, imageModel: '' }, source),
        ).rejects.toMatchObject({
          response: { code: 'EDITORIAL_SOURCE_IMAGE_MISSING', stage: 'image' },
        });
        expect(requests).toHaveLength(0);
      },
    );
  });

  it.each(['b64_json', 'url'] as const)(
    'routes each selected model and checks the actual %s image and saved rules',
    async (format) => {
      const png = await sharp({
        create: { width: 64, height: 36, channels: 3, background: '#50b5ff' },
      })
        .png()
        .toBuffer();
      await withGateway(
        (request, index) => {
          if (index === 0) return { output: draft };
          if (index === 1) {
            const image =
              format === 'url'
                ? { url: '/generated.png?signature=fixture' }
                : { b64_json: png.toString('base64') };
            return { output: { data: [image] } };
          }
          return { output: request.method === 'GET' ? png : completion(approved) };
        },
        async (apiBaseUrl, requests) => {
          const result = await prepareEditorialArticle({ ...settings, apiBaseUrl }, source);
          expect(result.article).toEqual(article);
          expect(result.image.webp.subarray(8, 12).toString()).toBe('WEBP');
          const posts = requests.filter(({ method }) => method === 'POST');
          expect(posts.map(({ path }) => path)).toEqual([
            '/v1/chat/completions',
            '/v1/images/generations',
            '/v1/chat/completions',
          ]);
          expect(
            posts.every(({ authorization }) => authorization === `Bearer ${settings.apiKey}`),
          ).toBe(true);
          expect(posts[0]?.body).toMatchObject({
            model: settings.textModel,
            messages: [
              { role: 'system', content: expect.stringContaining(dateRule) },
              { role: 'user', content: expect.stringContaining(source.content) },
            ],
            response_format: { type: 'json_schema' },
          });
          expect(posts[1]?.body).toMatchObject({
            model: settings.imageModel,
            response_format: 'b64_json',
            prompt: expect.stringContaining(illustrationRule),
          });
          expect(posts[2]?.body).toMatchObject({
            model: settings.textModel,
            messages: [
              { role: 'system', content: expect.stringContaining(illustrationRule) },
              {
                role: 'user',
                content: [
                  { type: 'text', text: expect.stringContaining(article.title) },
                  {
                    type: 'image_url',
                    image_url: { url: expect.stringMatching(/^data:image\/webp;base64,/) },
                  },
                ],
              },
            ],
          });
          if (format === 'url')
            expect(requests[2]).toMatchObject({
              path: '/generated.png?signature=fixture',
              method: 'GET',
              authorization: undefined,
            });
        },
      );
    },
  );

  it.each([
    [
      'a missing rule',
      { ...approved, rules: approved.rules.slice(0, 1) },
      'EDITORIAL_REVIEW_INVALID',
    ],
    [
      'a duplicate rule',
      { ...approved, rules: [approved.rules[0], approved.rules[0]] },
      'EDITORIAL_REVIEW_INVALID',
    ],
    [
      'a violated rule',
      { ...approved, rules: [approved.rules[0], { number: 2, satisfied: false }] },
      'EDITORIAL_RULES_REJECTED',
    ],
    ['an unsuitable image', { ...approved, imageAppropriate: false }, 'EDITORIAL_RULES_REJECTED'],
  ])('rejects editorial review with %s', async (_case, review, code) => {
    await withGateway(
      () => ({ output: completion(review) }),
      async (apiBaseUrl) => {
        await expect(
          checkEditorialRules(
            { ...settings, apiBaseUrl },
            source,
            article,
            Buffer.from('fixture'),
            true,
          ),
        ).rejects.toMatchObject({ response: { code } });
      },
    );
  });

  it.each([true, false])(
    'revises a source-attribution violation once and rechecks every rule, approved=%s',
    async (finalApproval) => {
      const png = await sharp({
        create: { width: 64, height: 36, channels: 3, background: '#50b5ff' },
      })
        .png()
        .toBuffer();
      const download = vi.spyOn(provider, 'downloadEditorialSourceImage').mockResolvedValue(png);
      const rule = 'Herhangi bir kaynak belirtme';
      const rejected = {
        factual: true,
        imageAppropriate: true,
        rules: [{ number: 1, satisfied: false }],
      };
      const pass = { ...rejected, rules: [{ number: 1, satisfied: true }] };
      const first = {
        ...article,
        body: 'Belediyenin açıklamasına göre Yeni Mahalle’de doğal gaz altyapı çalışmaları başlatıldı.',
      };
      const revised = {
        ...article,
        body: 'Amasya’nın Yeni Mahalle bölgesinde doğal gaz hattı döşenmesine başlandı. Hat Yeşilırmak’ın altından geçecek.',
      };
      try {
        await withGateway(
          (_request, index) => ({
            output: completion([first, rejected, revised, finalApproval ? pass : rejected][index]),
          }),
          async (apiBaseUrl, requests) => {
            const operation = prepareEditorialArticle(
              { ...settings, apiBaseUrl, imageModel: '', rules: [rule] },
              {
                ...source,
                title: 'Yeni Mahalle’de doğal gaz çalışmaları başladı',
                imageUrls: ['https://example.org/gas.jpg'],
              },
            );
            if (finalApproval) expect((await operation).article).toEqual(revised);
            else
              await expect(operation).rejects.toMatchObject({
                response: {
                  code: 'EDITORIAL_RULES_REJECTED',
                  stage: 'review',
                  reviewIssues: ['rules'],
                  rejectedRules: [rule],
                },
              });
            expect(requests).toHaveLength(4);
            expect(download).toHaveBeenCalledTimes(1);
            expect(requests[2]?.body).toMatchObject({
              messages: [
                { content: expect.stringContaining(rule) },
                { content: expect.stringContaining('corrections') },
              ],
            });
            for (const index of [1, 3])
              expect(requests[index]?.body).toMatchObject({
                messages: [
                  { content: expect.stringContaining('yalnızca yayımlanacak article') },
                  expect.anything(),
                ],
              });
          },
        );
      } finally {
        download.mockRestore();
      }
    },
  );

  it('reports a malformed reviewer response as a provider failure', async () => {
    await withGateway(
      () => ({ output: completion({ approved: true }) }),
      async (apiBaseUrl) => {
        await expect(
          checkEditorialRules(
            { ...settings, apiBaseUrl },
            source,
            article,
            Buffer.from('fixture'),
            false,
          ),
        ).rejects.toMatchObject({
          response: { code: 'EDITORIAL_REVIEW_INVALID', stage: 'review' },
          status: 502,
        });
      },
    );
  });

  it('uses only the configured endpoint and rejects redirects for authenticated requests', async () => {
    await withGateway(
      () => ({ status: 302, location: '/different-gateway' }),
      async (apiBaseUrl, requests) => {
        await expect(
          prepareEditorialArticle({ ...settings, apiBaseUrl }, source),
        ).rejects.toMatchObject({ response: { code: 'EDITORIAL_ENDPOINT_REDIRECT' } });
        expect(requests).toHaveLength(1);
      },
    );
  });

  it('normalizes full endpoints and requires explicit trust for private or cleartext providers', () => {
    expect(
      normalizeEditorialEndpoint('https://router.example.org/service/v1/images/generations/'),
    ).toBe('https://router.example.org/service/v1');
    expect(normalizeEditorialEndpoint('https://openrouter.ai')).toBe(
      'https://openrouter.ai/api/v1',
    );
    for (const url of ['http://router.example.org/v1', 'https://127.0.0.1/v1']) {
      expect(() => assertEditorialEndpointAllowed(url, false)).toThrow();
      expect(() => assertEditorialEndpointAllowed(url, true)).not.toThrow();
    }
  });
});
