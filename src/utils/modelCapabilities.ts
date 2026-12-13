import { formatContextWindowLabel, normalizeModelId, PROVIDER_INFO } from '../config/models';
import { getModelCostTier, isModelManuallyOverridden } from '../services/llm/provider';
import type {
  CloudProvider,
  ModelConfig,
  ModelCostTier,
  ModelRoute,
  ProviderKeys,
  ProviderKeyStatus,
  ProviderValidationResult,
} from '../types';

export type AvailabilityTone = 'valid' | 'warning' | 'danger' | 'neutral';

export interface ModelCapabilitySummary {
  tools: boolean;
  vision: boolean;
  webSearch: boolean;
  reasoning: boolean;
  contextLabel: string;
  costTier: ModelCostTier;
  costLabel: string;
  overridden: boolean;
  activeRoute?: ModelRoute;
  uniqueRoutes: ModelRoute[];
  resolvedProvider: ModelConfig['provider'];
  availabilityLabel: string;
  availabilityTone: AvailabilityTone;
}

export function formatModelCostTier(tier: ModelCostTier): string {
  switch (tier) {
    case 'zero_cost':
      return 'Zero-cost route';
    case 'free_tier_key':
      return 'Free-tier API key';
    case 'paid_override':
      return 'Manual override · may bill';
  }
}

export function resolveActiveModelRoute(
  model: ModelConfig,
  preferredRoutes: Record<string, CloudProvider> = {}
): { activeRoute?: ModelRoute; uniqueRoutes: ModelRoute[]; resolvedProvider: ModelConfig['provider'] } {
  const uniqueRoutes = model.routes?.length
    ? [...new Map(model.routes.map((r) => [r.provider, r])).values()]
    : [];
  const preferredProvider =
    preferredRoutes[normalizeModelId(model.id)] ??
    (model.provider !== 'local' && model.provider !== 'demo' ? model.provider : undefined);
  const activeRoute =
    uniqueRoutes.find((r) => r.provider === preferredProvider) ?? uniqueRoutes[0];
  const resolvedProvider = activeRoute?.provider ?? model.provider;
  return { activeRoute, uniqueRoutes, resolvedProvider };
}

function resolveAvailabilityBadge(params: {
  model: ModelConfig;
  resolvedProvider: ModelConfig['provider'];
  overridden: boolean;
  providerValidation?: Partial<Record<CloudProvider, ProviderValidationResult>>;
  modelFailures?: Record<string, { status: ProviderKeyStatus; badge: string; detail: string }>;
  providerKeys?: ProviderKeys;
}): { label: string; tone: AvailabilityTone } {
  const { model, resolvedProvider, overridden, providerValidation, modelFailures, providerKeys } = params;

  if (model.provider === 'demo') {
    return { label: 'Built-in Demo', tone: 'valid' };
  }
  if (model.provider === 'local') {
    return { label: 'Local Endpoint', tone: 'neutral' };
  }

  const failure = modelFailures?.[model.id] ?? modelFailures?.[normalizeModelId(model.id)];
  if (failure) {
    const tone: AvailabilityTone =
      failure.status === 'invalid_key' || failure.status === 'rate_limited'
        ? 'danger'
        : failure.status === 'valid'
          ? 'valid'
          : 'warning';
    return { label: failure.badge, tone };
  }

  const cloudProv = resolvedProvider as CloudProvider;
  const validation = providerValidation?.[cloudProv];
  if (validation && validation.status !== 'unconfigured') {
    if (validation.status === 'valid') {
      return {
        label: overridden && !model.routes?.length ? 'Override · Valid Key' : 'Valid Key',
        tone: overridden && !model.routes?.length ? 'warning' : 'valid',
      };
    }
    if (validation.status === 'invalid_key' || validation.status === 'rate_limited') {
      return { label: validation.badge, tone: 'danger' };
    }
    return { label: validation.badge, tone: 'warning' };
  }

  if (overridden && !model.routes?.length) {
    return { label: 'Manual Override', tone: 'warning' };
  }

  if (cloudProv === 'kilo') {
    return { label: 'Gateway Route', tone: 'valid' };
  }

  if (providerKeys && cloudProv in providerKeys && Boolean(providerKeys[cloudProv as keyof ProviderKeys])) {
    return { label: `${PROVIDER_INFO[cloudProv].name} Key`, tone: 'valid' };
  }

  return { label: 'Unavailable', tone: 'neutral' };
}

/**
 * Computes strictly verified capability and availability metadata for a model.
 * - `tools`: verified from the active route or model capabilities (never assumed blindly).
 * - `vision`: verified from route `images` flag or native Gemini multimodal support.
 * - `webSearch`: true ONLY when the active resolved provider is Gemini (`googleSearch` grounding).
 */
export function getModelCapabilitySummary(params: {
  model: ModelConfig;
  preferredRoutes?: Record<string, CloudProvider>;
  providerValidation?: Partial<Record<CloudProvider, ProviderValidationResult>>;
  modelFailures?: Record<string, { status: ProviderKeyStatus; badge: string; detail: string }>;
  manualModelOverrides?: string[];
  providerKeys?: ProviderKeys;
}): ModelCapabilitySummary {
  const {
    model,
    preferredRoutes = {},
    providerValidation,
    modelFailures,
    manualModelOverrides = [],
    providerKeys,
  } = params;

  const { activeRoute, uniqueRoutes, resolvedProvider } = resolveActiveModelRoute(model, preferredRoutes);
  const overridden = isModelManuallyOverridden(model.id, manualModelOverrides);
  const costTier = getModelCostTier(model, manualModelOverrides);

  const tools = Boolean(
    activeRoute
      ? activeRoute.tools
      : model.routes?.length
        ? model.routes.some((r) => r.tools)
        : model.provider === 'demo' ||
          model.provider === 'local' ||
          model.provider === 'gemini' ||
          model.provider === 'groq'
  );

  const vision = Boolean(
    activeRoute
      ? activeRoute.images
      : model.routes?.length
        ? model.routes.some((r) => r.images)
        : model.provider === 'gemini'
  );

  // Only Gemini implements live server-side Google Search grounding (`gemini.ts`).
  const webSearch = resolvedProvider === 'gemini';

  const reasoning = Boolean(
    activeRoute?.reasoning ??
      model.routes?.some((r) => r.reasoning) ??
      model.supportsReasoningEffort ??
      model.supportsThinkingLevel
  );

  const availability = resolveAvailabilityBadge({
    model,
    resolvedProvider,
    overridden,
    providerValidation,
    modelFailures,
    providerKeys,
  });

  return {
    tools,
    vision,
    webSearch,
    reasoning,
    contextLabel: formatContextWindowLabel(activeRoute?.contextWindow ?? model.contextWindow),
    costTier,
    costLabel: formatModelCostTier(costTier),
    overridden,
    activeRoute,
    uniqueRoutes,
    resolvedProvider,
    availabilityLabel: availability.label,
    availabilityTone: availability.tone,
  };
}

export function setConversationDraft(
  drafts: Record<string, string>,
  conversationId: string | null | undefined,
  text: string
): Record<string, string> {
  const key = conversationId ?? '__new__';
  if (!text) {
    if (!(key in drafts)) return drafts;
    const next = { ...drafts };
    delete next[key];
    return next;
  }
  if (drafts[key] === text) return drafts;
  return { ...drafts, [key]: text };
}

export function getConversationDraft(
  drafts: Record<string, string>,
  conversationId: string | null | undefined
): string {
  return drafts[conversationId ?? '__new__'] ?? '';
}
