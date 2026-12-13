import { useState } from 'react';
import { Check, Cpu, Eye, Globe, RefreshCw, Search, ShieldAlert, Sparkles, Wrench } from 'lucide-react';
import { CODING_ROLE_METADATA, getShortModelName, normalizeModelId, PROVIDER_INFO } from '../../config/models';
import {
  getAvailableModels,
  getUnavailableCatalogModelsWithDetails,
  type UnavailableCatalogEntry,
} from '../../services/llm/provider';
import type {
  CloudProvider,
  CodingRole,
  ModelConfig,
  ProviderId,
  ProviderKeys,
  ProviderKeyStatus,
  ProviderValidationResult,
} from '../../types';
import { supportsCodingRole } from '../../services/llm/codingOrchestrator';
import { BottomSheet } from '../../ui/BottomSheet';
import { getModelCapabilitySummary, type AvailabilityTone } from '../../utils/modelCapabilities';
import { getProviderQuotaStatus } from '../../utils/quotaTracker';

interface ModelSwitcherSheetProps {
  open: boolean;
  onClose: () => void;
  dynamicModels: ModelConfig[];
  activeModelId: string;
  providerKeys: ProviderKeys;
  manualModelOverrides?: string[];
  preferredRoutes?: Record<string, CloudProvider>;
  providerValidation?: Partial<Record<CloudProvider, ProviderValidationResult>>;
  modelFailures?: Record<string, { status: ProviderKeyStatus; badge: string; detail: string }>;
  onToggleManualOverride?: (modelId: string) => void;
  onSelectPreferredRoute?: (modelId: string, provider: CloudProvider | null) => void;
  onSelectModel: (modelId: string) => void;
  onRefresh: () => Promise<{ transient: boolean }>;
  codingRole?: CodingRole;
  roleIsAutomatic?: boolean;
  onUseAutomatic?: () => void;
  catalogRefreshing?: boolean;
  onOpenSettings?: () => void;
}

const PROVIDER_ORDER: ProviderId[] = ['gemini', 'groq', 'openrouter', 'cloudflare', 'nvidia', 'kilo', 'modelscope', 'amd', 'local', 'demo'];

function statusTextTone(status: ProviderKeyStatus | 'unverified_route'): string {
  if (status === 'invalid_key' || status === 'rate_limited') {
    return 'text-rose-700 dark:text-rose-300';
  }
  if (status === 'unsupported_param' || status === 'cors_blocked' || status === 'paid_route' || status === 'network_error') {
    return 'text-amber-700 dark:text-amber-300';
  }
  return 'text-slate-600 dark:text-slate-400';
}

function availabilityTextTone(tone: AvailabilityTone): string {
  switch (tone) {
    case 'valid':
      return 'text-emerald-700 dark:text-emerald-300';
    case 'danger':
      return 'text-rose-700 dark:text-rose-300';
    case 'warning':
      return 'text-amber-700 dark:text-amber-300';
    case 'neutral':
      return 'text-slate-600 dark:text-slate-400';
  }
}

export function ModelSwitcherSheet({
  open,
  onClose,
  dynamicModels,
  activeModelId,
  providerKeys,
  manualModelOverrides = [],
  preferredRoutes = {},
  providerValidation = {},
  modelFailures = {},
  onToggleManualOverride,
  onSelectPreferredRoute,
  onSelectModel,
  onRefresh,
  codingRole,
  roleIsAutomatic,
  onUseAutomatic,
  catalogRefreshing = false,
  onOpenSettings,
}: ModelSwitcherSheetProps) {
  const [query, setQuery] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [refreshStatus, setRefreshStatus] = useState('');
  const models = getAvailableModels(providerKeys, dynamicModels, manualModelOverrides, providerValidation);
  const unavailable = getUnavailableCatalogModelsWithDetails(
    models,
    providerKeys,
    dynamicModels,
    providerValidation,
    modelFailures
  );
  const selectedId = normalizeModelId(activeModelId);
  const search = query.trim().toLowerCase();
  const matching = (model: ModelConfig) => [
    getShortModelName(model), model.label, model.id, PROVIDER_INFO[model.provider].name,
    ...(model.routes ?? []).map((route) => PROVIDER_INFO[route.provider].name),
  ].some((value) => value.toLowerCase().includes(search));
  const visibleModels = models.filter(matching);
  const visibleUnavailable = unavailable.filter((entry) => matching(entry.model));
  const hasCloudModels = models.some((model) => model.routes?.length);
  const busy = refreshing || catalogRefreshing;

  const select = (modelId: string) => {
    onSelectModel(modelId);
    onClose();
  };
  const refresh = async () => {
    setRefreshing(true);
    setRefreshStatus('');
    try {
      const result = await onRefresh();
      setRefreshStatus(result.transient ? 'Some catalogs are temporarily unavailable. Try again shortly.' : 'Model list refreshed and keys verified.');
    } catch {
      setRefreshStatus('Could not refresh the model list. Try again shortly.');
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <BottomSheet open={open} onClose={onClose} title={codingRole ? `Choose ${CODING_ROLE_METADATA[codingRole].label} model` : "Choose AI Model"}>
      <div className="space-y-4">
        <div className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <Search aria-hidden="true" className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search models or providers"
              aria-label="Search models"
              style={{ backgroundColor: 'var(--m3-surface)', borderColor: 'var(--m3-outline)' }}
              className="w-full min-w-0 min-h-[44px] pl-9 pr-2 rounded-2xl border text-sm text-[var(--hub-ink)]"
            />
          </div>
          <button
            type="button"
            aria-label="Refresh models"
            title="Refresh models"
            disabled={busy}
            onClick={() => void refresh()}
            className="workspace-secondary flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center"
          >
            <RefreshCw aria-hidden="true" className={`h-4 w-4 ${busy ? 'animate-spin' : ''}`} />
          </button>
        </div>
        <p role="status" className="text-xs text-[var(--hub-muted)]">
          {search ? visibleModels.length + ' available matches' : 'Current · ' + (models.find(m=>m.id===selectedId)?.label ?? (selectedId==='cloud-auto' ? 'Automatic' : selectedId))}
        </p>
        {refreshStatus && <p role="status" className="text-xs text-[var(--hub-muted)]">{refreshStatus}</p>}
        <div className="flex flex-wrap gap-2">
          {!search && (onUseAutomatic || hasCloudModels) && (
            <button
              type="button"
              onClick={onUseAutomatic ? () => { onUseAutomatic(); onClose(); } : () => select('cloud-auto')}
              aria-pressed={onUseAutomatic ? roleIsAutomatic : selectedId === 'cloud-auto'}
              style={
                (onUseAutomatic ? roleIsAutomatic : selectedId === 'cloud-auto')
                  ? {
                      backgroundColor: 'var(--m3-primary-container)',
                      color: 'var(--m3-on-primary-container)',
                      borderColor: 'var(--m3-primary)',
                    }
                  : undefined
              }
              className="workspace-secondary inline-flex min-h-[44px] items-center gap-2 text-left"
            >
              {codingRole ? `Automatic ${CODING_ROLE_METADATA[codingRole].label} model` : 'Automatic free model'}
              {(onUseAutomatic ? roleIsAutomatic : selectedId === 'cloud-auto') && <Check aria-hidden="true" className="h-4 w-4 shrink-0" />}
            </button>
          )}
          {onOpenSettings && (
            <button type="button" className="workspace-secondary inline-flex items-center min-h-[44px]" onClick={() => { onClose(); onOpenSettings(); }}>
              Open provider settings
            </button>
          )}
        </div>
        {!hasCloudModels && !search && (
          <p className="text-sm text-[var(--hub-muted)]">
            {busy ? 'Checking provider catalogs…' : 'Add or refresh provider keys to load verified free models.'}
          </p>
        )}
        {search && !visibleModels.length && !visibleUnavailable.length && (
          <p className="text-sm text-[var(--hub-muted)]">No models match your search.</p>
        )}
        {PROVIDER_ORDER.map((provider) => {
          const group = visibleModels.filter((model) => model.provider === provider);
          if (!group.length) return null;
          const quota = getProviderQuotaStatus(provider);
          const pValidation = provider !== 'local' && provider !== 'demo' ? providerValidation[provider] : undefined;
          return (
            <section key={provider} aria-label={PROVIDER_INFO[provider].name} className="space-y-2">
              <div className="flex items-center justify-between gap-2 px-1">
                <h3 className="break-words text-xs font-semibold uppercase tracking-wide text-[var(--hub-muted)]">
                  {PROVIDER_INFO[provider].name}
                </h3>
                {pValidation && pValidation.status !== 'unconfigured' && (
                  <span className={`text-[11px] font-semibold ${
                    pValidation.status === 'valid'
                      ? 'text-emerald-700 dark:text-emerald-300'
                      : statusTextTone(pValidation.status)
                  }`}>
                    {pValidation.badge}
                  </span>
                )}
              </div>
              {quota?.warningText && (
                <p className="break-words rounded-xl border border-amber-300 dark:border-amber-800 px-2.5 py-1.5 text-xs text-amber-800 dark:text-amber-300">
                  {quota.warningText}
                </p>
              )}
              {group.map((model) => {
                const selected = model.id === selectedId;
                const incompatible = Boolean(codingRole && !supportsCodingRole(model, codingRole));
                const summary = getModelCapabilitySummary({
                  model,
                  preferredRoutes,
                  providerValidation,
                  modelFailures,
                  manualModelOverrides,
                  providerKeys,
                });

                return (
                  <div
                    key={model.id}
                    style={{
                      backgroundColor: selected ? 'var(--m3-primary-container)' : 'var(--m3-surface)',
                      borderColor: selected ? 'var(--m3-primary)' : 'var(--m3-outline)',
                    }}
                    className={`rounded-2xl border ${selected ? 'ring-1 ring-[var(--m3-primary)]' : ''} p-3 space-y-2.5 transition-colors`}
                  >
                    <div className="flex items-stretch gap-2">
                      <button
                        type="button"
                        data-testid={`select-model-${model.id}`}
                        aria-pressed={selected}
                        disabled={incompatible}
                        onClick={() => select(model.id)}
                        className="flex min-h-[44px] flex-1 min-w-0 items-start gap-3 text-left disabled:opacity-65"
                      >
                        <span
                          aria-hidden="true"
                          style={{
                            backgroundColor: selected ? 'var(--m3-surface-container)' : 'var(--m3-surface-container-high)',
                            color: selected ? 'var(--m3-primary)' : 'var(--hub-ink)',
                          }}
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                        >
                          {summary.resolvedProvider === 'gemini' ? <Sparkles className="h-4 w-4" /> : <Cpu className="h-4 w-4" />}
                        </span>
                        <span className="min-w-0 flex-1 space-y-1.5 [overflow-wrap:anywhere]">
                          <span className="flex flex-wrap items-center justify-between gap-1.5">
                            <span className="text-sm font-semibold text-[var(--hub-ink)]">
                              {getShortModelName(model)}
                            </span>
                            <span className={`text-[11px] font-semibold ${availabilityTextTone(summary.availabilityTone)}`}>
                              {summary.availabilityLabel}
                            </span>
                          </span>

                          <span className="block text-xs tabular-nums text-[var(--hub-muted)]">
                            {summary.contextLabel} · {summary.costLabel}
                          </span>

                          {/* Verified Capability Indicators */}
                          {(summary.tools || summary.vision || summary.webSearch) && (
                            <span className="flex flex-wrap items-center gap-1.5 pt-0.5">
                              {summary.tools && (
                                <span
                                  style={{
                                    backgroundColor: 'var(--m3-surface-container-high)',
                                    borderColor: 'var(--m3-outline)',
                                  }}
                                  className="inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-medium text-[var(--hub-ink)]"
                                >
                                  <Wrench className="h-3 w-3 text-[var(--m3-primary)]" />
                                  <span>Tools</span>
                                </span>
                              )}
                              {summary.vision && (
                                <span
                                  style={{
                                    backgroundColor: 'var(--m3-surface-container-high)',
                                    borderColor: 'var(--m3-outline)',
                                  }}
                                  className="inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-medium text-[var(--hub-ink)]"
                                >
                                  <Eye className="h-3 w-3 text-[var(--hub-secondary)]" />
                                  <span>Vision</span>
                                </span>
                              )}
                              {summary.webSearch && (
                                <span
                                  style={{
                                    backgroundColor: 'var(--m3-surface-container-high)',
                                    borderColor: 'var(--m3-outline)',
                                  }}
                                  className="inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-medium text-[var(--hub-ink)]"
                                >
                                  <Globe className="h-3 w-3 text-emerald-500" />
                                  <span>Web Search</span>
                                </span>
                              )}
                            </span>
                          )}

                          {incompatible && (
                            <span className="block text-xs text-amber-700 dark:text-amber-300">
                              {codingRole === 'architect'
                                ? 'Architect inspection requires tool calling.'
                                : codingRole === 'coder'
                                  ? 'Coder file editing requires tool calling.'
                                  : 'This role requires tool calling.'}
                            </span>
                          )}
                          {model.routes?.some((route) => route.dataTerms) && (
                            <span className="block text-xs leading-relaxed text-amber-700 dark:text-amber-300">
                              A free route may retain prompts for training.
                            </span>
                          )}
                        </span>
                        {selected && (
                          <span
                            style={{ backgroundColor: 'var(--m3-primary)', color: 'var(--m3-on-primary)' }}
                            className="mt-0.5 h-6 px-2 rounded-md inline-flex items-center gap-1 text-[11px] font-bold shrink-0"
                          >
                            <Check aria-hidden="true" className="h-3.5 w-3.5" />
                            <span>Active</span>
                          </span>
                        )}
                      </button>
                      {summary.overridden && onToggleManualOverride && (
                        <button
                          type="button"
                          aria-label={`Disable manual override for ${getShortModelName(model)}`}
                          onClick={() => onToggleManualOverride(model.id)}
                          className="min-h-[44px] px-3 rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-container)] text-xs font-medium text-[var(--hub-ink)] hover:opacity-90 shrink-0"
                        >
                          Disable
                        </button>
                      )}
                    </div>

                    {summary.uniqueRoutes.length > 1 && onSelectPreferredRoute && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[var(--m3-outline)]">
                        <span className="text-[11px] font-medium text-[var(--hub-muted)] mr-0.5">
                          Route:
                        </span>
                        {summary.uniqueRoutes.map((route) => {
                          const isRouteActive = summary.activeRoute?.provider === route.provider;
                          return (
                            <button
                              key={route.provider}
                              type="button"
                              data-testid={`route-switch-${model.id}-${route.provider}`}
                              aria-pressed={isRouteActive}
                              onClick={() => onSelectPreferredRoute(model.id, route.provider)}
                              style={
                                isRouteActive
                                  ? {
                                      backgroundColor: 'var(--m3-primary)',
                                      color: 'var(--m3-on-primary)',
                                      borderColor: 'var(--m3-primary)',
                                    }
                                  : {
                                      backgroundColor: 'var(--m3-surface-container)',
                                      borderColor: 'var(--m3-outline)',
                                    }
                              }
                              className="min-h-[36px] px-2.5 rounded-lg border text-[11px] font-semibold text-[var(--hub-ink)] transition-colors hover:opacity-90"
                            >
                              {PROVIDER_INFO[route.provider].name}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </section>
          );
        })}
        {!!visibleUnavailable.length && (search ? (
          <section aria-label="Models needing attention or override">
            <UnavailableModels entries={visibleUnavailable} onToggleOverride={onToggleManualOverride} />
          </section>
        ) : (
          <details className="rounded-2xl border px-3.5 py-2.5" style={{ borderColor: 'var(--m3-outline)' }}>
            <summary className="cursor-pointer text-sm font-semibold min-h-[40px] flex items-center">
              Unavailable / Unverified Models ({visibleUnavailable.length})
            </summary>
            <UnavailableModels entries={visibleUnavailable} onToggleOverride={onToggleManualOverride} />
          </details>
        ))}
      </div>
    </BottomSheet>
  );
}

function UnavailableModels({
  entries,
  onToggleOverride,
}: {
  entries: UnavailableCatalogEntry[];
  onToggleOverride?: (modelId: string) => void;
}) {
  return (
    <div className="space-y-2.5 pt-2.5 text-xs text-slate-500 dark:text-slate-400">
      <p className="flex items-start gap-1.5">
        <ShieldAlert className="h-3.5 w-3.5 mt-0.5 shrink-0 text-amber-600 dark:text-amber-400" />
        <span>
          {onToggleOverride
            ? 'Manual override lets any valid-key model run even outside the verified zero-cost allowlist (may consume provider credits).'
            : 'These models remain unavailable until there is a verified free route or a manual override.'}
        </span>
      </p>
      <ul className="space-y-2">
        {entries.map((entry) => (
          <li
            key={entry.model.id}
            style={{ backgroundColor: 'var(--m3-surface)', borderColor: 'var(--m3-outline)' }}
            className="rounded-2xl border p-2.5 space-y-1.5"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-semibold text-slate-800 dark:text-slate-100 [overflow-wrap:anywhere]">
                    {getShortModelName(entry.model)}
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    · {PROVIDER_INFO[entry.model.provider].name}
                  </span>
                  <span className={`text-[11px] font-semibold ${statusTextTone(entry.status)}`}>
                    · {entry.badge}
                  </span>
                </div>
                <p className="text-[11px] leading-snug text-slate-600 dark:text-slate-400 [overflow-wrap:anywhere]">
                  {entry.detail}
                </p>
              </div>
              {entry.canOverride && onToggleOverride && (
                <button
                  type="button"
                  data-testid={`override-model-${entry.model.id}`}
                  onClick={() => onToggleOverride(entry.model.id)}
                  style={{
                    backgroundColor: 'var(--m3-primary-container)',
                    color: 'var(--m3-on-primary-container)',
                  }}
                  className="min-h-[44px] px-3 rounded-xl text-xs font-semibold shrink-0 hover:opacity-90"
                >
                  Enable
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

