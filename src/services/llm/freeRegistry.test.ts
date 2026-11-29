import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeModelId } from '../../config/models';
import { catalogRoute, readProviderCatalog } from './freeRegistry';
import { dispatchStreamCompletion, getAvailableModels, getUnavailableCatalogModels, preserveCatalogForSameCredentials, retainTransientCatalogRoutes, streamWithRateLimitFallback, syncLiveProviderModels } from './provider';
import type { ModelConfig } from '../../types';

const beam = {
  id: 'reflection/beam-free',
  isFree: true,
  pricing: { prompt: '0', completion: '0' },
  supported_parameters: ['tools', 'reasoning'],
};
const stream = 'data: {"choices":[{"delta":{"content":"ok"}}]}\n\ndata: [DONE]\n\n';

test('free policy fails closed for unknown prices, paid add-ons, expired routes and dynamic aliases', () => {
  const free = { id: 'vendor/model:free', pricing: { prompt: '0', completion: '0' } };
  assert.ok(catalogRoute('openrouter', free));
  assert.equal(catalogRoute('openrouter', { ...free, pricing: { prompt: '0' } }), undefined);
  assert.equal(catalogRoute('openrouter', { ...free, pricing: { ...free.pricing, image: '0.01' } }), undefined);
  assert.equal(catalogRoute('openrouter', { ...free, id: 'vendor/model' }), undefined);
  assert.equal(catalogRoute('openrouter', { ...free, id: 'openrouter/free' }), undefined);
  assert.equal(catalogRoute('kilo', { ...beam, expiration_date: '2020-01-01T00:00:00Z' }), undefined);
  assert.equal(catalogRoute('kilo', { ...beam, isFree: false }), undefined);
  assert.equal(catalogRoute('nvidia', { id: 'z-ai/glm-5.3-flash', pricing: { prompt: '0.1', completion: '0' } }), undefined);
  for (const provider of ['cloudflare', 'gemini', 'groq'] as const) {
    assert.equal(catalogRoute(provider, free), undefined);
  }
});

test('the selector includes one canonical model and hides rediscovered unknown candidates', async () => {
  const mockFetch: typeof fetch = async () => Response.json({ data: [beam, { ...beam, id: 'unknown/free' }] });
  const discovered = await syncLiveProviderModels({}, mockFetch);
  assert.deepEqual(discovered.models.map((model) => model.id), ['reflection/beam']);
  assert.deepEqual(getAvailableModels({}, discovered.models).filter((model) => model.routes?.length).map((model) => model.id), ['reflection/beam']);
  assert.equal(normalizeModelId('openai/gpt-oss-120b:free'), normalizeModelId('@cf/openai/gpt-oss-120b'));
  assert.notEqual(normalizeModelId('llama-3.3-70b-versatile'), normalizeModelId('openai/gpt-oss-120b'));
});

test('a route that became paid makes no inference request even if saved discovery still shows it', async () => {
  const route = catalogRoute('kilo', beam);
  assert.ok(route);
  const methods: string[] = [];
  await assert.rejects(dispatchStreamCompletion({
    model: { id: 'reflection/beam', label: 'Beam', description: '', provider: 'kilo',
      contextWindow: 128_000, isFreeTier: true, routes: [route] },
    apiKey: '', systemPrompt: '', effort: 'low', messages: [], tools: [], onEvent: () => {},
    fetchFn: async (_url, init) => {
      methods.push(init?.method ?? 'GET');
      return Response.json({ data: [{ ...beam, pricing: { prompt: '0.1', completion: '0' } }] });
    },
  }), /no currently verified free route/);
  assert.deepEqual(methods, ['GET']);
});

const geminiId = 'gemini-4-hydrogen';
const geminiRow = {
  name: `models/${geminiId}`,
  supportedGenerationMethods: ['generateContent'],
  inputTokenLimit: 1_048_576,
};
const geminiKeys = { gemini: 'fixture', geminiFreeProjectConfirmed: true };

test('only Gemini and Kilo refresh and Gemini is preferred after explicit free project confirmation', async () => {
  const seen: string[] = [];
  const transitions: string[] = [];
  const fetchFn: typeof fetch = async (url, init) => {
    const host = new URL(String(url)).hostname;
    seen.push(host);
    const gemini = host.includes('googleapis.com');
    if (init?.method !== 'POST') return Response.json(gemini ? { models: [geminiRow] } : { data: [beam] });
    return gemini ? new Response('', { status: 429, headers: { 'Retry-After': '0' } }) : new Response(stream);
  };
  const unconfirmed = await syncLiveProviderModels({ gemini: 'fixture' }, fetchFn);
  assert.deepEqual(unconfirmed.models.map((model) => model.id), ['reflection/beam']);
  const keys = { ...geminiKeys, openrouter: 'saved', groq: 'saved', modelscope: 'saved' };
  const { models } = await syncLiveProviderModels(keys, fetchFn);
  assert.deepEqual(models.map((model) => model.id).sort(), [geminiId, 'reflection/beam']);
  assert.deepEqual([...new Set(seen)].sort(), ['ai-gateway.kilo.ai', 'generativelanguage.googleapis.com']);
  assert.ok(!getAvailableModels({ gemini: 'fixture' }, models).some((model) => model.id === geminiId));

  const result = await streamWithRateLimitFallback({
    primaryModelId: 'cloud-auto', keys, dynamicModels: models, systemPrompt: '', effort: 'low',
    messages: [], tools: [], fetchFn, onEvent: () => {},
    onModelFallback: (from, to) => transitions.push(`${from.provider} → ${to.provider}`),
  });
  assert.equal(result.usedModel.provider, 'kilo');
  assert.deepEqual(transitions, ['gemini → kilo']);
});

test('fallback preserves partial source after a cloud stream disconnects', async () => {
  const model: ModelConfig = { id: 'canonical/model', label: 'Canonical', description: '', provider: 'kilo',
    contextWindow: 128_000, isFreeTier: true };
  const requests: string[] = [];
  let text = '';
  await assert.rejects(streamWithRateLimitFallback({
    primaryModelId: model.id, keys: { openrouter: 'fixture' }, systemPrompt: '', effort: 'low', messages: [], tools: [],
    routeFixture: () => [model, { ...model, provider: 'openrouter' }],
    fetchFn: async (url) => {
      requests.push(String(url));
      return new Response(stream.replace('data: [DONE]', ''));
    },
    onEvent: (event) => { if (event.type === 'text_delta') text += event.delta; },
  }), /ended the response before completion/);
  assert.equal(text, 'ok');
  assert.equal(requests.length, 1);
});

test('ModelScope only accepts first-party catalog rows without a nonzero price', () => {
  const row = { id: 'MiniMax/MiniMax-M3', owned_by: 'system' };
  assert.ok(catalogRoute('modelscope', row));
  assert.equal(catalogRoute('modelscope', { ...row, owned_by: 'external' }), undefined);
  assert.equal(catalogRoute('modelscope', { ...row, pricing: { prompt: '0.2', completion: '0' } }), undefined);
  assert.equal(normalizeModelId('moonshotai/Kimi-K3.1-Pro'), normalizeModelId('moonshotai/kimi-k3.1-pro'));
});

test('AMD rejects a listed route when its model details conflict with a public free badge', async () => {
  const rows = await readProviderCatalog('amd', { amd: 'fixture' }, async (url, init) => {
    const target = new URL(String(url));
    if (target.pathname === '/radeon/api/v1/models') {
      assert.equal(new Headers(init?.headers).get('authorization'), 'Bearer fixture');
      return Response.json({ data: [{ id: 'GLM-5.3-Flash' }] });
    }
    assert.equal(target.searchParams.get('id'), 'model_gateway:GLM-5.3-Flash');
    assert.equal(new Headers(init?.headers).has('authorization'), false);
    return Response.json({ model: { model: 'GLM-5.3-Flash', enabled: true, status: 'online',
      free: false, pricing: { prompt: '1.4e-7', completion: '2.8e-7' }, display_status: 'free_endpoint' } });
  });
  assert.equal(rows.length, 1);
  assert.equal(catalogRoute('amd', rows[0]), undefined);
});

test('catalog refresh keeps previously checked routes only for temporary failures and unchanged keys', async () => {
  const keys = geminiKeys;
  const catalog: typeof fetch = async (url) => Response.json(String(url).includes('googleapis.com')
    ? { models: [geminiRow] } : { data: [beam] });
  const previous = await syncLiveProviderModels(keys, catalog);
  const refresh = await syncLiveProviderModels(keys, async (url, init) =>
    String(url).includes('googleapis.com') ? new Response('', { status: 429 }) : catalog(url, init));
  assert.deepEqual(refresh.transientProviders, ['gemini']);
  const merged = retainTransientCatalogRoutes(refresh.models, previous.models, refresh.transientProviders, keys);
  assert.deepEqual(merged.map((model) => model.id).sort(), [geminiId, 'reflection/beam']);
  assert.ok(!getAvailableModels({}, merged).some((model) => model.id === geminiId));

  const denied = await syncLiveProviderModels(keys, async () => new Response('', { status: 403 }));
  assert.deepEqual(retainTransientCatalogRoutes(denied.models, previous.models, denied.transientProviders, keys), []);
  const changed = preserveCatalogForSameCredentials(previous.models, keys, { ...keys, gemini: 'replacement' });
  assert.deepEqual(changed.map((model) => model.id), ['reflection/beam']);
});

test('unavailable list only includes shortlisted models', () => {
  const available = getAvailableModels({ gemini: 'saved', groq: 'saved' });
  const older = getUnavailableCatalogModels(available);
  assert.equal(older.length, 3);
  assert.ok(older.some((model) => model.id === geminiId));
  assert.ok(!older.some((model) => model.id === 'openrouter/free'));
});

test('automatic routing drops a failed reasoning-only attempt and delivers the replacement answer', async () => {
  const keys = geminiKeys;
  const requests: string[] = [];
  const output: string[] = [];
  const fetchFn: typeof fetch = async (url, init) => {
    const gemini = String(url).includes('googleapis.com');
    if (init?.method !== 'POST') return Response.json(gemini ? { models: [geminiRow] } : { data: [beam] });
    requests.push(gemini ? geminiId : beam.id);
    return new Response(gemini
      ? 'data: {"candidates":[{"content":{"parts":[{"text":"unfinished reasoning","thought":true}]},"finishReason":"STOP"}]}\n\n'
      : stream);
  };
  const { models } = await syncLiveProviderModels(keys, fetchFn);
  const result = await streamWithRateLimitFallback({
    primaryModelId: 'cloud-auto', keys, dynamicModels: models, systemPrompt: '',
    effort: 'low', messages: [], tools: [], fetchFn,
    onEvent: (event) => output.push('delta' in event ? event.delta : event.type),
  });
  assert.deepEqual(requests, [geminiId, beam.id]);
  assert.deepEqual(output, ['ok', 'done']);
  assert.equal(result.usedModel.id, 'reflection/beam');
});

test('a provider finish frame completes a stream even when the connection stays open', { timeout: 1_000 }, async () => {
  const { models } = await syncLiveProviderModels({}, async () => Response.json({ data: [beam] }));
  let closed = false;
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new TextEncoder().encode('data: {"choices":[{"delta":{"content":"finished"},"finish_reason":"stop"}]}\n\n'));
    },
    cancel() { closed = true; },
  });
  const events: string[] = [];
  await streamWithRateLimitFallback({
    primaryModelId: 'reflection/beam', keys: {}, dynamicModels: models, systemPrompt: '', effort: 'low', messages: [], tools: [],
    fetchFn: async (_url, init) => init?.method === 'POST' ? new Response(body) : Response.json({ data: [beam] }),
    onEvent: (event) => events.push('delta' in event ? event.delta : event.type),
  });
  assert.equal(closed, true);
  assert.deepEqual(events, ['finished', 'done']);
});
