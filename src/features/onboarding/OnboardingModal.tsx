import { useState } from 'react';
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
  Workflow,
  Wrench,
} from 'lucide-react';
import { PROVIDER_INFO } from '../../config/models';
import { CLOUD_PROVIDERS, validateProviderKey } from '../../services/llm/freeRegistry';
import { useHubStore } from '../../store/useHubStore';
import type { CloudProvider, ProviderKeys, ProviderValidationResult } from '../../types';

interface OnboardingModalProps {
  onComplete: (navigateTab?: 'chat' | 'servers') => void;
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
    onComplete(starterPath === 'mcp' ? 'servers' : 'chat');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Welcome to MCP Hub"
    >
      <div
        style={{
          backgroundColor: 'var(--m3-surface-container)',
          borderColor: 'var(--m3-outline)',
        }}
        className="w-full max-w-lg rounded-[18px] border p-5 sm:p-6 shadow-2xl space-y-5 my-auto"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="workspace-mark shrink-0"><Workflow aria-hidden="true" /></span>
            <div className="min-w-0">
              <h1 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Welcome to MCP Hub
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                Step {step} of 3 · Guided setup
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleUseDemo}
            className="min-h-[44px] px-3 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
          >
            Try Sandbox Demo
          </button>
        </div>

        {step === 1 && (
          <div className="space-y-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                <KeyRound className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>Choose a cloud AI provider</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Kilo Gateway works immediately with zero key on verified free routes. For any other provider, keys are encrypted locally with AES-GCM (plus optional PBKDF2 passphrase) and sent directly over HTTPS subject to provider free-tier quotas.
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
                    className="min-h-[44px] px-2 py-1.5 rounded-xl border text-xs font-semibold leading-tight text-center transition-colors"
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
                className="rounded-xl border p-3 text-xs text-slate-700 dark:text-slate-200 space-y-1"
              >
                <div className="font-semibold">Kilo Gateway (No API key required)</div>
                <p className="text-slate-500 dark:text-slate-400">
                  Uses verified zero-cost anonymous routes right out of the box. You can still test connectivity below or add personal keys for higher limits anytime.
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
                  className="w-full min-h-[44px] px-3 rounded-xl border text-sm font-mono text-slate-900 dark:text-white"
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
                    className="w-full min-h-[44px] px-3 rounded-xl border text-xs font-mono text-slate-900 dark:text-white"
                  />
                )}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <a
                    href={PROVIDER_INFO[provider].signupUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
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
                    className="min-h-[44px] px-3.5 rounded-xl border text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    {testingKey && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{testingKey ? 'Testing...' : 'Test Key'}</span>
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
                  className="min-h-[44px] px-3.5 rounded-xl border text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5"
                >
                  {testingKey && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{testingKey ? 'Testing...' : 'Test Kilo Catalog'}</span>
                </button>
              </div>
            )}

            {keyTestResult && (
              <div
                data-testid="onboarding-key-test-result"
                className={`rounded-xl border px-3 py-2 text-xs ${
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
                className="flex-1 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Explore Demo
              </button>
              <button
                type="button"
                onClick={handleSaveKeyAndNext}
                style={{
                  backgroundColor: 'var(--m3-primary)',
                  color: 'var(--m3-on-primary)',
                }}
                className="flex-1 min-h-[44px] rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <span>{provider !== 'kilo' && apiKeyInput.trim() ? 'Save & Next' : 'Next'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                <Server className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>MCP Tools & Safety Approvals</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                <strong>Workspace Sandbox</strong> is pre-connected so you can test MCP tools right away. You can add remote HTTPS servers (GitHub, Notion, Linear, Slack, Postgres) anytime in Servers.
              </p>
            </div>

            <div
              style={{
                backgroundColor: 'var(--m3-surface)',
                borderColor: 'var(--m3-outline)',
              }}
              className="rounded-xl border p-3.5 flex items-center justify-between gap-3"
            >
              <div>
                <div className="text-sm font-semibold text-slate-900 dark:text-white">
                  {servers[0]?.name ?? 'Workspace Sandbox'}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  {servers[0]?.tools.length ?? 4} starter tools ready
                </div>
              </div>
              <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            </div>

            <div
              style={{
                backgroundColor: 'var(--m3-surface)',
                borderColor: 'var(--m3-outline)',
              }}
              className="rounded-xl border p-3 space-y-1.5 text-xs text-slate-600 dark:text-slate-300"
            >
              <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>How tool approvals protect your workspace</span>
              </div>
              <p>• <strong>Read-only tools</strong> (search, read file, list issues) run automatically.</p>
              <p>• <strong>Write actions</strong> (create, push, modify, delete) pause and ask you to Approve once or Always Allow.</p>
            </div>

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  updateSettings({ onboardingCompleted: true });
                  onComplete('servers');
                }}
                className="flex-1 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200"
              >
                Open Servers Setup
              </button>
              <button
                type="button"
                onClick={() => setStep(3)}
                style={{
                  backgroundColor: 'var(--m3-primary)',
                  color: 'var(--m3-on-primary)',
                }}
                className="flex-1 min-h-[44px] rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <span>Next</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                <Bot className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>Pick your starting workflow</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                You can switch between Chat, Study, Pro, and Code modes anytime from the top bar.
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
                    className="w-full min-h-[56px] p-3 rounded-xl border text-left flex items-center gap-3 transition-colors"
                  >
                    <Icon className="w-4 h-4 shrink-0" />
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
              style={{
                backgroundColor: 'var(--m3-primary)',
                color: 'var(--m3-on-primary)',
              }}
              className="w-full min-h-[48px] rounded-xl text-sm font-semibold transition-opacity hover:opacity-90"
            >
              Launch Workspace
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
