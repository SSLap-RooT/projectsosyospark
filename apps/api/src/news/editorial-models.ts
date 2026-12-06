import { editorialModelOptionSchema, type EditorialModelCatalog } from '@sosyospark/contracts';
import { z } from 'zod';
import { editorialError, editorialProviderAuthCode } from './editorial-error.js';
import { requestEditorialProvider, type EditorialProvider } from './editorial-provider.js';

const modalities = z.array(z.string()).nullish();
const wireModel = z.object({
  id: editorialModelOptionSchema.shape.id,
  name: z.string().nullish(),
  type: z.string().nullish(),
  inputModalities: modalities,
  outputModalities: modalities,
  input_modalities: modalities,
  output_modalities: modalities,
  supported_parameters: modalities,
  architecture: z.object({ input_modalities: modalities, output_modalities: modalities }).nullish(),
});
const wireCatalog = z.object({ data: z.array(z.unknown()) });

type ModelRole = 'text' | 'image';
type ProviderModel = {
  id: string;
  name: string;
  text: boolean;
  image: boolean;
  imageKnown: boolean;
  visionKnown: boolean;
};

function parseModel(value: unknown): ProviderModel | undefined {
  const result = wireModel.safeParse(value);
  if (!result.success) return undefined;
  const model = result.data;
  const input =
    model.inputModalities ?? model.input_modalities ?? model.architecture?.input_modalities;
  const output =
    model.outputModalities ?? model.output_modalities ?? model.architecture?.output_modalities;
  const type = model.type?.toLowerCase();
  const visionKnown = input?.includes('image') === true;
  const structured =
    !model.supported_parameters ||
    model.supported_parameters.includes('response_format') ||
    model.supported_parameters.includes('structured_outputs');
  const textEndpoint = !type || type === 'chat' || type === 'text' || type === 'llm';
  return {
    id: model.id,
    name: model.name?.trim().slice(0, 160) || model.id,
    text:
      textEndpoint &&
      (!output?.length || output.includes('text')) &&
      (!input?.length || visionKnown) &&
      structured,
    image:
      (output?.length ? output.includes('image') : type === 'image') &&
      (!input?.length || input.includes('text')),
    imageKnown: Boolean(type || output?.length),
    visionKnown,
  };
}

export async function readEditorialModels(provider: EditorialProvider): Promise<ProviderModel[]> {
  let response: Awaited<ReturnType<typeof requestEditorialProvider>>;
  try {
    response = await requestEditorialProvider(new URL(`${provider.apiBaseUrl}/models`), {
      timeout: 5000,
      limit: 3_000_000,
      trustedPrivate: provider.trustedPrivate,
      apiKey: provider.apiKey,
    });
  } catch {
    throw editorialError('EDITORIAL_MODEL_CATALOG_UNAVAILABLE', 424);
  }
  if (response.status === 401 || response.status === 403) {
    throw editorialError(editorialProviderAuthCode(response.body, 'EDITORIAL_PROVIDER_KEY'), 424);
  }
  if (response.status === 429) throw editorialError('EDITORIAL_PROVIDER_BUSY', 424);
  if (response.status >= 300 && response.status < 400)
    throw editorialError('EDITORIAL_ENDPOINT_REDIRECT', 424);
  if (response.status !== 200) throw editorialError('EDITORIAL_MODEL_CATALOG_UNAVAILABLE', 424);

  let value: unknown;
  try {
    value = JSON.parse(response.body.toString('utf8'));
  } catch {
    throw editorialError('EDITORIAL_MODEL_CATALOG_UNAVAILABLE', 424);
  }
  const parsed = wireCatalog.safeParse(value);
  if (!parsed.success) throw editorialError('EDITORIAL_MODEL_CATALOG_UNAVAILABLE', 424);
  const byId = new Map<string, ProviderModel>();
  for (const entry of parsed.data.data) {
    const model = parseModel(entry);
    if (!model) continue;
    const previous = byId.get(model.id);
    if (!previous || (!previous.imageKnown && model.imageKnown)) byId.set(model.id, model);
  }
  return [...byId.values()];
}

function candidates(models: ProviderModel[], role: ModelRole) {
  return models.filter((model) => model[role]);
}

function equivalentCodexId(id: string) {
  if (id.startsWith('cx/')) return `codex/${id.slice(3)}`;
  if (id.startsWith('codex/')) return `cx/${id.slice(6)}`;
  return id;
}

function matchingOption(models: ProviderModel[], id: string, role: ModelRole) {
  const eligible = candidates(models, role);
  const exact = eligible.find((item) => item.id === id);
  if (exact) return exact.id;
  const alias = eligible.find((item) => item.id === equivalentCodexId(id));
  if (alias) return alias.id;
  if (!id.includes('/')) {
    const named = eligible.filter((item) => item.id.endsWith(`/${id}`));
    if (named.length === 1) return named[0]!.id;
  }
  return null;
}

export function modelCatalogOptions(
  models: ProviderModel[],
  preferred: { textModel: string; imageModel: string },
): EditorialModelCatalog {
  const options = (role: ModelRole) =>
    candidates(models, role)
      .sort(
        (a, b) =>
          (role === 'text' ? Number(b.visionKnown) - Number(a.visionKnown) : 0) ||
          a.id.localeCompare(b.id),
      )
      .slice(0, 3000)
      .map(({ id, name }) => ({ id, name }));
  return {
    textModels: options('text'),
    imageModels: options('image'),
    selectedTextModel: matchingOption(models, preferred.textModel, 'text'),
    selectedImageModel: matchingOption(models, preferred.imageModel, 'image'),
  };
}

export function resolveEditorialModel(models: ProviderModel[], id: string, role: ModelRole) {
  const match = matchingOption(models, id, role);
  if (match) return match;
  const existing = models.find((item) => item.id === id || item.id === equivalentCodexId(id));
  if (role === 'image' && existing && !existing.imageKnown) return existing.id;
  throw editorialError(
    existing ? 'EDITORIAL_PROVIDER_MODEL_INCOMPATIBLE' : 'EDITORIAL_PROVIDER_MODEL_UNLISTED',
    422,
    { stage: role },
  );
}
