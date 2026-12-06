import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, expect, it } from 'vitest';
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
import { modelCatalogOptions, readEditorialModels } from './editorial-models.js';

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

  it('selects canonical OmniRoute IDs and filters image models by output capability', async () => {
    await withGateway(
      () => ({
        output: {
          data: [
            { id: 'cx/gpt-6-astra-medium', owned_by: 'codex' },
            { id: 'codex/gpt-image-2', type: 'image' },
            { id: 'agy/gemini-3.1-flash-image', outputModalities: ['text'] },
            {
              id: 'agy/vision-chat',
              inputModalities: ['text', 'image'],
              outputModalities: ['text'],
            },
            { id: 'vendor/text-only', inputModalities: ['text'], outputModalities: ['text'] },
          ],
        },
      }),
      async (apiBaseUrl, requests) => {
        const config = {
          ...settings,
          apiBaseUrl,
          textModel: 'codex/gpt-6-astra-medium',
          imageModel: 'cx/gpt-image-2',
        };
        const catalog = modelCatalogOptions(await readEditorialModels(config), config);
        expect(catalog.imageModels.map(({ id }) => id)).toEqual(['codex/gpt-image-2']);
        expect(catalog.textModels.map(({ id }) => id)).toEqual([
          'agy/vision-chat',
          'agy/gemini-3.1-flash-image',
          'cx/gpt-6-astra-medium',
        ]);
        expect(catalog.selectedTextModel).toBe('cx/gpt-6-astra-medium');
        expect(catalog.selectedImageModel).toBe('codex/gpt-image-2');
        await expect(preflightEditorialModels(config)).resolves.toEqual({
          textModel: 'cx/gpt-6-astra-medium',
          imageModel: 'codex/gpt-image-2',
        });
        await expect(
          preflightEditorialModels({ ...config, imageModel: 'agy/gemini-3.1-flash-image' }),
        ).rejects.toMatchObject({
          response: { code: 'EDITORIAL_PROVIDER_MODEL_INCOMPATIBLE', stage: 'image' },
        });
        expect(requests.every(({ method }) => method === 'GET')).toBe(true);
      },
    );
  });

  it.each([
    ['upstream_auth_error', 'EDITORIAL_PROVIDER_ACCOUNT_AUTH'],
    ['invalid_api_key', 'EDITORIAL_PROVIDER_KEY'],
    ['unauthorized', 'EDITORIAL_PROVIDER_AUTH'],
  ])('reports the cause of a denied model call (%s)', async (code, diagnostic) => {
    await withGateway(
      () => ({ output: { error: { code } }, status: 401 }),
      async (apiBaseUrl) => {
        await expect(
          prepareEditorialArticle({ ...settings, apiBaseUrl }, source),
        ).rejects.toMatchObject({
          response: { code: diagnostic, stage: 'text', providerStatus: 401 },
        });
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
    ['a missing rule', { ...approved, rules: approved.rules.slice(0, 1) }],
    ['a duplicate rule', { ...approved, rules: [approved.rules[0], approved.rules[0]] }],
    [
      'a violated rule',
      { ...approved, rules: [approved.rules[0], { number: 2, satisfied: false }] },
    ],
    ['an unsuitable image', { ...approved, imageAppropriate: false }],
  ])('rejects editorial review with %s', async (_case, review) => {
    await withGateway(
      () => ({ output: completion(review) }),
      async (apiBaseUrl) => {
        await expect(
          checkEditorialRules({ ...settings, apiBaseUrl }, source, article, Buffer.from('fixture')),
        ).rejects.toMatchObject({ response: { code: 'EDITORIAL_RULES_REJECTED' } });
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
    expect(normalizeEditorialEndpoint('https://router.example.org/v1/models')).toBe(
      'https://router.example.org/v1',
    );
    expect(normalizeEditorialEndpoint('https://openrouter.ai')).toBe(
      'https://openrouter.ai/api/v1',
    );
    for (const url of ['http://router.example.org/v1', 'https://127.0.0.1/v1']) {
      expect(() => assertEditorialEndpointAllowed(url, false)).toThrow();
      expect(() => assertEditorialEndpointAllowed(url, true)).not.toThrow();
    }
  });
});
