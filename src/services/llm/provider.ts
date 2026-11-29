import { ACTIVE_MODEL_PROVIDERS, CURATED_CLOUD_MODELS, FREE_ROUTE_EVIDENCE } from '../../config/freeRouteEvidence';
import { FREE_MODELS, getModelById, PROVIDER_INFO, normalizeModelId } from '../../config/models';
import type {
  CloudProvider,
  EffortLevel,
  ModelConfig,
  ProviderId,
  ProviderKeys,
  ProviderKeyStatus,
  ProviderValidationResult,
} from '../../types';
import { streamDemoCompletion } from './demoProvider';
import { streamGeminiCompletion } from './gemini';
import { streamOpenAiCompatibleCompletion } from './openaiCompatible';
import {
  type LlmStreamEvent,
  ModelUnavailableError,
  ProviderAuthError,
  RateLimitError,
  type StreamCompletionRequest,
} from './types';
import {
  catalogRoute,
  classifyProviderFailure,
  cloudCredential,
  currentVerifiedRoute,
  eligibleRoutes,
  evidenceFor,
  isCuratedRoute,
  ProviderCatalogError,
  validateProviderKey,
} from './freeRegistry';
import { recordProvider429, recordProviderRequest } from '../../utils/quotaTracker';

export function buildEffortAugmentedPrompt(basePrompt: string, effort: EffortLevel, model: ModelConfig): string {
  if (model.supportsThinkingLevel || model.supportsReasoningEffort) {
    if (effort === 'high') {
      return `${basePrompt}\n\n[Reasoning Mode: High] Formulate a clear plan, verify facts using available MCP tools, and double-check outputs before finalizing.`;
    }
    return basePrompt;
  }

  switch (effort) {
    case 'low':
      return `${basePrompt}\n\n[Effort: Low] Give a direct, concise answer immediately without extended planning.`;
    case 'medium':
      return `${basePrompt}\n\n[Effort: Medium] Briefly outline your approach in 1-2 sentences, then act using tools if needed.`;
    case 'high':
      return `${basePrompt}\n\n[Effort: High] Work methodically: 1) Write an explicit short plan, 2) Execute and verify via MCP tools, 3) Perform a brief self-check of tool outputs before answering.`;
  }
}

export function getApiKeyForProvider(provider: ProviderId, keys: ProviderKeys): string {
  if (provider === 'local') return 'local-model-no-api-key';
  if (provider === 'demo') return 'demo';
  if (provider === 'kilo') return 'anonymous';
  return cloudCredential(provider, keys);
}

export function isCloudProvider(provider: ProviderId): provider is CloudProvider {
  return provider !== 'local' && provider !== 'demo';
}

export function hasConfiguredCloudKey(provider: ProviderId, keys: ProviderKeys): boolean {
  if (provider === 'local' || provider === 'demo' || provider === 'kilo') return true;
  if (provider === 'cloudflare') {
    return Boolean(cloudCredential('cloudflare', keys) && keys.cloudflareAccountId && /^[0-9a-f]{32}$/i.test(keys.cloudflareAccountId));
  }
  return Boolean(cloudCredential(provider, keys));
}

const NON_CHAT_MODEL_RE =
  /(?:^|[-_/:])(embedding|text-embedding|embed|imagen|veo|tts|whisper|moderation|aqa|rerank|bge-|e5-|transcribe|speech|lyria|music|guard|shield)(?:[-_/:]|$)/i;

export function isChatCapableModelId(
  provider: ProviderId,
  modelId: string,
  supportedGenerationMethods?: string[]
): boolean {
  const normalized = normalizeModelId(modelId);
  if (!normalized || normalized === 'cloud-auto' || normalized === 'openrouter/free' || normalized === 'kilo-auto/free') {
    return false;
  }
  if (NON_CHAT_MODEL_RE.test(modelId) || NON_CHAT_MODEL_RE.test(normalized)) {
    return false;
  }
  if (provider === 'gemini' && Array.isArray(supportedGenerationMethods) && supportedGenerationMethods.length > 0) {
    return supportedGenerationMethods.includes('generateContent');
  }
  return true;
}

export function isChatCapableModel(model: ModelConfig): boolean {
  return isChatCapableModelId(model.provider, model.id);
}

export function mergeModelCatalog(dynamicModels: ModelConfig[] = []): ModelConfig[] {
  const models = new Map(FREE_MODELS.map((model) => [model.id, model]));
  for (const model of dynamicModels) {
    const id = normalizeModelId(model.id);
    const label = CURATED_CLOUD_MODELS.get(id);
    if (label) models.set(id, { ...model, id, label });
    else if (model.provider === 'local' && id.startsWith('local:')) models.set(id, model);
  }
  return [...models.values()];
}

export function getAvailableModels(
  keys: ProviderKeys,
  dynamicModels: ModelConfig[] = [],
  _manualModelOverrides: string[] = [],
  providerValidation: Partial<Record<CloudProvider, ProviderValidationResult>> = {},
): ModelConfig[] {
  return mergeModelCatalog(dynamicModels).flatMap((model) => {
    if (!isCloudProvider(model.provider)) return [model];
    const routes = eligibleRoutes(model, keys)
      .filter((route) => providerValidation[route.provider]?.status !== 'invalid_key');
    const primary = routes.find((route) => route.provider === model.provider) ?? routes[0];
    return primary ? [{
      ...model,
      provider: primary.provider,
      upstreamModelId: primary.modelId,
      contextWindow: primary.contextWindow,
      routes,
    }] : [];
  });
}

export function getOrchestratorModels(params: {
  keys: ProviderKeys;
  dynamicModels?: ModelConfig[];
  manualModelOverrides?: string[];
  providerValidation?: Partial<Record<CloudProvider, ProviderValidationResult>>;
}): ModelConfig[] {
  return getAvailableModels(params.keys, params.dynamicModels, params.manualModelOverrides, params.providerValidation);
}

export function isAutomaticCodingModel(model: ModelConfig): boolean {
  return !isCloudProvider(model.provider) || Boolean(model.routes?.some((route) =>
    evidenceFor(route)?.canonicalId === normalizeModelId(model.id)));
}

export function getUnavailableCatalogModels(available: ModelConfig[], dynamicModels: ModelConfig[] = []): ModelConfig[] {
  const availableIds = new Set(available.map((model) => normalizeModelId(model.id)));
  return [...CURATED_CLOUD_MODELS].flatMap(([id, label]) => {
    if (availableIds.has(id)) return [];
    const evidence = FREE_ROUTE_EVIDENCE.find((entry) => entry.canonicalId === id);
    if (!evidence) return [];
    const model = getModelById(id, dynamicModels);
    return [{ ...model, label, provider: evidence.provider }];
  });
}

export interface UnavailableCatalogEntry {
  model: ModelConfig;
  status: ProviderKeyStatus | 'unverified_route';
  badge: string;
  detail: string;
}

export function getUnavailableCatalogModelsWithDetails(
  available: ModelConfig[],
  keys: ProviderKeys,
  dynamicModels: ModelConfig[] = [],
  providerValidation: Partial<Record<CloudProvider, ProviderValidationResult>> = {},
  modelFailures: Record<string, { status: ProviderKeyStatus; badge: string; detail: string }> = {}
): UnavailableCatalogEntry[] {
  const models = getUnavailableCatalogModels(available, dynamicModels);
  return models.map((model) => {
    const modelErr = modelFailures[model.id] ?? modelFailures[normalizeModelId(model.id)];
    if (modelErr) {
      return {
        model,
        status: modelErr.status,
        badge: modelErr.badge,
        detail: modelErr.detail,

      };
    }
    if (model.provider === 'local' || model.provider === 'demo') {
      return {
        model,
        status: 'unverified_route',
        badge: 'Local',
        detail: 'Local endpoint model.',

      };
    }
    if (model.provider === 'gemini' && keys.gemini && !keys.geminiFreeProjectConfirmed) {
      return {
        model, status: 'unverified_route', badge: 'Confirm free project',
        detail: 'Confirm that this Gemini API key belongs to an AI Studio project with billing disabled.',
      };
    }
    const configured = hasConfiguredCloudKey(model.provider, keys);
    const val = providerValidation[model.provider];
    if (!configured) {
      return {
        model,
        status: 'unconfigured',
        badge: 'No Key',
        detail: `Add your ${PROVIDER_INFO[model.provider].name} API key in Settings.`,

      };
    }
    if (val && val.status !== 'valid' && val.status !== 'unconfigured') {
      return {
        model,
        status: val.status,
        badge: val.badge,
        detail: val.detail,

      };
    }
    return {
      model,
      status: 'unverified_route',
      badge: 'Route unavailable',
      detail: 'No eligible free route is currently available. Refresh the model list to check again.',

    };
  });
}

export function preserveCatalogForSameCredentials(
  models: ModelConfig[], previous: ProviderKeys, current: ProviderKeys,
): ModelConfig[] {
  return models.flatMap((model) => {
    if (!model.routes?.length) {
      return model.description === 'Custom user model' || (model.provider !== 'local' && model.provider !== 'demo' && hasConfiguredCloudKey(model.provider, current))
        ? [model]
        : [];
    }
    const routes = model.routes.filter((route) =>
      cloudCredential(route.provider, previous) === cloudCredential(route.provider, current)
      && (route.provider !== 'cloudflare' || previous.cloudflareAccountId === current.cloudflareAccountId));
    return routes.length ? [{ ...model, routes }] : [];
  });
}

export function retainTransientCatalogRoutes(
  fresh: ModelConfig[], previous: ModelConfig[], transientProviders: CloudProvider[], keys: ProviderKeys,
): ModelConfig[] {
  if (!transientProviders.length) return fresh;
  const models = new Map(fresh.map((model) => [model.id, model]));
  for (const old of previous) {
    const routes = eligibleRoutes(old, keys).filter((route) => transientProviders.includes(route.provider));
    if (!routes.length) continue;
    const current = models.get(old.id);
    models.set(old.id, { ...(current ?? old), routes: [...(current?.routes ?? []), ...routes] });
  }
  return [...models.values()];
}

const routeHealth = new Map<string, { latency?: number; cooldown?: number; remaining?: number }>();
let kiloCooldownUntil = 0;
const routeKey = (provider: string, modelId: string) => `${provider}/${modelId}`;

export function getFallbackModelCandidates(
  primaryModelId: string,
  keys: ProviderKeys,
  dynamicModels: ModelConfig[] = [],
  needs: {
    tools?: boolean;
    images?: boolean;
    autoFallback?: boolean;
    manualModelOverrides?: string[];
    fallbackModelIds?: string[];
  } = {},
): ModelConfig[] {
  const normalized = normalizeModelId(primaryModelId);
  const catalog = mergeModelCatalog(dynamicModels);
  const findModelInCatalog = (targetId: string): ModelConfig => {
    const norm = normalizeModelId(targetId);
    const fromCatalog = catalog.find((item) => normalizeModelId(item.id) === norm);
    if (fromCatalog) return fromCatalog;
    return getModelById(norm);
  };

  const picked = findModelInCatalog(normalized);
  if (picked.provider === 'local' || picked.provider === 'demo') return [picked];

  const preference = [...CURATED_CLOUD_MODELS.keys()];
  const resolveForModel = (model: ModelConfig, allowCooldownSkip = true): ModelConfig[] => {
    if (!CURATED_CLOUD_MODELS.has(model.id)) return [];
    const routes = eligibleRoutes(model, keys);
    if (routes.length > 0) {
      return routes
        .filter((route) => (!needs.tools || route.tools) && (!needs.images || route.images)
          && (!allowCooldownSkip || (routeHealth.get(routeKey(route.provider, route.modelId))?.cooldown ?? 0) <= Date.now())
          && (!allowCooldownSkip || route.provider !== 'kilo' || kiloCooldownUntil <= Date.now()))
        .sort((a, b) => {
          const first = routeHealth.get(routeKey(a.provider, a.modelId));
          const second = routeHealth.get(routeKey(b.provider, b.modelId));
          const quotaOrder = Number(first?.remaining === 0) - Number(second?.remaining === 0);
          return quotaOrder || (first?.latency ?? Infinity) - (second?.latency ?? Infinity) || a.provider.localeCompare(b.provider);
        })
        .map((route) => ({
          ...model,
          routes: [route],
          upstreamModelId: route.modelId,
          provider: route.provider,
          contextWindow: route.contextWindow,
          supportsThinkingLevel: route.provider === 'gemini' && route.reasoning,
          supportsReasoningEffort:
            (route.provider === 'openrouter' || route.provider === 'nvidia' || route.provider === 'groq' || route.provider === 'modelscope') &&
            route.reasoning,
        }));
    }
    return [];
  };

  const models = normalized === 'cloud-auto'
    ? preference.flatMap((id) => catalog.filter((model) => model.id === id && model.routes?.length))
    : [picked];
  const candidates = models.flatMap((model) => resolveForModel(model, normalized === 'cloud-auto' || Boolean(needs.fallbackModelIds?.length)));

  if (normalized === 'cloud-auto' && !needs.autoFallback) {
    return candidates.filter((model) => model.id === candidates[0]?.id);
  }

  if (needs.fallbackModelIds && needs.fallbackModelIds.length > 0) {
    const seen = new Set(candidates.map((c) => `${c.provider}:${normalizeModelId(c.id)}`));
    for (const fbId of needs.fallbackModelIds) {
      const normFb = normalizeModelId(fbId);
      if (!normFb || normFb === 'cloud-auto' || normFb === 'demo-sandbox') continue;
      const fbModel = findModelInCatalog(normFb);
      for (const resolved of resolveForModel(fbModel, true)) {
        const key = `${resolved.provider}:${normalizeModelId(resolved.id)}`;
        if (!seen.has(key)) {
          seen.add(key);
          candidates.push(resolved);
        }
      }
    }
  }

  return candidates;
}

export async function dispatchStreamCompletion(req: StreamCompletionRequest): Promise<void> {
  if (req.model.provider === 'local' || req.model.provider === 'demo') return runTransport(req);
  const route = req.model.routes?.find((item) => item.provider === req.model.provider);
  const keys = req.credentials ?? { [req.model.provider]: req.apiKey };
  let current: Awaited<ReturnType<typeof currentVerifiedRoute>>;
  if (route && isCuratedRoute(route, keys) && evidenceFor(route)?.canonicalId === req.model.id) {
    try {
      current = await currentVerifiedRoute(route, keys, req.fetchFn ?? fetch, req.signal);
    } catch (err) {
      if (req.signal?.aborted) throw err;
      if (err instanceof ProviderCatalogError) {
        if (err.status === 401 || err.status === 403) {
          throw new ProviderAuthError(err.message, err.status);
        }
        if (err.status === 429) {
          throw new RateLimitError(err.message);
        }
        throw new ModelUnavailableError(err.message, err.status, { cause: err });
      }
      if (err instanceof TypeError) {
        throw new ModelUnavailableError(`${PROVIDER_INFO[req.model.provider].name} could not be reached.`, 503, { cause: err });
      }
      current = undefined;
    }
  }
  if (!current) throw new ModelUnavailableError('This model has no currently verified free route.', 503);
  const images = req.messages.some((message) => message.role === 'user'
    ? message.attachments?.some((attachment) => attachment.kind === 'image' && attachment.dataBase64)
    : message.role === 'tool' && message.mediaBlocks?.some((block) => block.type === 'image'));
  if (req.tools.length > 0 && !req.toolsOptional && !current.tools) {
    throw new ModelUnavailableError('This free route does not support tool calls required for this task.', 503);
  }
  if (images && !current.images) throw new ModelUnavailableError('This free route does not support image input.', 503);
  await runTransport({
    ...req,
    manualOverride: false,
    knowledgeSource: current.provider === 'gemini' && req.knowledgeSource === 'web' ? 'auto' : req.knowledgeSource,
    model: {
      ...req.model,
      routes: [current],
      supportsThinkingLevel: current.provider === 'gemini' && current.reasoning,
      supportsReasoningEffort:
        (current.provider === 'openrouter' || current.provider === 'nvidia' || current.provider === 'groq') &&
        current.reasoning,
    },
    tools: current.tools ? req.tools : [],
    onQuota: (headers) => {
      const value = headers.get('x-ratelimit-remaining-requests');
      if (value !== null && /^\d+$/.test(value)) {
        const key = routeKey(current.provider, current.modelId);
        routeHealth.set(key, { ...routeHealth.get(key), remaining: Number(value) });
      }
    },
  });
}

async function runTransport(req: StreamCompletionRequest): Promise<void> {
  const { model } = req;
  recordProviderRequest(model.provider);
  if (model.provider === 'demo') return streamDemoCompletion(req);

  const controller = new AbortController();
  const forwardAbort = () => controller.abort();
  req.signal?.addEventListener('abort', forwardAbort, { once: true });
  if (req.signal?.aborted) forwardAbort();
  let timedOut = false;
  let outputStarted = false;
  let idleTimer: ReturnType<typeof setTimeout> | undefined;
  const timeout = () => {
    timedOut = true;
    controller.abort();
  };
  const firstOutputTimer = setTimeout(timeout, 120_000);
  const resetIdleTimer = (delay: number) => {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(timeout, delay);
  };
  resetIdleTimer(45_000);
  const request = {
    ...req,
    signal: controller.signal,
    onActivity: () => resetIdleTimer(75_000),
    onEvent: (event: LlmStreamEvent) => {
      if (event.type === 'text_delta' || event.type === 'tool_calls') {
        outputStarted = true;
        clearTimeout(firstOutputTimer);
      }
      if (event.type !== 'done') resetIdleTimer(75_000);
      req.onEvent(event);
    },
  };
  try {
    if (model.provider === 'gemini') return await streamGeminiCompletion(request);
    return await streamOpenAiCompatibleCompletion(request);
  } catch (err) {
    if (req.signal?.aborted) throw err;
    if (timedOut && !outputStarted) throw new ModelUnavailableError('The provider stopped responding.', 503, { cause: err });
    if (timedOut) throw new Error(outputStarted && req.websiteBuild
      ? 'The model stopped sending website source. Any received files are kept. Try again or request a smaller first version.'
      : 'The model stopped responding. Try again or choose a different model.', { cause: err });
    if (err instanceof RateLimitError) recordProvider429(model.provider);
    throw err;
  } finally {
    clearTimeout(idleTimer);
    clearTimeout(firstOutputTimer);
    req.signal?.removeEventListener('abort', forwardAbort);
  }
}

export async function streamWithRateLimitFallback(params: {
  primaryModelId: string;
  fallbackModelIds?: string[];
  excludeFallbackModelId?: string;
  keys: ProviderKeys;
  dynamicModels?: ModelConfig[];
  manualModelOverrides?: string[];
  isProbe?: boolean;
  allowLocalTools?: boolean;
  toolsOptional?: boolean;
  systemPrompt: string;
  effort: EffortLevel;
  chatMode?: import('../../types').ChatMode;
  knowledgeSource?: import('../../types').KnowledgeSourceMode;
  a2uiEnabled?: boolean;
  websiteBuild?: boolean;
  messages: StreamCompletionRequest['messages'];
  prepareMessages?: (model: ModelConfig) => StreamCompletionRequest['messages'];
  tools: StreamCompletionRequest['tools'];
  signal?: AbortSignal;
  onEvent: (event: LlmStreamEvent) => void;
  onModelAttemptStart?: (model: ModelConfig, index: number, prompt: string) => void;
  onModelAttemptEnd?: (status: 'success' | 'error' | 'cancelled', error?: unknown) => void;
  onModelFallback?: (fromModel: ModelConfig, toModel: ModelConfig, reason: string) => void;
  fetchFn?: typeof fetch;
  routeFixture?: typeof getFallbackModelCandidates;
}): Promise<{ usedModel: ModelConfig }> {
  const chooseRoutes = (params.fetchFn && params.routeFixture) || getFallbackModelCandidates;
  const candidates = chooseRoutes(
    params.primaryModelId, params.keys, params.dynamicModels, {
      tools: params.tools.length > 0 && !params.toolsOptional,
      autoFallback: true,
      manualModelOverrides: params.manualModelOverrides,
      fallbackModelIds: params.fallbackModelIds,
      images: params.messages.some((message) => message.role === 'user'
        ? message.attachments?.some((attachment) => attachment.kind === 'image' && attachment.dataBase64)
        : message.role === 'tool' && message.mediaBlocks?.some((block) => block.type === 'image')),
    }
  ).filter((model, index) => index === 0 || normalizeModelId(model.id) !== normalizeModelId(params.excludeFallbackModelId ?? ''));
  let lastError: unknown;

  for (let i = 0; i < candidates.length; i++) {
    const model = candidates[i];
    const apiKey = getApiKeyForProvider(model.provider, params.keys);
    const augmentedPrompt = buildEffortAugmentedPrompt(params.systemPrompt, params.effort, model);
    params.onModelAttemptStart?.(model, i, augmentedPrompt);
    let startedResponse = false;
    let pendingReasoning = '';
    const routeId = routeKey(model.provider, model.routes?.[0]?.modelId ?? model.id);
    const started = Date.now();
    const dispatch = params.routeFixture && params.fetchFn ? runTransport : dispatchStreamCompletion;
    try {
      await dispatch({
        model,
        apiKey,
        credentials: params.keys,
        systemPrompt: augmentedPrompt,
        effort: params.effort,
        chatMode: params.chatMode,
        knowledgeSource: params.knowledgeSource,
        a2uiEnabled: params.a2uiEnabled,
        websiteBuild: params.websiteBuild,
        isProbe: params.isProbe,
        allowLocalTools: params.allowLocalTools,
        toolsOptional: params.toolsOptional,
        messages: params.prepareMessages?.(model) ?? params.messages,
        tools: params.tools,
        signal: params.signal,
        onEvent: (event) => {
          if (!startedResponse && event.type === 'reasoning_delta') {
            pendingReasoning += event.delta;
            return;
          }
          if (!startedResponse && (event.type === 'text_delta' || event.type === 'tool_calls')) {
            startedResponse = true;
            if (pendingReasoning) params.onEvent({ type: 'reasoning_delta', delta: pendingReasoning });
            pendingReasoning = '';
            routeHealth.set(routeId, { ...routeHealth.get(routeId), latency: Date.now() - started });
          }
          if (event.type !== 'done') params.onEvent(event);
        },
        fetchFn: params.fetchFn,
      });
      if (!startedResponse && isCloudProvider(model.provider)) {
        throw new ModelUnavailableError(`${model.label} returned no answer or tool calls.`);
      }
      if (pendingReasoning) params.onEvent({ type: 'reasoning_delta', delta: pendingReasoning });
      params.onEvent({ type: 'done' });
      params.onModelAttemptEnd?.('success');
      return { usedModel: model };
    } catch (err) {
      params.onModelAttemptEnd?.(params.signal?.aborted ? 'cancelled' : 'error', err);
      const recoverable = err instanceof RateLimitError || err instanceof ModelUnavailableError || err instanceof ProviderAuthError;
      if (err instanceof RateLimitError && model.provider === 'kilo' && /rate limit exceeded for free models/i.test(err.message)) {
        kiloCooldownUntil = Date.now() + (err.retryAfterMs ?? 60_000);
        for (let next = candidates.length - 1; next > i; next--) {
          if (candidates[next].provider === 'kilo') candidates.splice(next, 1);
        }
      }
      if (err instanceof RateLimitError || (err instanceof ModelUnavailableError && [404, 410, 502, 503, 504].includes(err.status))) {
        routeHealth.set(routeId, {
          ...routeHealth.get(routeId),
          cooldown: Date.now() + (err instanceof RateLimitError ? err.retryAfterMs ?? 60_000 : 30_000),
        });
      }
      if (!params.signal?.aborted && !startedResponse && recoverable && i + 1 < candidates.length) {
        const nextModel = candidates[i + 1];
        params.onModelFallback?.(model, nextModel, err.message);
        lastError = err;
        continue;
      }
      throw err;
    }
  }

  throw lastError instanceof Error ? lastError : new Error('No verified free model can handle this request. Check provider availability in Settings.');
}

export async function testModelConnection(params: {
  modelId: string;
  keys: ProviderKeys;
  dynamicModels?: ModelConfig[];
  manualModelOverrides?: string[];
  allowLocalTools?: boolean;
  fetchFn?: typeof fetch;
}): Promise<{ ok: boolean; latencyMs: number; preview: string }> {
  const started = Date.now();
  let preview = '';

  await streamWithRateLimitFallback({
    primaryModelId: params.modelId,
    keys: params.keys,
    dynamicModels: params.dynamicModels,
    manualModelOverrides: params.manualModelOverrides,
    isProbe: true,
    allowLocalTools: params.allowLocalTools,
    systemPrompt: 'Respond with exactly "OK" and nothing else.',
    effort: 'low',
    messages: [{ role: 'user', text: 'Ping' }],
    tools: [],
    fetchFn: params.fetchFn,
    onEvent: (ev) => {
      if (ev.type === 'text_delta') preview += ev.delta;
    },
  });

  return {
    ok: true,
    latencyMs: Date.now() - started,
    preview: preview.trim() || 'Connected',
  };
}

async function withProviderTimeout<T>(ms: number, task: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), ms);
  try {
    return await task(abort.signal);
  } finally {
    clearTimeout(timer);
  }
}

export async function validateAllConfiguredProviderKeys(
  keys: ProviderKeys,
  fetchFn: typeof fetch = fetch,
  providers: readonly CloudProvider[] = ACTIVE_MODEL_PROVIDERS,
): Promise<{
  validation: Partial<Record<CloudProvider, ProviderValidationResult>>;
  catalogs: Array<{ provider: CloudProvider; result: Awaited<ReturnType<typeof validateProviderKey>> }>;
}> {
  const validation: Partial<Record<CloudProvider, ProviderValidationResult>> = {};

  const entries = await Promise.all(
    providers.map(async (provider) => ({
      provider,
      result: await withProviderTimeout(15_000, (signal) =>
        validateProviderKey(provider, keys, fetchFn, signal)
      ),
    }))
  );
  for (const { provider, result } of entries) {
    validation[provider] = result.validation;
  }

  return { validation, catalogs: entries };
}

export { classifyProviderFailure };

export async function syncLiveProviderModels(keys: ProviderKeys, fetchFn: typeof fetch = fetch) {
  const { validation, catalogs } = await validateAllConfiguredProviderKeys(keys, fetchFn);
  const models = new Map<string, ModelConfig>();
  const syncedProviders: string[] = [];
  const transientProviders: CloudProvider[] = [];
  for (const { provider, result } of catalogs) {
    if (result.transient) transientProviders.push(provider);
    const rows = result.rows;
    if (rows.length) syncedProviders.push(PROVIDER_INFO[provider].name);
    for (const row of rows) {
      const route = catalogRoute(provider, row);
      if (!route || !isCuratedRoute(route, keys)) continue;
      const evidence = evidenceFor(route);
      if (!evidence) continue;
      const canonical = evidence.canonicalId;
      const label = CURATED_CLOUD_MODELS.get(canonical);
      if (!label) continue;
      const checked = { ...route, tools: route.tools && evidence.tools, images: route.images && evidence.images,
        reasoning: route.reasoning && evidence.reasoning };
      const model = models.get(canonical);
      if (model) model.routes?.push(checked);
      else models.set(canonical, {
        id: canonical, provider, label, supportsThinkingLevel: provider === 'gemini' && checked.reasoning,
        description: 'Verified free cloud model', isFreeTier: true, contextWindow: checked.contextWindow, routes: [checked],
      });
    }
  }
  return { models: [...models.values()], syncedProviders, transientProviders, validation };
}
