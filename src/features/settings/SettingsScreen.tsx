import { useHubFields } from '../../store/useHubFields';
import { RecoverySection } from './RecoverySection';
import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogIn,
  LogOut,
  Moon,
  Palette,
  Plus,
  RefreshCw,
  Shield,
  Sun,
  Terminal,
  Trash2,
  UserCheck,
  Zap,
} from 'lucide-react';
import { getShortModelName, PROVIDER_INFO } from '../../config/models';
import {
  getAvailableModels,
  getUnavailableCatalogModelsWithDetails,
  isModelManuallyOverridden,
  testModelConnection,
} from '../../services/llm/provider';
import type {
  A2uiMode,
  CloudProvider,
  PixelAccentTheme,
  ProviderId,
  ProviderKeys,
  ProviderKeyStatus,
  ToolPermissionPolicy,
} from '../../types';
import { AccordionSection } from '../../ui/AccordionSection';
import { setReducedTransparency, useReducedTransparency } from '../../ui/appearance';
import { M3Switch } from '../../ui/M3Switch';
import { resolveA2uiMode } from '../../utils/a2ui';
import { triggerHaptic } from '../../utils/haptics';
import { cardStaggerContainer, cardStaggerItem } from '../../utils/motion';
import { safeErrorMessage } from '../../utils/redact';
import { getProviderQuotaStatus } from '../../utils/quotaTracker';
import { PIXEL_PALETTES } from '../../utils/theme';
import { AppApiKeySection } from './AppApiKeySection';

function providerBadgeClasses(status?: ProviderKeyStatus | 'unverified_route'): string {
  if (status === 'valid') {
    return 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800';
  }
  if (status === 'invalid_key' || status === 'rate_limited') {
    return 'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/60 dark:text-rose-200 dark:border-rose-800';
  }
  if (
    status === 'unsupported_param' ||
    status === 'cors_blocked' ||
    status === 'paid_route' ||
    status === 'network_error'
  ) {
    return 'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-800';
  }
  return 'bg-slate-200/80 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
}

export function SettingsScreen({
  onConnections,
  initialSection,
  onInitialSectionShown,
}: {
  onConnections: () => void;
  initialSection?: 'providers';
  onInitialSectionShown?: () => void;
}) {
  const reducedTransparency = useReducedTransparency();
  const [providersOpen, setProvidersOpen] = useState(initialSection === 'providers');

  useEffect(() => {
    if (!initialSection) return;
    if (initialSection === 'providers') {
      setProvidersOpen(true);
    }
    const section = document.getElementById(`settings-${initialSection}`);
    section?.scrollIntoView({ block: 'start' });
    section?.focus({ preventScroll: true });
    onInitialSectionShown?.();
  }, [initialSection, onInitialSectionShown]);

  const {
    authUser,
    syncStatus,
    syncError,
    providerKeys,
    providerValidation,
    validatingKeys,
    modelFailures,
    dynamicModels,
    pendingFreeModels,
    settings,
    passphraseVaultEnabled,
    setProviderKeys,
    validateProviderKeysNow,
    toggleManualModelOverride,
    recordModelFailure,
    syncModels,
    addCustomModel,
    updateSettings,
    revokeAlwaysAllowedTool,
    revokeAlwaysAllowedRule,
    addToolPolicy,
    removeToolPolicy,
    lockApp,
    enableVaultPassphrase,
    disableVaultPassphrase,
    lockVaultSession,
    signOutAccount,
    syncWorkspaceNow,
  } = useHubFields([
    'authUser', 'syncStatus', 'syncError', 'providerKeys',
    'providerValidation', 'validatingKeys', 'modelFailures', 'dynamicModels',
    'pendingFreeModels', 'settings', 'passphraseVaultEnabled', 'setProviderKeys',
    'validateProviderKeysNow', 'toggleManualModelOverride', 'recordModelFailure', 'syncModels',
    'addCustomModel', 'updateSettings', 'revokeAlwaysAllowedTool', 'revokeAlwaysAllowedRule',
    'addToolPolicy', 'removeToolPolicy', 'lockApp', 'enableVaultPassphrase',
    'disableVaultPassphrase', 'lockVaultSession', 'signOutAccount', 'syncWorkspaceNow',
  ]);

  const manualOverrides = settings.manualModelOverrides ?? [];
  const allModels = getAvailableModels(providerKeys, dynamicModels, manualOverrides);
  const unavailableEntries = getUnavailableCatalogModelsWithDetails(
    allModels,
    providerKeys,
    dynamicModels,
    providerValidation,
    modelFailures
  );
  const isHttpsPage =
    typeof window !== 'undefined' && window.location?.protocol === 'https:';

  const [geminiKey, setGeminiKey] = useState(providerKeys.gemini ?? '');
  const [groqKey, setGroqKey] = useState(providerKeys.groq ?? '');
  const [openrouterKey, setOpenrouterKey] = useState(providerKeys.openrouter ?? '');
  const [modelscopeToken, setModelscopeToken] = useState(providerKeys.modelscope ?? '');
  const [amdKey, setAmdKey] = useState(providerKeys.amd ?? '');
  const [nvidiaKey, setNvidiaKey] = useState(providerKeys.nvidia ?? '');
  const [cloudflareToken, setCloudflareToken] = useState(providerKeys.cloudflare ?? '');
  const [cloudflareAccount, setCloudflareAccount] = useState(
    providerKeys.cloudflareAccountId ?? ''
  );
  const [showKeys, setShowKeys] = useState(false);
  const [keysSavedNotice, setKeysSavedNotice] = useState(false);

  const [testModelId, setTestModelId] = useState(allModels[0]?.id ?? 'demo-sandbox');
  const [testingModel, setTestingModel] = useState(false);
  const [syncingModels, setSyncingModels] = useState(false);
  const [syncNotice, setSyncNotice] = useState('');
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    text: string;
    isTransientOrMissing?: boolean;
  } | null>(null);

  const [customProvider, setCustomProvider] = useState<ProviderId>('openrouter');
  const [customSlug, setCustomSlug] = useState('');
  const [newVaultPassphrase, setNewVaultPassphrase] = useState('');
  const [vaultStatusMsg, setVaultStatusMsg] = useState('');
  const [vaultBusy, setVaultBusy] = useState(false);

  const [policyToolKey, setPolicyToolKey] = useState('');
  const [policyLevel, setPolicyLevel] = useState<ToolPermissionPolicy>('ask');
  const [policyArgPattern, setPolicyArgPattern] = useState('');

  useEffect(() => {
    setGeminiKey(providerKeys.gemini ?? '');
    setGroqKey(providerKeys.groq ?? '');
    setOpenrouterKey(providerKeys.openrouter ?? '');
    setNvidiaKey(providerKeys.nvidia ?? '');
    setModelscopeToken(providerKeys.modelscope ?? '');
    setAmdKey(providerKeys.amd ?? '');
    setCloudflareToken(providerKeys.cloudflare ?? '');
    setCloudflareAccount(providerKeys.cloudflareAccountId ?? '');
  }, [providerKeys]);

  const handleSaveKeys = async (e: React.FormEvent) => {
    e.preventDefault();
    const next: ProviderKeys = {
      gemini: geminiKey.trim() || undefined,
      groq: groqKey.trim() || undefined,
      openrouter: openrouterKey.trim() || undefined,
      nvidia: nvidiaKey.trim() || undefined,
      modelscope: modelscopeToken.trim() || undefined,
      amd: amdKey.trim() || undefined,
      cloudflare: cloudflareToken.trim() || undefined,
      cloudflareAccountId: cloudflareAccount.trim() || undefined,
    };
    await setProviderKeys(next);
    triggerHaptic(settings.hapticsEnabled, 'success');
    setKeysSavedNotice(true);
    setTimeout(() => setKeysSavedNotice(false), 2000);
  };

  const handleSyncLiveModels = async () => {
    setSyncingModels(true);
    setSyncNotice('');
    try {
      const [, res] = await Promise.all([validateProviderKeysNow(), syncModels()]);
      if (res.transient) {
        setSyncNotice(
          'Some catalogs are temporarily unavailable. Keys were verified where reachable; try refreshing again shortly.'
        );
      } else if (res.count > 0) {
        setSyncNotice(
          `Synced ${res.count} live models from ${res.providers.join(', ')} and verified provider keys.`
        );
        triggerHaptic(settings.hapticsEnabled, 'success');
      } else {
        setSyncNotice(
          'Keys verified. No zero-cost route matched automatically; use Manual Override below to enable models for valid keys.'
        );
      }
    } catch (err) {
      setSyncNotice(safeErrorMessage(err));
    } finally {
      setSyncingModels(false);
    }
  };

  const handleAddCustomModel = (e: React.FormEvent) => {
    e.preventDefault();
    const slug = customSlug.trim();
    if (!slug) return;
    addCustomModel(customProvider, slug);
    setTestModelId(
      customProvider === 'local' && !slug.startsWith('local:') ? `local:${slug}` : slug
    );
    setCustomSlug('');
    triggerHaptic(settings.hapticsEnabled, 'success');
  };

  const effectiveTestModelId = allModels.some((m) => m.id === testModelId)
    ? testModelId
    : (allModels[0]?.id ?? 'demo-sandbox');

  const handleTestModel = async (overrideId?: string) => {
    const targetId = overrideId ?? effectiveTestModelId;
    setTestingModel(true);
    setTestResult(null);
    try {
      const res = await testModelConnection({
        modelId: targetId,
        keys: providerKeys,
        dynamicModels,
        manualModelOverrides: manualOverrides,
        allowLocalTools: Boolean(settings.localModelToolsEnabled),
      });
      setTestResult({
        ok: true,
        text: `Success (${res.latencyMs}ms): ${res.preview}`,
      });
      triggerHaptic(settings.hapticsEnabled, 'success');
    } catch (err) {
      recordModelFailure(targetId, err);
      const msg = safeErrorMessage(
        err,
        Object.values(providerKeys).filter((key): key is string => Boolean(key))
      );
      const isTransientOrMissing =
        msg.includes('503') || msg.includes('404') || msg.toLowerCase().includes('unavailable');
      setTestResult({
        ok: false,
        text: msg,
        isTransientOrMissing,
      });
      triggerHaptic(settings.hapticsEnabled, 'warning');
    } finally {
      setTestingModel(false);
    }
  };

  const renderProviderStatusBadge = (provider: CloudProvider) => {
    const statusObj = providerValidation[provider];
    if (!statusObj || statusObj.status === 'unconfigured') return null;
    return (
      <span
        data-testid={`provider-status-${provider}`}
        title={statusObj.detail}
        className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold ${providerBadgeClasses(statusObj.status)}`}
      >
        {statusObj.badge}
      </span>
    );
  };

  const activePalette = PIXEL_PALETTES[settings.accentTheme ?? 'pixel_blue'] ?? PIXEL_PALETTES.pixel_blue;
  const configuredKeyCount = (
    ['gemini', 'groq', 'openrouter', 'nvidia', 'modelscope', 'amd', 'cloudflare'] as const
  ).filter((k) => Boolean(providerKeys[k]?.trim())).length;

  return (
    <div className="workspace-scroll">
      <motion.div
        variants={cardStaggerContainer}
        initial="initial"
        animate="animate"
        className="workspace-content settings-content"
      >
        <motion.div variants={cardStaggerItem} className="workspace-page-heading">
          <div>
            <h1>Settings</h1>
            <p className="text-sm">
              Account, appearance, encrypted provider keys, models, and agent safety policies.
            </p>
          </div>
        </motion.div>

        <button onClick={onConnections} className="flex w-full items-center justify-between rounded-2xl border border-[var(--m3-outline)] bg-[var(--m3-surface-container)] p-5 text-left font-semibold">
          Connections <span aria-hidden="true">›</span>
        </button>
        {/* 1. Account & Cloud Sync */}
        <motion.div variants={cardStaggerItem}>
          <AccordionSection
            id="settings-account"
            title={authUser ? authUser.displayName : 'Local Guest Session'}
            subtitle={
              authUser
                ? `${authUser.email} · ${syncStatus === 'syncing' ? 'Syncing…' : syncStatus === 'error' ? 'Sync failed' : syncStatus === 'synced' ? 'Cloud synced' : 'Changes pending'}`
                : 'Sign in with Google or an App account to sync across sessions'
            }
            icon={
              authUser?.photoURL ? (
                <img
                  src={authUser.photoURL}
                  alt={authUser.displayName}
                  className="w-7 h-7 rounded-full object-cover"
                />
              ) : (
                <UserCheck className="w-4 h-4" />
              )
            }
            badge={
              <span className="text-xs font-medium text-[var(--hub-muted)]">
                {authUser ? (authUser.provider === 'google' ? 'Google' : 'App Account') : 'Guest'}
              </span>
            }
            defaultOpen={false}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <div className="text-xs text-[var(--hub-muted)]">
                  {authUser
                    ? `Signed in as ${authUser.email}`
                    : 'Currently running in local-only mode on this browser.'}
                </div>
                {authUser && (
                  <p
                    role="status" data-testid="account-sync-status"
                    className="text-xs font-medium text-[var(--hub-ink)]"
                  >
                    {syncStatus === 'syncing'
                      ? 'Syncing account database…'
                      : syncStatus === 'error'
                        ? `Sync notice: ${syncError || 'Offline or pending retry'}`
                        : syncStatus === 'synced' ? 'Workspace synced' : 'Waiting to sync local changes'}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                {authUser && (
                  <button
                    type="button"
                    data-testid="account-sync-now-btn"
                    disabled={syncStatus === 'syncing'}
                    onClick={() => void syncWorkspaceNow()}
                    style={{
                      backgroundColor: 'var(--m3-primary-container)',
                      color: 'var(--m3-on-primary-container)',
                    }}
                    className="min-h-[42px] px-3.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60 hover:opacity-90"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`}
                    />
                    <span>{syncStatus === 'syncing' ? 'Syncing…' : syncStatus === 'error' ? 'Retry sync' : 'Sync now'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void signOutAccount()}
                  className="workspace-secondary inline-flex items-center justify-center gap-1.5"
                >
                  {authUser ? (
                    <>
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Sign Out</span>
                    </>
                  ) : (
                    <>
                      <LogIn className="w-3.5 h-3.5" />
                      <span>Sign In / Google</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </AccordionSection>
        </motion.div>

        <RecoverySection />
        {/* 2. Appearance & Gradients */}
        <motion.div variants={cardStaggerItem}>
          <AccordionSection
            id="settings-appearance"
            title="Appearance & Gradients"
            subtitle="Theme mode, Dusk Orchid dual-tone palette, transparency & layout"
            icon={<Palette className="w-4 h-4" />}
            badge={
              <span className="text-xs font-medium text-[var(--hub-muted)]">
                {activePalette.label} · {settings.theme}
              </span>
            }
            defaultOpen={false}
          >
            <div className="flex flex-wrap gap-2">
              {(Object.keys(PIXEL_PALETTES) as PixelAccentTheme[]).map((key) => {
                const p = PIXEL_PALETTES[key];
                const active = (settings.accentTheme ?? 'pixel_blue') === key;
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      updateSettings({ accentTheme: key });
                      triggerHaptic(settings.hapticsEnabled, 'light');
                    }}
                    style={
                      active
                        ? {
                            backgroundColor: 'var(--m3-primary-container)',
                            color: 'var(--m3-on-primary-container)',
                            borderColor: 'var(--m3-primary)',
                          }
                        : {
                            backgroundColor: 'var(--m3-surface)',
                            borderColor: 'var(--m3-outline)',
                          }
                    }
                    className="min-h-[42px] px-3 py-1.5 rounded-full border text-xs font-medium text-[var(--hub-ink)] inline-flex items-center gap-2 transition-colors"
                  >
                    <span
                      style={{
                        background: `linear-gradient(135deg, ${p.swatch} 50%, ${p.secondarySwatch} 50%)`,
                      }}
                      className="w-4 h-4 rounded-full shrink-0 border border-white/40"
                    />
                    <span>{p.label}</span>
                  </button>
                );
              })}
            </div>

            <label className="block text-sm font-medium text-[var(--hub-ink)]">
              Desktop chat layout
              <select
                value={settings.chatLayout ?? 'standard'}
                onChange={(event) =>
                  updateSettings({
                    chatLayout: event.target.value === 'focus' ? 'focus' : 'standard',
                  })
                }
                className="block mt-1.5 min-h-[44px] w-full rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface)] px-3 text-xs text-[var(--hub-ink)]"
              >
                <option value="standard">Standard — show conversation sidebar</option>
                <option value="focus">Focus — hide conversation sidebar</option>
              </select>
            </label>

            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-2 border-t border-[var(--m3-outline)]/65">
              <div>
                <div className="text-sm font-medium text-[var(--hub-ink)]">Theme Mode</div>
                <div className="text-xs text-[var(--hub-muted)]">
                  Matching light &amp; dark dusk gradients
                </div>
              </div>
              <div
                style={{ backgroundColor: 'var(--m3-surface)' }}
                className="flex items-center gap-1 p-1 rounded-full border border-[var(--m3-outline)] self-start sm:self-auto"
              >
                {(['system', 'light', 'dark'] as const).map((t) => {
                  const active = settings.theme === t;
                  return (
                    <button
                      key={t}
                      type="button"
                      aria-pressed={active}
                      onClick={() => updateSettings({ theme: t })}
                      style={
                        active
                          ? {
                              backgroundColor: 'var(--m3-primary-container)',
                              color: 'var(--m3-on-primary-container)',
                            }
                          : undefined
                      }
                      className={`min-h-[38px] px-3.5 rounded-full text-xs font-semibold capitalize inline-flex items-center gap-1.5 transition-colors ${
                        active ? 'shadow-xs' : 'text-[var(--hub-muted)]'
                      }`}
                    >
                      {t === 'light' && <Sun className="w-3.5 h-3.5" />}
                      {t === 'dark' && <Moon className="w-3.5 h-3.5" />}
                      <span>{t}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between gap-4 min-h-[44px] pt-2 border-t border-[var(--m3-outline)]/65">
              <div>
                <div className="text-sm font-medium text-[var(--hub-ink)]">Reduce transparency</div>
                <p className="text-xs text-[var(--hub-muted)]">
                  Use opaque navigation and toolbars on this device.
                </p>
              </div>
              <M3Switch
                checked={reducedTransparency}
                ariaLabel="Reduce transparency"
                onChange={() => setReducedTransparency(!reducedTransparency)}
              />
            </div>

            <div className="flex items-center justify-between gap-4 min-h-[44px] pt-2 border-t border-[var(--m3-outline)]/65">
              <div>
                <div className="text-sm font-medium text-[var(--hub-ink)]">
                  OLED Pure Black Dark Mode
                </div>
                <div className="text-xs text-[var(--hub-muted)]">
                  True #000000 background for OLED displays
                </div>
              </div>
              <M3Switch
                checked={Boolean(settings.oledDark)}
                ariaLabel="OLED Pure Black Dark Mode"
                onChange={() => updateSettings({ oledDark: !settings.oledDark })}
              />
            </div>
          </AccordionSection>
        </motion.div>

        {/* 3. AI Provider API Keys & Encrypted Vault */}
        <motion.div variants={cardStaggerItem}>
          <AccordionSection
            id="settings-providers"
            title="AI Providers & Encrypted Vault"
            subtitle="AES-GCM encrypted locally; optional PBKDF2 passphrase lock"
            icon={<KeyRound className="w-4 h-4" />}
            badge={
              <span className="text-xs font-medium text-[var(--hub-muted)] tabular-nums">
                {configuredKeyCount} key{configuredKeyCount === 1 ? '' : 's'}
              </span>
            }
            open={providersOpen}
            onOpenChange={setProvidersOpen}
          >
            <form onSubmit={handleSaveKeys} className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-[var(--hub-muted)]">
                  Free tiers remain subject to each provider&apos;s rate and daily limits.
                </p>
                <button
                  type="button"
                  onClick={() => setShowKeys((v) => !v)}
                  aria-label={showKeys ? 'Hide API keys' : 'Show API keys'}
                  className="min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center text-[var(--hub-muted)] hover:text-[var(--hub-ink)] hover:bg-[var(--m3-surface-container-high)] shrink-0"
                >
                  {showKeys ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              <div className="space-y-3">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <label htmlFor="key-gemini" className="text-xs font-medium text-[var(--hub-ink)]">
                        Google Gemini API Key
                      </label>
                      {renderProviderStatusBadge('gemini')}
                    </div>
                    <a
                      href={PROVIDER_INFO.gemini.signupUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs text-[var(--m3-primary)] hover:underline"
                    >
                      Get free key
                    </a>
                  </div>
                  <input
                    id="key-gemini"
                    type={showKeys ? 'text' : 'password'}
                    value={geminiKey}
                    onChange={(e) => setGeminiKey(e.target.value)}
                    placeholder={PROVIDER_INFO.gemini.keyHint}
                    className="w-full min-h-[44px] px-3.5 rounded-2xl border border-[var(--m3-outline)] bg-[var(--m3-surface)] text-sm font-mono text-[var(--hub-ink)]"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <label htmlFor="key-groq" className="text-xs font-medium text-[var(--hub-ink)]">
                        Groq API Key
                      </label>
                      {renderProviderStatusBadge('groq')}
                    </div>
                    <a
                      href={PROVIDER_INFO.groq.signupUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs text-[var(--m3-primary)] hover:underline"
                    >
                      Get free key
                    </a>
                  </div>
                  <input
                    id="key-groq"
                    type={showKeys ? 'text' : 'password'}
                    value={groqKey}
                    onChange={(e) => setGroqKey(e.target.value)}
                    placeholder={PROVIDER_INFO.groq.keyHint}
                    className="w-full min-h-[44px] px-3.5 rounded-2xl border border-[var(--m3-outline)] bg-[var(--m3-surface)] text-sm font-mono text-[var(--hub-ink)]"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <label htmlFor="key-openrouter" className="text-xs font-medium text-[var(--hub-ink)]">
                        OpenRouter API Key
                      </label>
                      {renderProviderStatusBadge('openrouter')}
                    </div>
                    <a
                      href={PROVIDER_INFO.openrouter.signupUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs text-[var(--m3-primary)] hover:underline"
                    >
                      Get free key
                    </a>
                  </div>
                  <input
                    id="key-openrouter"
                    type={showKeys ? 'text' : 'password'}
                    value={openrouterKey}
                    onChange={(e) => setOpenrouterKey(e.target.value)}
                    placeholder={PROVIDER_INFO.openrouter.keyHint}
                    className="w-full min-h-[44px] px-3.5 rounded-2xl border border-[var(--m3-outline)] bg-[var(--m3-surface)] text-sm font-mono text-[var(--hub-ink)]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                {(
                  [
                    ['NVIDIA Build API key', nvidiaKey, setNvidiaKey, 'nvidia'],
                    ['ModelScope access token', modelscopeToken, setModelscopeToken, 'modelscope'],
                    ['AMD Token Factory key', amdKey, setAmdKey, 'amd'],
                    ['Cloudflare Workers AI token', cloudflareToken, setCloudflareToken, 'cloudflare'],
                    ['Cloudflare account ID', cloudflareAccount, setCloudflareAccount, null],
                  ] as const
                ).map(([label, value, update, providerId]) => (
                  <label key={label} className="min-w-0 space-y-1.5 text-xs font-medium text-[var(--hub-ink)]">
                    <span className="flex items-center gap-1.5 flex-wrap">
                      <span>{label}</span>
                      {providerId ? renderProviderStatusBadge(providerId) : null}
                    </span>
                    <input
                      type={showKeys ? 'text' : 'password'}
                      value={value}
                      autoComplete="off"
                      onChange={(event) => update(event.target.value)}
                      className="w-full min-h-[44px] px-3.5 rounded-2xl border border-[var(--m3-outline)] bg-[var(--m3-surface)] text-sm font-mono text-[var(--hub-ink)]"
                    />
                  </label>
                ))}
              </div>

              <p className="text-xs text-[var(--hub-muted)]">
                Saving keys validates each provider directly via its /models endpoint. Models outside verified zero-cost routes can still be enabled individually via Manual Override in Models &amp; Connectivity.
              </p>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  <button type="submit" className="hub-btn-primary">
                    Save Encrypted Keys
                  </button>
                  <button
                    type="button"
                    data-testid="verify-provider-keys-btn"
                    disabled={validatingKeys}
                    onClick={() => void handleSyncLiveModels()}
                    className="workspace-secondary inline-flex items-center gap-1.5 disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${validatingKeys ? 'animate-spin' : ''}`} />
                    <span>{validatingKeys ? 'Verifying...' : 'Verify Keys'}</span>
                  </button>
                </div>
                {keysSavedNotice && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="w-4 h-4" />
                    Saved to vault
                  </span>
                )}
              </div>

              {/* Optional PBKDF2 Passphrase Protection */}
              <div className="pt-3 border-t border-[var(--m3-outline)]/65 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-[var(--hub-ink)]">
                      Passphrase-Derived Vault Key (PBKDF2-SHA256)
                    </div>
                    <div className="text-[11px] text-[var(--hub-muted)]">
                      {passphraseVaultEnabled
                        ? 'Active: encryption key stays in memory only and locks on reload.'
                        : 'Optional: replace the localStorage device key with an in-memory passphrase key.'}
                    </div>
                  </div>
                  {passphraseVaultEnabled && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={lockVaultSession}
                        className="min-h-[34px] px-3 rounded-full border border-[var(--m3-outline)] text-xs font-semibold text-[var(--hub-ink)] inline-flex items-center gap-1"
                      >
                        <Lock className="w-3 h-3" />
                        Lock Vault
                      </button>
                      <button
                        type="button"
                        disabled={vaultBusy}
                        onClick={async () => {
                          setVaultBusy(true);
                          setVaultStatusMsg('');
                          try {
                            await disableVaultPassphrase();
                            setVaultStatusMsg(
                              'Passphrase protection disabled; migrated keys to device key.'
                            );
                          } catch (err) {
                            setVaultStatusMsg(safeErrorMessage(err));
                          } finally {
                            setVaultBusy(false);
                          }
                        }}
                        className="min-h-[34px] px-3 rounded-full border border-rose-300 dark:border-rose-800 text-xs font-semibold text-rose-700 dark:text-rose-300"
                      >
                        Disable
                      </button>
                    </div>
                  )}
                </div>

                {!passphraseVaultEnabled && (
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="password"
                      value={newVaultPassphrase}
                      onChange={(e) => setNewVaultPassphrase(e.target.value)}
                      placeholder="Set vault passphrase (min 6 chars)"
                      aria-label="Set vault passphrase"
                      className="flex-1 min-h-[40px] px-3 rounded-2xl border border-[var(--m3-outline)] bg-[var(--m3-surface)] text-xs text-[var(--hub-ink)]"
                    />
                    <button
                      type="button"
                      disabled={vaultBusy || newVaultPassphrase.trim().length < 6}
                      onClick={async () => {
                        setVaultBusy(true);
                        setVaultStatusMsg('');
                        try {
                          await enableVaultPassphrase(newVaultPassphrase.trim());
                          setNewVaultPassphrase('');
                          setVaultStatusMsg('PBKDF2 passphrase vault enabled and secrets migrated.');
                        } catch (err) {
                          setVaultStatusMsg(safeErrorMessage(err));
                        } finally {
                          setVaultBusy(false);
                        }
                      }}
                      style={{
                        backgroundColor: 'var(--m3-primary-container)',
                        color: 'var(--m3-on-primary-container)',
                      }}
                      className="min-h-[40px] px-4 rounded-full text-xs font-semibold disabled:opacity-50"
                    >
                      {vaultBusy ? 'Encrypting...' : 'Enable Passphrase'}
                    </button>
                  </div>
                )}

                {vaultStatusMsg && (
                  <div className="text-[11px] text-[var(--hub-muted)]">{vaultStatusMsg}</div>
                )}
              </div>
            </form>
          </AccordionSection>
        </motion.div>

        {/* 4. App API & External Control */}
        <motion.div variants={cardStaggerItem}>
          <AccordionSection
            id="settings-app-api"
            title="App API & External Control"
            subtitle="Generate API keys to invoke MCP Hub from scripts or external agents"
            icon={<Terminal className="w-4 h-4" />}
            defaultOpen={false}
          >
            <AppApiKeySection compact />
          </AccordionSection>
        </motion.div>

        {/* 5. Models, Overrides & Quota Monitor */}
        <motion.div variants={cardStaggerItem}>
          <AccordionSection
            id="settings-models"
            title="Models, Overrides & Quota"
            subtitle="Live sync, manual model overrides, custom slugs & rate quota meter"
            icon={<Zap className="w-4 h-4" />}
            badge={
              <span className="text-xs font-medium text-[var(--hub-muted)] tabular-nums">
                {allModels.length} ready
              </span>
            }
            defaultOpen={false}
            headerRight={
              <button
                type="button"
                onClick={() => void handleSyncLiveModels()}
                disabled={syncingModels}
                style={{
                  backgroundColor: 'var(--m3-primary-container)',
                  color: 'var(--m3-on-primary-container)',
                }}
                className="min-h-[36px] px-3 rounded-full text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncingModels ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">{syncingModels ? 'Syncing...' : 'Sync'}</span>
              </button>
            }
          >
            {syncNotice && (
              <div className="rounded-2xl border border-[var(--m3-outline)] bg-[var(--m3-surface)] px-3.5 py-2 text-xs text-[var(--hub-ink)]">
                {syncNotice}
              </div>
            )}

            {pendingFreeModels.length > 0 && (
              <details className="rounded-2xl border border-[var(--m3-outline)] p-3 text-xs">
                <summary className="cursor-pointer font-medium text-[var(--hub-ink)]">
                  {pendingFreeModels.length} discovered free routes awaiting live verification
                </summary>
                <ul className="mt-2 max-h-48 space-y-1 overflow-auto break-all text-[var(--hub-muted)]">
                  {pendingFreeModels.map((entry) => (
                    <li key={entry}>{entry}</li>
                  ))}
                </ul>
              </details>
            )}

            <div className="flex flex-col sm:flex-row gap-2">
              <select
                aria-label="Select model to test"
                value={effectiveTestModelId}
                onChange={(e) => setTestModelId(e.target.value)}
                className="flex-1 min-w-0 min-h-[44px] px-3 rounded-2xl border border-[var(--m3-outline)] bg-[var(--m3-surface)] text-sm text-[var(--hub-ink)]"
              >
                {allModels.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => void handleTestModel()}
                disabled={testingModel}
                className="workspace-secondary px-5"
              >
                {testingModel ? 'Testing...' : 'Test model'}
              </button>
            </div>

            {testResult && (
              <div
                data-testid="test-model-result"
                className={`rounded-2xl px-3.5 py-3 text-xs border [overflow-wrap:anywhere] overflow-hidden space-y-2 ${
                  testResult.ok
                    ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300'
                    : 'border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200'
                }`}
              >
                <div className="[overflow-wrap:anywhere] leading-relaxed">{testResult.text}</div>
                {testResult.isTransientOrMissing && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => void handleSyncLiveModels()}
                      className="px-3 py-1.5 rounded-full bg-white/80 dark:bg-slate-900 text-slate-900 dark:text-white font-semibold border border-rose-200 dark:border-rose-800"
                    >
                      Sync Live Models
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Free-Tier Quota Meter */}
            <div
              className="pt-2 border-t border-[var(--m3-outline)]/65 space-y-2.5"
              data-testid="free-tier-quota-meter"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--hub-ink)]">
                  Free-Tier Rate &amp; Daily Quota Monitor
                </span>
                <span className="text-[11px] text-[var(--hub-muted)]">
                  Tracked locally on this device
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {(['gemini', 'groq', 'openrouter', 'nvidia', 'kilo'] as const).map((prov) => {
                  const status = getProviderQuotaStatus(prov);
                  if (!status) return null;
                  const rpmPct = Math.min(
                    100,
                    Math.round((status.rpmUsed / Math.max(1, status.rpmLimit)) * 100)
                  );
                  const rpdPct = Math.min(
                    100,
                    Math.round((status.rpdUsed / Math.max(1, status.rpdLimit)) * 100)
                  );
                  return (
                    <div
                      key={prov}
                      style={{
                        borderColor: status.rateLimitedRecently
                          ? '#f43f5e'
                          : status.nearLimit
                            ? '#f59e0b'
                            : 'var(--m3-outline)',
                      }}
                      className="rounded-2xl border bg-[var(--m3-surface)] p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-semibold text-[var(--hub-ink)]">
                          {PROVIDER_INFO[prov].name}
                        </span>
                        {status.rateLimitedRecently ? (
                          <span className="text-[10px] font-semibold text-rose-600 dark:text-rose-400">
                            429 active
                          </span>
                        ) : status.nearLimit ? (
                          <span className="text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                            Near limit
                          </span>
                        ) : (
                          <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium">
                            Healthy
                          </span>
                        )}
                      </div>
                      <div className="space-y-1 text-[11px] tabular-nums">
                        <div className="flex justify-between text-[var(--hub-muted)]">
                          <span>RPM (60s)</span>
                          <span>
                            {status.rpmUsed}/{status.rpmLimit}
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-[var(--m3-surface-container-high)] overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              status.rateLimitedRecently
                                ? 'bg-rose-500'
                                : status.nearLimit
                                  ? 'bg-amber-500'
                                  : 'bg-[var(--m3-primary)]'
                            }`}
                            style={{ width: `${rpmPct}%` }}
                          />
                        </div>
                        <div className="flex justify-between text-[var(--hub-muted)] pt-0.5">
                          <span>Today (RPD)</span>
                          <span>
                            {status.rpdUsed}/{status.rpdLimit}
                          </span>
                        </div>
                        <div className="h-1 rounded-full bg-[var(--m3-surface-container-high)] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-emerald-500"
                            style={{ width: `${rpdPct}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="pt-2 border-t border-[var(--m3-outline)]/65 space-y-3">
              {isHttpsPage && (
                <div
                  data-testid="local-https-mixed-content-warning"
                  className="rounded-2xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                  <span>
                    This app is loaded over <strong>HTTPS</strong>. Browser mixed-content policies block direct requests to plain HTTP loopback (<code className="font-mono">http://127.0.0.1:11434/v1</code>); open on <code className="font-mono">http://localhost</code> or expose Ollama behind HTTPS if local requests fail.
                  </span>
                </div>
              )}

              <div className="flex items-center justify-between gap-4 min-h-[44px]">
                <div>
                  <div className="text-sm font-medium text-[var(--hub-ink)]">
                    Enable MCP tools for local models
                  </div>
                  <div className="text-xs text-[var(--hub-muted)]">
                    Forward connected MCP tool definitions to local endpoints at 127.0.0.1:11434/v1.
                  </div>
                </div>
                <M3Switch
                  checked={Boolean(settings.localModelToolsEnabled)}
                  ariaLabel="Enable MCP tools for local models"
                  onChange={() =>
                    updateSettings({ localModelToolsEnabled: !settings.localModelToolsEnabled })
                  }
                />
              </div>
            </div>

            {/* Model Status & Manual Overrides */}
            {(manualOverrides.length > 0 || unavailableEntries.length > 0) && (
              <details
                data-testid="settings-model-catalog-status"
                className="pt-2 border-t border-[var(--m3-outline)]/65 text-xs"
              >
                <summary className="cursor-pointer font-semibold text-[var(--hub-ink)] py-1">
                  Model Catalog Status &amp; Manual Overrides ({manualOverrides.length} active,{' '}
                  {unavailableEntries.length} needing attention)
                </summary>
                <div className="mt-2.5 space-y-2.5">
                  {manualOverrides.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                        Manually Enabled Models
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {manualOverrides.map((overrideId) => (
                          <button
                            key={overrideId}
                            type="button"
                            onClick={() => toggleManualModelOverride(overrideId)}
                            className="min-h-[38px] px-3 rounded-full border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-xs font-medium text-amber-900 dark:text-amber-200 inline-flex items-center gap-1.5"
                          >
                            <span className="font-mono">{overrideId}</span>
                            <span className="underline">Disable</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {unavailableEntries.length > 0 && (
                    <ul className="space-y-2 max-h-72 overflow-auto pr-1">
                      {unavailableEntries.map((entry) => (
                        <li
                          key={entry.model.id}
                          className="rounded-2xl border border-[var(--m3-outline)] bg-[var(--m3-surface)] p-2.5 flex items-start justify-between gap-2"
                        >
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-semibold text-[var(--hub-ink)] [overflow-wrap:anywhere]">
                                {getShortModelName(entry.model)}
                              </span>
                              <span className="text-[11px] text-[var(--hub-muted)]">
                                {PROVIDER_INFO[entry.model.provider].name}
                              </span>
                              <span
                                className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold ${providerBadgeClasses(entry.status)}`}
                              >
                                {entry.badge}
                              </span>
                              {isModelManuallyOverridden(entry.model.id, manualOverrides) && (
                                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-900 dark:bg-amber-950/70 dark:text-amber-200">
                                  Overridden
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-[var(--hub-muted)] [overflow-wrap:anywhere]">
                              {entry.detail}
                            </p>
                          </div>
                          {entry.canOverride && (
                            <button
                              type="button"
                              onClick={() => toggleManualModelOverride(entry.model.id)}
                              style={{
                                backgroundColor: 'var(--m3-primary-container)',
                                color: 'var(--m3-on-primary-container)',
                              }}
                              className="min-h-[40px] px-3 rounded-xl text-xs font-semibold shrink-0"
                            >
                              {isModelManuallyOverridden(entry.model.id, manualOverrides)
                                ? 'Disable'
                                : 'Enable'}
                            </button>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </details>
            )}

            {/* Add Custom Model Slug */}
            <form
              onSubmit={handleAddCustomModel}
              className="pt-2 border-t border-[var(--m3-outline)]/65 space-y-2"
            >
              <div className="text-xs font-medium text-[var(--hub-muted)]">
                Add custom model slug
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <select
                  aria-label="Custom model provider"
                  value={customProvider}
                  onChange={(e) => setCustomProvider(e.target.value as ProviderId)}
                  className="sm:w-36 min-h-[42px] px-3 rounded-2xl border border-[var(--m3-outline)] bg-[var(--m3-surface)] text-xs text-[var(--hub-ink)]"
                >
                  <option value="gemini">Gemini</option>
                  <option value="groq">Groq</option>
                  <option value="openrouter">OpenRouter</option>
                  <option value="nvidia">NVIDIA NIM</option>
                  <option value="kilo">Kilo Gateway</option>
                  <option value="cloudflare">Cloudflare</option>
                  <option value="modelscope">ModelScope</option>
                  <option value="amd">AMD</option>
                  <option value="local">Local (loopback)</option>
                </select>
                <input
                  type="text"
                  value={customSlug}
                  onChange={(e) => setCustomSlug(e.target.value)}
                  placeholder="e.g. deepseek-ai/deepseek-v3.2 or gemini-2.5-flash"
                  className="flex-1 min-h-[42px] px-3 rounded-2xl border border-[var(--m3-outline)] bg-[var(--m3-surface)] text-xs font-mono text-[var(--hub-ink)]"
                />
                <button
                  type="submit"
                  disabled={!customSlug.trim()}
                  className="hub-btn-primary !min-h-[42px] !px-4 !text-xs"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              </div>
            </form>
          </AccordionSection>
        </motion.div>

        {/* 6. Safety, Agent Loop & Policies */}
        <motion.div variants={cardStaggerItem}>
          <AccordionSection
            id="settings-preferences"
            title="Safety, Agent Loop & Policies"
            subtitle="Write confirmations, A2UI widgets, loop limits, haptics & App Lock"
            icon={<Shield className="w-4 h-4" />}
            defaultOpen={false}
          >
            <div className="flex items-center justify-between gap-4 min-h-[44px]">
              <div>
                <div className="text-sm font-medium text-[var(--hub-ink)]">
                  Confirm before write actions
                </div>
                <div className="text-xs text-[var(--hub-muted)]">
                  Require tap-to-approve for MCP tools without readOnlyHint
                </div>
              </div>
              <M3Switch
                checked={settings.confirmBeforeWrite}
                ariaLabel="Confirm before write actions"
                onChange={() => updateSettings({ confirmBeforeWrite: !settings.confirmBeforeWrite })}
              />
            </div>

            <div className="space-y-2.5 pt-2 border-t border-[var(--m3-outline)]/65">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div>
                  <div className="text-sm font-medium text-[var(--hub-ink)]">
                    Interactive A2UI Widgets
                  </div>
                  <div className="text-xs text-[var(--hub-muted)]">
                    Smart renders cards, checklists &amp; forms only when structured output helps.
                  </div>
                </div>
                <div
                  role="radiogroup"
                  aria-label="Interactive A2UI widget mode"
                  data-testid="settings-a2ui-mode-group"
                  className="inline-flex rounded-2xl border border-[var(--m3-outline)] bg-[var(--m3-surface)] p-1 gap-1 shrink-0"
                >
                  {(
                    [
                      { id: 'off', label: 'Off' },
                      { id: 'smart', label: 'Smart' },
                      { id: 'always', label: 'Always' },
                    ] as Array<{ id: A2uiMode; label: string }>
                  ).map((opt) => {
                    const currentA2uiMode = resolveA2uiMode(settings);
                    const active = currentA2uiMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        data-testid={`settings-a2ui-${opt.id}`}
                        onClick={() => {
                          triggerHaptic(settings.hapticsEnabled, 'light');
                          updateSettings({
                            a2uiMode: opt.id,
                            a2uiEnabled: opt.id !== 'off',
                          });
                        }}
                        style={
                          active
                            ? {
                                backgroundColor: 'var(--m3-primary-container)',
                                color: 'var(--m3-on-primary-container)',
                              }
                            : undefined
                        }
                        className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold transition-colors ${
                          active ? 'shadow-xs' : 'text-[var(--hub-muted)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-4 min-h-[44px] pt-2 border-t border-[var(--m3-outline)]/65">
              <div>
                <div className="text-sm font-medium text-[var(--hub-ink)]">Max agent loop steps</div>
                <div className="text-xs text-[var(--hub-muted)]">
                  Caps consecutive tool-calling turns (default 10)
                </div>
              </div>
              <input
                type="number"
                min={1}
                max={25}
                aria-label="Max agent loop steps"
                value={settings.maxAgentSteps}
                onChange={(e) =>
                  updateSettings({
                    maxAgentSteps: Math.max(1, Math.min(25, Number(e.target.value) || 10)),
                  })
                }
                className="w-20 min-h-[44px] px-3 rounded-2xl border border-[var(--m3-outline)] bg-[var(--m3-surface)] text-sm text-center tabular-nums font-mono text-[var(--hub-ink)]"
              />
            </div>

            <div className="flex items-center justify-between gap-4 min-h-[44px] pt-2 border-t border-[var(--m3-outline)]/65">
              <div>
                <div className="text-sm font-medium text-[var(--hub-ink)]">
                  Tool output budget (chars)
                </div>
                <div className="text-xs text-[var(--hub-muted)]">
                  Truncates oversized MCP responses before LLM context (1,000–32,000)
                </div>
              </div>
              <input
                type="number"
                min={1000}
                max={32000}
                step={500}
                aria-label="Tool output budget characters"
                value={settings.toolOutputBudgetChars ?? 8000}
                onChange={(e) =>
                  updateSettings({
                    toolOutputBudgetChars: Math.max(
                      1000,
                      Math.min(32000, Number(e.target.value) || 8000)
                    ),
                  })
                }
                className="w-24 min-h-[44px] px-3 rounded-2xl border border-[var(--m3-outline)] bg-[var(--m3-surface)] text-sm text-center tabular-nums font-mono text-[var(--hub-ink)]"
              />
            </div>

            <div className="flex items-center justify-between gap-4 min-h-[44px] pt-2 border-t border-[var(--m3-outline)]/65">
              <div>
                <div className="text-sm font-medium text-[var(--hub-ink)]">Haptic feedback</div>
                <div className="text-xs text-[var(--hub-muted)]">
                  Tactile feedback on supported devices during sends, approvals, and toggles
                </div>
              </div>
              <M3Switch
                checked={settings.hapticsEnabled}
                ariaLabel="Haptic feedback"
                onChange={() => updateSettings({ hapticsEnabled: !settings.hapticsEnabled })}
              />
            </div>

            <div className="flex items-center justify-between gap-4 min-h-[44px] pt-2 border-t border-[var(--m3-outline)]/65">
              <div>
                <div className="text-sm font-medium text-[var(--hub-ink)]">App Lock on open</div>
                <div className="text-xs text-[var(--hub-muted)]">
                  Android BiometricPrompt on mobile / lock gate on web
                </div>
              </div>
              <div className="flex items-center gap-2">
                {settings.biometricLockEnabled && (
                  <button
                    type="button"
                    onClick={lockApp}
                    className="min-h-[38px] px-3 rounded-full border border-[var(--m3-outline)] text-xs font-medium inline-flex items-center gap-1 text-[var(--hub-ink)]"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    Lock
                  </button>
                )}
                <M3Switch
                  checked={settings.biometricLockEnabled}
                  ariaLabel="App Lock on open"
                  onChange={() =>
                    updateSettings({ biometricLockEnabled: !settings.biometricLockEnabled })
                  }
                />
              </div>
            </div>

            {/* Per-Tool Permission Policies */}
            <div className="pt-3 border-t border-[var(--m3-outline)]/65 space-y-2.5">
              <div>
                <div className="text-xs font-semibold text-[var(--hub-ink)]">
                  Per-tool permission policies
                </div>
                <div className="text-[11px] text-[var(--hub-muted)]">
                  Set allow / ask / deny overrides per tool key (e.g. srv_github:github_push_file) and optional argument pattern.
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <input
                  type="text"
                  value={policyToolKey}
                  onChange={(e) => setPolicyToolKey(e.target.value)}
                  placeholder="serverId:toolName or toolName"
                  aria-label="Tool policy key"
                  className="sm:col-span-5 min-h-[40px] px-3 rounded-2xl border border-[var(--m3-outline)] bg-[var(--m3-surface)] text-xs font-mono text-[var(--hub-ink)]"
                />
                <select
                  aria-label="Tool policy level"
                  value={policyLevel}
                  onChange={(e) => setPolicyLevel(e.target.value as ToolPermissionPolicy)}
                  className="sm:col-span-2 min-h-[40px] px-2.5 rounded-2xl border border-[var(--m3-outline)] bg-[var(--m3-surface)] text-xs text-[var(--hub-ink)]"
                >
                  <option value="ask">Ask</option>
                  <option value="allow">Allow</option>
                  <option value="deny">Deny</option>
                </select>
                <input
                  type="text"
                  value={policyArgPattern}
                  onChange={(e) => setPolicyArgPattern(e.target.value)}
                  placeholder="Optional arg pattern (*main*)"
                  aria-label="Tool policy argument pattern"
                  className="sm:col-span-3 min-h-[40px] px-3 rounded-2xl border border-[var(--m3-outline)] bg-[var(--m3-surface)] text-xs font-mono text-[var(--hub-ink)]"
                />
                <button
                  type="button"
                  disabled={!policyToolKey.trim()}
                  onClick={() => {
                    addToolPolicy({
                      qualifiedKey: policyToolKey.trim(),
                      policy: policyLevel,
                      argPattern: policyArgPattern.trim() || undefined,
                    });
                    setPolicyToolKey('');
                    setPolicyArgPattern('');
                  }}
                  style={{
                    backgroundColor: 'var(--m3-primary-container)',
                    color: 'var(--m3-on-primary-container)',
                  }}
                  className="sm:col-span-2 min-h-[40px] px-3 rounded-full text-xs font-semibold disabled:opacity-40"
                >
                  Add Rule
                </button>
              </div>
              {(settings.toolPolicies ?? []).length > 0 && (
                <div className="space-y-1.5">
                  {(settings.toolPolicies ?? []).map((rule, idx) => (
                    <div
                      key={`${rule.qualifiedKey}-${rule.argPattern ?? 'any'}-${idx}`}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-[var(--m3-surface)] border border-[var(--m3-outline)] text-xs"
                    >
                      <div className="min-w-0 flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-[var(--hub-ink)] truncate">
                          {rule.qualifiedKey}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            rule.policy === 'deny'
                              ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                              : rule.policy === 'allow'
                                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                                : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                          }`}
                        >
                          {rule.policy}
                        </span>
                        {rule.argPattern && (
                          <span className="font-mono text-[11px] text-[var(--hub-muted)]">
                            args~{rule.argPattern}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => removeToolPolicy(idx)}
                        aria-label={`Remove policy for ${rule.qualifiedKey}`}
                        className="min-h-[34px] px-2 text-rose-600 dark:text-rose-400 hover:underline inline-flex items-center gap-1 shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {((settings.alwaysAllowedRules ?? []).length > 0 ||
              settings.alwaysAllowedTools.length > 0) && (
              <div className="pt-3 border-t border-[var(--m3-outline)]/65 space-y-2">
                <div className="text-xs font-semibold text-[var(--hub-muted)]">
                  Always-allowed write tools
                </div>
                {(settings.alwaysAllowedRules ?? []).map((rule, idx) => {
                  const remainingMs = rule.expiresAt ? rule.expiresAt - Date.now() : null;
                  const expiryLabel =
                    rule.expiresAt == null
                      ? 'Never expires'
                      : remainingMs && remainingMs > 0
                        ? remainingMs >= 86400000
                          ? `Expires in ${Math.ceil(remainingMs / 86400000)}d`
                          : remainingMs >= 3600000
                            ? `Expires in ${Math.ceil(remainingMs / 3600000)}h`
                            : `Expires in ${Math.max(1, Math.ceil(remainingMs / 60000))}m`
                        : 'Expired';
                  return (
                    <div
                      key={`${rule.qualifiedKey}-${idx}`}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-[var(--m3-surface)] border border-[var(--m3-outline)] text-xs font-mono"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-[var(--hub-ink)]">{rule.qualifiedKey}</div>
                        <div className="text-[11px] text-[var(--hub-muted)] tabular-nums">
                          {expiryLabel}
                          {rule.argPattern ? ` · args~${rule.argPattern}` : ''}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => revokeAlwaysAllowedRule(idx)}
                        aria-label={`Revoke always allow rule for ${rule.qualifiedKey}`}
                        className="min-h-[36px] px-2 text-rose-600 dark:text-rose-400 hover:underline inline-flex items-center gap-1 shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Revoke
                      </button>
                    </div>
                  );
                })}
                {settings.alwaysAllowedTools
                  .filter(
                    (key) => !(settings.alwaysAllowedRules ?? []).some((r) => r.qualifiedKey === key)
                  )
                  .map((key) => (
                    <div
                      key={key}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-[var(--m3-surface)] border border-[var(--m3-outline)] text-xs font-mono"
                    >
                      <span className="truncate text-[var(--hub-ink)]">{key}</span>
                      <button
                        type="button"
                        onClick={() => revokeAlwaysAllowedTool(key)}
                        aria-label={`Revoke always allow for ${key}`}
                        className="min-h-[36px] px-2 text-rose-600 dark:text-rose-400 hover:underline inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Revoke
                      </button>
                    </div>
                  ))}
              </div>
            )}
          </AccordionSection>
        </motion.div>
      </motion.div>
    </div>
  );
}
