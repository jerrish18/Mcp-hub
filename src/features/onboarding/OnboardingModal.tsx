import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  Code2,
  KeyRound,
  Loader2,
  MessageSquare,
  Server,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import { BrandMark } from '../../ui/BrandMark';
import { BottomSheet } from '../../ui/BottomSheet';
import { PROVIDER_INFO } from '../../config/models';
import { CLOUD_PROVIDERS, validateProviderKey } from '../../services/llm/freeRegistry';
import { useHubStore } from '../../store/useHubStore';
import type { CloudProvider, ProviderKeys, ProviderValidationResult } from '../../types';
import { M3_EMPHASIZED_EASE } from '../../utils/motion';

interface OnboardingModalProps {
  onComplete: (navigateTab?: 'chat' | 'connections') => void;
}

type StarterPath = 'chat' | 'coding' | 'mcp';

const STARTER_PATHS: Array<{
  id: StarterPath;
  title: string;
  subtitle: string;
  Icon: typeof MessageSquare;
}> = [
  {
    id: 'chat',
    title: 'General & Study Chat',
    subtitle: 'Fast answers, flashcards, quizzes, and Canvas docs',
    Icon: MessageSquare,
  },
  {
    id: 'coding',
    title: 'Agentic Code Studio',
    subtitle: 'Inspect workspace, plan, build, verify, and review',
    Icon: Code2,
  },
  {
    id: 'mcp',
    title: 'MCP Tool Workflows',
    subtitle: 'Run connected tools with read/write safety approvals',
    Icon: Wrench,
  },
];

export function OnboardingModal({ onComplete }: OnboardingModalProps) {
  const {
    providerKeys,
    setProviderKeys,
    updateSettings,
    enableDemoSandbox,
    servers,
    setActiveModel,
    setChatMode,
    startNewConversation,
  } = useHubStore();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [starterPath, setStarterPath] = useState<StarterPath>('coding');
  const [provider, setProvider] = useState<CloudProvider>('gemini');
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [cfAccountId, setCfAccountId] = useState(providerKeys.cloudflareAccountId ?? '');
  const [testingKey, setTestingKey] = useState(false);
  const [keyTestResult, setKeyTestResult] = useState<ProviderValidationResult | null>(null);

  const applyStarterPath = () => {
    if (starterPath === 'coding') {
      startNewConversation('agent_pro_architect');
      setChatMode('coding');
    } else if (starterPath === 'mcp') {
      startNewConversation('agent_default');
      setChatMode('professional');
    } else {
      startNewConversation('agent_default');
      setChatMode('general');
    }
  };

  const buildKeysPatch = (): Partial<ProviderKeys> => {
    const trimmed = apiKeyInput.trim();
    if (provider === 'kilo') return {};
    if (provider === 'cloudflare') {
      return {
        cloudflare: trimmed,
        ...(cfAccountId.trim() ? { cloudflareAccountId: cfAccountId.trim() } : {}),
      };
    }
    return { [provider]: trimmed };
  };

  const handleTestKey = async () => {
    setTestingKey(true);
    setKeyTestResult(null);
    try {
      const mergedKeys: ProviderKeys = { ...providerKeys, ...buildKeysPatch() };
      const res = await validateProviderKey(provider, mergedKeys);
      setKeyTestResult(res.validation);
    } finally {
      setTestingKey(false);
    }
  };

  const handleSaveKeyAndNext = async () => {
    const trimmed = apiKeyInput.trim();
    if (provider !== 'kilo' && trimmed) {
      await setProviderKeys(buildKeysPatch());
      setActiveModel('cloud-auto');
    } else if (provider === 'kilo') {
      setActiveModel('cloud-auto');
    }
    setStep(2);
  };

  const handleUseDemo = async () => {
    await enableDemoSandbox();
    applyStarterPath();
    onComplete('chat');
  };

  const handleFinish = () => {
    updateSettings({ onboardingCompleted: true });
    applyStarterPath();
    onComplete(starterPath === 'mcp' ? 'connections' : 'chat');
  };

  return (
    <BottomSheet open title="Welcome to MCP Hub" subtitle={`Step ${step} of 3`}>
      <div className="space-y-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <BrandMark />
            <div className="flex items-center gap-1.5" aria-hidden="true">
              {[1, 2, 3].map((idx) => (
                <span
                  key={idx}
                  className={`h-1.5 rounded-full transition-all duration-200 ${
                    step === idx
                      ? 'w-6 bg-[var(--m3-primary)]'
                      : idx < step
                        ? 'w-2.5 bg-[var(--hub-secondary)]'
                        : 'w-2.5 bg-[var(--m3-outline)]'
                  }`}
                />
              ))}
            </div>
          </div>
          <button
            type="button"
            onClick={handleUseDemo}
            className="min-h-[44px] px-3.5 rounded-full text-xs font-semibold text-[var(--hub-muted)] hover:text-[var(--hub-ink)] hover:bg-[var(--m3-surface-container-high)] shrink-0 transition-colors"
          >
            Try Sandbox Demo
          </button>
        </div>

        <AnimatePresence mode="wait">
          {step === 1 && (
            <motion.div
              key="step-1"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={M3_EMPHASIZED_EASE}
              className="space-y-4"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-sm font-semibold text-[var(--hub-ink)]">
                  <KeyRound className="w-4 h-4 text-[var(--m3-primary)]" />
                  <span>Choose a cloud AI provider</span>
                </div>
                <p className="text-xs text-[var(--hub-muted)] leading-relaxed">
                  Kilo Gateway works immediately with zero key on verified free routes. Any personal keys are encrypted locally with AES-GCM.
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {CLOUD_PROVIDERS.map((p) => {
                  const active = provider === p;
                  return (
                    <button
                      key={p}
                      type="button"
                      data-testid={`onboarding-provider-${p}`}
                      onClick={() => {
                        setProvider(p);
                        setKeyTestResult(null);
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
                      className="min-h-[44px] px-2 py-1.5 rounded-2xl border text-xs font-semibold leading-tight text-center text-[var(--hub-ink)] transition-colors"
                    >
                      {PROVIDER_INFO[p].name
                        .replace(' Gateway', '')
                        .replace(' Workers AI', '')
                        .replace(' NIM', '')
                        .replace(' Cloud', '')}
                    </button>
                  );
                })}
              </div>

              {provider === 'kilo' ? (
                <div
                  style={{
                    backgroundColor: 'var(--m3-surface)',
                    borderColor: 'var(--m3-outline)',
                  }}
                  className="rounded-2xl border p-3.5 text-xs text-[var(--hub-ink)] space-y-1"
                >
                  <div className="font-semibold">Kilo Gateway (No API key required)</div>
                  <p className="text-[var(--hub-muted)]">
                    Uses verified zero-cost anonymous routes right out of the box. You can test connectivity below or add personal keys anytime.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <input
                    type="password"
                    value={apiKeyInput}
                    onChange={(e) => {
                      setApiKeyInput(e.target.value);
                      setKeyTestResult(null);
                    }}
                    placeholder={`Paste ${PROVIDER_INFO[provider].name} key (${PROVIDER_INFO[provider].keyHint})`}
                    aria-label="Provider API key"
                    style={{
                      backgroundColor: 'var(--m3-surface)',
                      borderColor: 'var(--m3-outline)',
                    }}
                    className="w-full min-h-[44px] px-3.5 rounded-2xl border text-sm font-mono text-[var(--hub-ink)]"
                  />
                  {provider === 'cloudflare' && (
                    <input
                      type="text"
                      value={cfAccountId}
                      onChange={(e) => setCfAccountId(e.target.value)}
                      placeholder="Cloudflare 32-char Account ID"
                      aria-label="Cloudflare Account ID"
                      style={{
                        backgroundColor: 'var(--m3-surface)',
                        borderColor: 'var(--m3-outline)',
                      }}
                      className="w-full min-h-[44px] px-3.5 rounded-2xl border text-xs font-mono text-[var(--hub-ink)]"
                    />
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <a
                      href={PROVIDER_INFO[provider].signupUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs font-semibold text-[var(--m3-primary)] hover:underline"
                    >
                      Get a {PROVIDER_INFO[provider].name} key →
                    </a>
                    <button
                      type="button"
                      data-testid="onboarding-test-key-btn"
                      disabled={testingKey || !apiKeyInput.trim()}
                      onClick={() => void handleTestKey()}
                      style={{
                        backgroundColor: 'var(--m3-surface)',
                        borderColor: 'var(--m3-outline)',
                      }}
                      className="min-h-[44px] px-3.5 rounded-full border text-xs font-semibold text-[var(--hub-ink)] inline-flex items-center gap-1.5 disabled:opacity-50"
                    >
                      {testingKey && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>{testingKey ? 'Testing…' : 'Test Key'}</span>
                    </button>
                  </div>
                </div>
              )}

              {provider === 'kilo' && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    data-testid="onboarding-test-key-btn"
                    disabled={testingKey}
                    onClick={() => void handleTestKey()}
                    style={{
                      backgroundColor: 'var(--m3-surface)',
                      borderColor: 'var(--m3-outline)',
                    }}
                    className="min-h-[44px] px-4 rounded-full border text-xs font-semibold text-[var(--hub-ink)] inline-flex items-center gap-1.5"
                  >
                    {testingKey && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{testingKey ? 'Testing…' : 'Test Kilo Catalog'}</span>
                  </button>
                </div>
              )}

              {keyTestResult && (
                <div
                  data-testid="onboarding-key-test-result"
                  className={`rounded-2xl border px-3.5 py-2.5 text-xs ${
                    keyTestResult.status === 'valid'
                      ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200'
                      : 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200'
                  }`}
                >
                  <span className="font-semibold">{keyTestResult.badge}:</span> {keyTestResult.detail}
                </div>
              )}

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleUseDemo}
                  className="workspace-secondary flex-1 justify-center"
                >
                  Explore Demo
                </button>
                <button
                  type="button"
                  onClick={handleSaveKeyAndNext}
                  className="hub-btn-primary flex-1"
                >
                  <span>{provider !== 'kilo' && apiKeyInput.trim() ? 'Save & Next' : 'Next'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </motion.div>
          )}

          {step === 2 && (
            <motion.div
              key="step-2"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={M3_EMPHASIZED_EASE}
              className="space-y-4"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-sm font-semibold text-[var(--hub-ink)]">
                  <Server className="w-4 h-4 text-[var(--m3-primary)]" />
                  <span>MCP Tools &amp; Safety Approvals</span>
                </div>
                <p className="text-xs text-[var(--hub-muted)] leading-relaxed">
                  <strong>Workspace Sandbox</strong> is pre-connected so you can try tools right away. Add remote HTTPS servers in Settings → Connections.
                </p>
              </div>

              <div
                style={{
                  backgroundColor: 'var(--m3-surface)',
                  borderColor: 'var(--m3-outline)',
                }}
                className="rounded-2xl border p-3.5 flex items-center justify-between gap-3"
              >
                <div>
                  <div className="text-sm font-semibold text-[var(--hub-ink)]">
                    {servers[0]?.name ?? 'Workspace Sandbox'}
                  </div>
                  <div className="text-xs text-[var(--hub-muted)] font-mono tabular-nums">
                    {servers[0]?.tools.length ?? 4} starter tools ready
                  </div>
                </div>
                <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
              </div>

              <div
                style={{
                  backgroundColor: 'var(--m3-surface)',
                  borderColor: 'var(--m3-outline)',
                }}
                className="rounded-2xl border p-3.5 space-y-1.5 text-xs text-[var(--hub-muted)]"
              >
                <div className="font-semibold text-[var(--hub-ink)] flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-500" />
                  <span>How tool approvals protect your workspace</span>
                </div>
                <p>• <strong>Read-only tools</strong> (search, read file, list issues) run automatically.</p>
                <p>• <strong>Write actions</strong> pause and ask you to Approve once or Always Allow.</p>
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    updateSettings({ onboardingCompleted: true });
                    onComplete('connections');
                  }}
                  className="workspace-secondary flex-1 justify-center"
                >
                  Open Servers Setup
                </button>
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="hub-btn-primary flex-1"
                >
                  <span>Next</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </motion.div>
          )}

          {step === 3 && (
            <motion.div
              key="step-3"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={M3_EMPHASIZED_EASE}
              className="space-y-4"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-sm font-semibold text-[var(--hub-ink)]">
                  <Bot className="w-4 h-4 text-[var(--m3-primary)]" />
                  <span>Pick your starting workflow</span>
                </div>
                <p className="text-xs text-[var(--hub-muted)]">
                  Switch between General, Pro, Study, and Code anytime from the Chat tab.
                </p>
              </div>

              <div className="space-y-2">
                {STARTER_PATHS.map(({ id, title, subtitle, Icon }) => {
                  const selected = starterPath === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      data-testid={`onboarding-path-${id}`}
                      onClick={() => setStarterPath(id)}
                      style={
                        selected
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
                      className="w-full min-h-[56px] p-3.5 rounded-2xl border text-left flex items-center gap-3 text-[var(--hub-ink)] transition-colors"
                    >
                      <span className="hub-medallion w-9 h-9">
                        <Icon className="w-4 h-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold">{title}</div>
                        <div className="text-[11px] opacity-80">{subtitle}</div>
                      </div>
                      {selected && <CheckCircle2 className="w-4 h-4 shrink-0" />}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                data-testid="onboarding-finish-btn"
                onClick={handleFinish}
                className="hub-btn-primary w-full min-h-[48px]"
              >
                Launch Workspace
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </BottomSheet>
  );
}
