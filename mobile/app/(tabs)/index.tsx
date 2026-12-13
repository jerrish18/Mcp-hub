import { RunDetails } from '../../ui/RunDetails';
import { approvalChanges } from "@core/utils/approvalDiff";
import { Linking } from "react-native";
import { connectPrompt, tryReview } from '@core/services/mcp/review';
import { redactSecrets } from '@core/utils/redact';
import { BottomSheetModal } from '../../ui/BottomSheetModal';
import { ChatReply } from '../../ui/ChatReply';
import { NewChatHeroMobile } from '../../ui/NewChatHeroMobile';
import { useWorkspaceTheme, workspaceLayout } from '../../ui/workspace';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import {
  ArrowUp,
  Check,
  ChevronDown,
  Cpu,
  Eye,
  FolderCode,
  Globe,
  Mic,
  MicOff,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Server,
  ShieldCheck,
  Sparkles,
  Square,
  Wrench,
} from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { fetch as expoFetch } from 'expo/fetch';
import {
  classifyProviderFailure,
  getAvailableModels,
  getOrchestratorModels,
  getUnavailableCatalogModelsWithDetails,
  preserveCatalogForSameCredentials,
  retainTransientCatalogRoutes,
  syncLiveProviderModels,
  validateAllConfiguredProviderKeys,
} from '@core/services/llm/provider';
import { CATALOG_TTL } from '@core/services/llm/freeRegistry';
import {
  createInitialCodingSession,
  resolveCodingRoleModel,
  reviseCodingPlanPhase,
  runCodingExecutionPhase,
  runCodingPlanPhase,
  supportsCodingRole,
} from '@core/services/llm/codingOrchestrator';
import { WorkspaceVfs } from '@core/services/llm/toolHarness';
import type { NewChatShortcutId } from '@core/utils/chatUiHelpers';
import {
  getConversationDraft,
  getModelCapabilitySummary,
  setConversationDraft,
} from '@core/utils/modelCapabilities';
import { safeErrorMessage } from '@core/utils/redact';
import {
  CODING_ROLE_METADATA,
  getModelById,
  getShortModelName,
  normalizeModelId,
  PROVIDER_INFO,
} from '@core/config/models';
import { runAgentLoop } from '@core/services/llm/agentLoop';
import type { LlmConversationItem } from '@core/services/llm/types';
import { connectAndInspectServer } from '@core/services/mcp/client';
import { BUILT_IN_AGENTS, DEFAULT_SETTINGS } from '@core/store/defaults';
import { loadProviderKeys, loadServerSecrets, saveServerSecrets } from '@core/services/storage/secureStorage';
import type {
  AgentProfile,
  AppSettings,
  ApprovalDecision,
  ChatMessage,
  ChatMode,
  CloudProvider,
  CodeOrchestrationSettings,
  CodingExecutionStyle,
  CodingPlan,
  CodingRole,
  CodingSessionState,
  Conversation,
  EffortLevel,
  KnowledgeSourceMode,
  McpServerConfig,
  ModelConfig,
  ProviderKeys,
  ProviderKeyStatus,
  ProviderValidationResult,
  PendingApproval,
  ToolCallRecord,
} from '@core/types';
import {
  scheduleApprovalNeededNotification,
  scheduleRunCompleteNotification,
} from '../../services/notifications';
import {
  loadMobilePrefs,
  registerMobileFlushHandler,
  saveMobilePrefs,
  subscribeMobilePrefs,
} from '../../services/storage/mobilePrefs';
import { sqliteHistoryDb } from '../../services/storage/sqliteHistory';

interface ExpoSpeechRecognitionLike {
  getPermissionsAsync?: () => Promise<{ granted: boolean }>;
  requestPermissionsAsync?: () => Promise<{ granted: boolean }>;
  addListener?: (
    event: 'result' | 'error' | 'end',
    listener: (ev: { results?: Array<{ transcript?: string }>; error?: string }) => void
  ) => { remove: () => void };
  start: (opts: { lang?: string; interimResults?: boolean; continuous?: boolean }) => void;
  stop: () => void;
}

async function tryLoadSpeechRecognitionModule(): Promise<ExpoSpeechRecognitionLike | null> {
  if (Platform.OS === 'web') return null;
  try {
    const pkgName = 'expo-speech-recognition';
    const mod = (await import(pkgName)) as {
      ExpoSpeechRecognitionModule?: ExpoSpeechRecognitionLike;
      default?: ExpoSpeechRecognitionLike;
    };
    return mod.ExpoSpeechRecognitionModule ?? mod.default ?? null;
  } catch {
    return null;
  }
}

function buildHistoryFromMessages(msgs: ChatMessage[]): LlmConversationItem[] {
  const items: LlmConversationItem[] = [];
  for (const m of msgs) {
    if (m.role === 'user') {
      items.push({ role: 'user', text: m.content });
    } else if (m.role === 'assistant' && m.content.trim()) {
      const toolSummary =
        m.toolCalls && m.toolCalls.length > 0
          ? `\n\n[Executed tools: ${m.toolCalls.map((t) => t.toolName).join(', ')}]`
          : '';
      items.push({ role: 'assistant', text: `${m.content}${toolSummary}` });
    }
  }
  return items;
}

const DEFAULT_ORCHESTRATION: CodeOrchestrationSettings = DEFAULT_SETTINGS.codeOrchestration ?? {
  mode: 'custom',
  roles: { architect: null, coder: null, reviewer: null },
  autoRun: false,
  executionStyle: 'auto',
};

export default function MobileChatScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const dockWorkspace = width >= 960;
  const params = useLocalSearchParams<{ sharedText?: string }>();
  const [agents, setAgents] = useState<AgentProfile[]>(BUILT_IN_AGENTS);
  const [selectedAgentId, setSelectedAgentId] = useState<string>(BUILT_IN_AGENTS[0].id);
  const [servers, setServers] = useState<McpServerConfig[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [effort, setEffort] = useState<EffortLevel>('medium');
  const [chatMode, setChatMode] = useState<ChatMode>('professional');
  const [knowledgeSource, setKnowledgeSource] = useState<KnowledgeSourceMode>('auto');
  const [selectedModelId, setSelectedModelId] = useState<string | undefined>();
  const [codingSession, setCodingSession] = useState<CodingSessionState | undefined>(undefined);
  const [modelPickerOpen, setModelPickerOpen] = useState(false);
  const [toolsSheetOpen, setToolsSheetOpen] = useState(false);
  const [arcKey, setArcKey] = useState('mobile_arc_initial');
  const [rolePickerTarget, setRolePickerTarget] = useState<CodingRole | null>(null);
  const [workspaceOpen, setWorkspaceOpen] = useState(false);
  const [workspaceTab, setWorkspaceTab] = useState<'files' | 'diffs' | 'trace'>('files');
  const [selectedFilePath, setSelectedFilePath] = useState<string | null>(null);
  const [revisionDrafts, setRevisionDrafts] = useState<Record<string, string>>({});
  const [modelQuery, setModelQuery] = useState('');
  const [showUnavailableModels, setShowUnavailableModels] = useState(false);
  const catalogKeys = useRef<ProviderKeys>({});
  const [cloudModels, setCloudModels] = useState<ModelConfig[]>([]);
  const [providerValidation, setProviderValidation] = useState<Partial<Record<CloudProvider, ProviderValidationResult>>>({});
  const [modelFailures, setModelFailures] = useState<Record<string, { status: ProviderKeyStatus; badge: string; detail: string }>>({});
  const [showReasoning, setShowReasoning] = useState<string | null>(null);
  const [draftsByConvId, setDraftsByConvId] = useState<Record<string, string>>({});
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [running, setRunning] = useState(false);
  const [abortCtrl, setAbortCtrl] = useState<AbortController | null>(null);
  const [pendingApproval, setPendingApproval] = useState<Omit<PendingApproval, 'resolve'> | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [voiceHint, setVoiceHint] = useState('');
  const inputRef = useRef<TextInput | null>(null);
  const threadRef = useRef<FlatList<ChatMessage>>(null);
  const followLatest = useRef(true);
  const approvalResolverRef = useRef<((decision: ApprovalDecision) => void) | null>(null);
  const lastSharedRef = useRef<string | null>(null);
  const speechModuleRef = useRef<ExpoSpeechRecognitionLike | null>(null);
  const speechSubsRef = useRef<Array<{ remove: () => void }>>([]);
  const latestMessagesRef = useRef<ChatMessage[]>([]);
  const latestSessionRef = useRef<CodingSessionState | undefined>(undefined);

  latestMessagesRef.current = messages;
  latestSessionRef.current = codingSession;

  const activeConvKey = activeConvId ?? '__new__';
  useEffect(() => {
    if (!activeConvId) return;
    const key = activeConvId;
    void sqliteHistoryDb.getKv<string>('draft:' + key).then(value => {
      if (value) setDraftsByConvId(old => key in old ? old : {...old,[key]:value});
    });
  }, [activeConvId]);
  const input = getConversationDraft(draftsByConvId, activeConvKey);
  const setInput = (nextOrUpdater: string | ((prev: string) => string)) => {
    setDraftsByConvId((prevDrafts) => {
      const current = getConversationDraft(prevDrafts, activeConvKey);
      const next = typeof nextOrUpdater === 'function' ? nextOrUpdater(current) : nextOrUpdater;
      return next ? setConversationDraft(prevDrafts, activeConvKey, next) : {...prevDrafts, [activeConvKey]:""};
    });
  };

  useEffect(() => {
    if (!activeConvId || !(activeConvId in draftsByConvId)) return;
    const timer = setTimeout(()=>void sqliteHistoryDb.setKv('draft:' + activeConvId,redactSecrets(input)),250);
    return () => clearTimeout(timer);
  }, [activeConvId,input,draftsByConvId]);
  const agent = agents.find((a) => a.id === selectedAgentId) ?? agents[0] ?? BUILT_IN_AGENTS[0];
  const model = getModelById(selectedModelId ?? agent.defaultModelId, cloudModels);
  const orchestration: CodeOrchestrationSettings = settings.codeOrchestration ?? DEFAULT_ORCHESTRATION;

  useFocusEffect(useCallback(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = async () => {
      let retrySoon = true;
      try {
        const keys = await loadProviderKeys();
        const [{ models, transientProviders }, { validation, discoveredModels }] = await Promise.all([
          syncLiveProviderModels(keys, expoFetch as unknown as typeof fetch),
          validateAllConfiguredProviderKeys(keys, expoFetch as unknown as typeof fetch),
        ]);
        if (!active) return;
        const previousKeys = catalogKeys.current;
        catalogKeys.current = keys;
        setProviderValidation(validation);
        setCloudModels((previous) => {
          const retained = retainTransientCatalogRoutes(
            models,
            preserveCatalogForSameCredentials(previous, previousKeys, keys),
            transientProviders,
            keys
          );
          const existingIds = new Set(retained.map((m) => normalizeModelId(m.id)));
          const extra = discoveredModels.filter((m) => !existingIds.has(normalizeModelId(m.id)));
          return extra.length ? [...retained, ...extra] : retained;
        });
        retrySoon = transientProviders.length > 0;
      } catch {
        retrySoon = true;
      } finally {
        if (active) timer = setTimeout(() => void refresh(), retrySoon ? 60_000 : CATALOG_TTL - 60_000);
      }
    };
    void refresh();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, []));

  useEffect(() => {
    const incoming = typeof params.sharedText === 'string' ? params.sharedText.trim() : '';
    if (incoming && lastSharedRef.current !== incoming) {
      lastSharedRef.current = incoming;
      setInput((prev) => (prev.trim() ? `${prev.trim()}\n\n${incoming}` : incoming));
    }
  }, [params.sharedText]);

  const persistConvSnapshot = useCallback(
    async (
      nextMessages: ChatMessage[],
      titleSeed?: string,
      mode = chatMode,
      modelId = model.id,
      nextSession: CodingSessionState | undefined = latestSessionRef.current
    ) => {
      const now = Date.now();
      const existing = conversations.find((c) => c.id === activeConvId);
      const convId = activeConvId ?? `conv_${now}`;
      const conv: Conversation = {
        id: convId,
        title:
          existing && existing.title !== 'New Chat'
            ? existing.title
            : (titleSeed?.slice(0, 48) || existing?.title || 'New Chat'),
        agentId: agent.id,
        modelId,
        effort,
        chatMode: mode,
        knowledgeSource,
        studyInstructions: agent.studyInstructions ?? '',
        messages: nextMessages,
        codingSession: nextSession,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      };
      await sqliteHistoryDb.saveConversation(conv);
      setConversations((prev) => [conv, ...prev.filter((c) => c.id !== conv.id)]);
      if (!activeConvId) {
        setActiveConvId(conv.id);
        await saveMobilePrefs({ activeConversationId: conv.id });
      }
    },
    [activeConvId, agent, chatMode, conversations, effort, knowledgeSource, model.id]
  );

  useEffect(() => {
    const unregFlush = registerMobileFlushHandler(async () => {
      if (activeConvId && latestMessagesRef.current.length > 0) {
        await persistConvSnapshot(latestMessagesRef.current);
      }
    });
    return unregFlush;
  }, [activeConvId, persistConvSnapshot]);

  useEffect(() => {
    let mounted = true;
    void (async () => {
      const [prefs, savedConvs] = await Promise.all([
        loadMobilePrefs(),
        sqliteHistoryDb.listConversations(),
      ]);
      if (!mounted) return;

      const hydratedServers = await Promise.all(
        prefs.servers.map(async (srv) => {
          if (srv.enabled && srv.url === 'virtual://mcp-hub-sandbox' && srv.tools.length === 0) {
            try {
              const res = await connectAndInspectServer({ server: srv, secrets: {} });
              return { ...srv, status: 'connected' as const, tools: res.tools, resources: res.resources, prompts: res.prompts };
            } catch {
              return srv;
            }
          }
          return srv;
        })
      );
      if (!mounted) return;

      setAgents(prefs.agents);
      setSelectedAgentId(prefs.selectedAgentId);
      setServers(hydratedServers);
      setSettings(prefs.settings);

      if (savedConvs.length > 0) {
        const chosen =
          savedConvs.find((c) => c.id === prefs.activeConversationId) ?? savedConvs[0];
        setConversations(savedConvs);
        setActiveConvId(chosen.id);
        setMessages(chosen.messages);
        setEffort(chosen.effort);
        setChatMode(chosen.chatMode ?? 'professional');
        setKnowledgeSource(chosen.knowledgeSource ?? 'auto');
        setSelectedModelId(chosen.modelId);
        setCodingSession(chosen.codingSession);
      } else {
        const now = Date.now();
        const initialConv: Conversation = {
          id: `conv_${now}`,
          title: 'New Chat',
          agentId: prefs.selectedAgentId,
          modelId: getModelById(
            (prefs.agents.find((a) => a.id === prefs.selectedAgentId) ?? prefs.agents[0]).defaultModelId
          ).id,
          effort: 'medium',
          chatMode: 'professional',
          knowledgeSource: 'auto',
          studyInstructions: '',
          messages: [],
          createdAt: now,
          updatedAt: now,
        };
        await sqliteHistoryDb.saveConversation(initialConv);
        await saveMobilePrefs({ activeConversationId: initialConv.id });
        if (!mounted) return;
        setConversations([initialConv]);
        setActiveConvId(initialConv.id);
        setMessages([]);
        setCodingSession(undefined);
      }
    })();

    const unsub = subscribeMobilePrefs((prefs) => {
      setAgents(prefs.agents);
      setSelectedAgentId(prefs.selectedAgentId);
      setServers(prefs.servers);
      setSettings(prefs.settings);
    });

    return () => {
      mounted = false;
      unsub();
    };
  }, []);

  useEffect(() => {
    return () => {
      abortCtrl?.abort();
      for (const s of speechSubsRef.current) s.remove();
      speechSubsRef.current = [];
      speechModuleRef.current?.stop();
    };
  }, [abortCtrl]);

  const updateSettingsPersisted = (patch: Partial<AppSettings>) => {
    const nextSettings: AppSettings = { ...settings, ...patch };
    setSettings(nextSettings);
    void saveMobilePrefs({ settings: nextSettings });
  };

  const handleToggleVoice = async () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setVoiceHint('');

    if (isListening && speechModuleRef.current) {
      speechModuleRef.current.stop();
      setIsListening(false);
      return;
    }

    const speechMod = await tryLoadSpeechRecognitionModule();
    if (!speechMod) {
      inputRef.current?.focus();
      setVoiceHint(
        Platform.OS === 'ios'
          ? 'Tap the microphone key on your iOS keyboard to dictate directly.'
          : 'Tap the microphone key on your Android keyboard to dictate directly.'
      );
      return;
    }

    try {
      const currentPerm = speechMod.getPermissionsAsync ? await speechMod.getPermissionsAsync() : { granted: true };
      const granted = currentPerm.granted
        ? true
        : speechMod.requestPermissionsAsync
          ? (await speechMod.requestPermissionsAsync()).granted
          : false;
      if (!granted) {
        setVoiceHint('Microphone permission denied. Enable it in Settings or use your keyboard mic.');
        return;
      }

      for (const s of speechSubsRef.current) s.remove();
      speechSubsRef.current = [];
      const baseText = input.trim();

      if (speechMod.addListener) {
        speechSubsRef.current.push(
          speechMod.addListener('result', (ev) => {
            const transcript = ev.results?.[0]?.transcript?.trim() ?? '';
            if (transcript) {
              setInput(baseText ? `${baseText} ${transcript}` : transcript);
            }
          }),
          speechMod.addListener('error', () => {
            setIsListening(false);
            setVoiceHint('Speech recognition ended. You can also use your keyboard mic.');
          }),
          speechMod.addListener('end', () => {
            setIsListening(false);
          })
        );
      }

      speechModuleRef.current = speechMod;
      setIsListening(true);
      speechMod.start({ lang: 'en-US', interimResults: true, continuous: false });
    } catch {
      setIsListening(false);
      inputRef.current?.focus();
      setVoiceHint('Native STT unavailable on this device build; use your keyboard mic.');
    }
  };

  const handleNewChat = async () => {
    if (running) return;
    const now = Date.now();
    const conv: Conversation = {
      id: `conv_${now}`,
      title: 'New Chat',
      agentId: agent.id,
      modelId: model.id,
      effort,
      chatMode,
      knowledgeSource: 'auto',
      studyInstructions: agent.studyInstructions ?? '',
      messages: [],
      codingSession: chatMode === 'coding' ? createInitialCodingSession() : undefined,
      createdAt: now,
      updatedAt: now,
    };
    await sqliteHistoryDb.saveConversation(conv);
    await saveMobilePrefs({ activeConversationId: conv.id });
    setConversations((prev) => [conv, ...prev]);
    setActiveConvId(conv.id);
    setKnowledgeSource('auto');
    setMessages([]);
    setCodingSession(conv.codingSession);
    setArcKey(`mobile_arc_${conv.id}`);
  };

  const handleSelectHeroShortcut = (shortcutId: NewChatShortcutId) => {
    const nextMode: ChatMode =
      shortcutId === 'chat' ? 'general' : shortcutId === 'code' ? 'coding' : 'professional';
    setChatMode(nextMode);
    void persistConvSnapshot(messages, undefined, nextMode, model.id);
  };

  const handleToggleServerEnabled = async (serverId: string) => {
    const next = servers.map((srv) =>
      srv.id === serverId ? { ...srv, enabled: !srv.enabled } : srv
    );
    setServers(next);
    await saveMobilePrefs({ servers: next });
  };

  const handleCycleAgent = async () => {
    const idx = agents.findIndex((a) => a.id === agent.id);
    const nextAgent = agents[(idx + 1) % agents.length];
    setSelectedAgentId(nextAgent.id);
    await saveMobilePrefs({ selectedAgentId: nextAgent.id });
  };

  const resolveApproval = (decision: ApprovalDecision) => {
    const resolver = approvalResolverRef.current;
    approvalResolverRef.current = null;
    setPendingApproval(null);
    resolver?.(decision);
  };

  const buildOrchestratorCallbacks = (
    assistantId: string,
    getLatestMessages: () => ChatMessage[],
    setLatestMessages: (next: ChatMessage[]) => void
  ) => ({
    onTextDelta: (fullText: string) => {
      const updated = getLatestMessages().map((m) =>
        m.id === assistantId ? { ...m, content: fullText } : m
      );
      setLatestMessages(updated);
      setMessages(updated);
    },
    onReasoningDelta: (reasoning: string) => {
      const updated = getLatestMessages().map((m) =>
        m.id === assistantId ? { ...m, reasoning } : m
      );
      setLatestMessages(updated);
      setMessages(updated);
    },
    onToolCallsUpdated: (calls: ToolCallRecord[]) => {
      const updated = getLatestMessages().map((m) =>
        m.id === assistantId ? { ...m, toolCalls: calls } : m
      );
      setLatestMessages(updated);
      setMessages(updated);
    },
    onCitationsUpdated: () => {},
    onTraceUpdated: () => {},
    onPlanUpdated: (nextPlan: CodingPlan) => {
      const updated = getLatestMessages().map((m) =>
        m.id === assistantId ? { ...m, codingPlan: nextPlan } : m
      );
      setLatestMessages(updated);
      setMessages(updated);
    },
    onSessionUpdated: (nextSess: CodingSessionState) => {
      latestSessionRef.current = nextSess;
      setCodingSession(nextSess);
    },
    onFallbackNotice: () => {},
    requestApproval: (req: Omit<PendingApproval, 'resolve'>) => {
      void scheduleApprovalNeededNotification(req.serverName, req.toolName);
      return new Promise<ApprovalDecision>((resolve) => {
        approvalResolverRef.current = resolve;
        setPendingApproval(req);
      });
    },
    onAlwaysAllowTool: (qualifiedKey: string) => {
      const updatedAllowed = Array.from(new Set([...settings.alwaysAllowedTools, qualifiedKey]));
      updateSettingsPersisted({ alwaysAllowedTools: updatedAllowed });
    },
    getServerSecrets: loadServerSecrets,
    saveServerSecrets,
  });

  const handleRunCodingExecution = async (
    messageId: string,
    planToRun: CodingPlan,
    resumeMode: 'fresh' | 'resume' | 'retry_failed' = 'fresh'
  ) => {
    if (running) return;
    const ctrl = new AbortController();
    setAbortCtrl(ctrl);
    setRunning(true);
    let latestMsgs = latestMessagesRef.current.map((m) =>
      m.id === messageId ? { ...m, isStreaming: true, error: undefined } : m
    );
    setMessages(latestMsgs);
    const setMsgs = (next: ChatMessage[]) => {
      latestMsgs = next;
    };
    let keys: ProviderKeys = {};
    try {
      keys = await loadProviderKeys();
      const baseSession = latestSessionRef.current ?? createInitialCodingSession();
      const execRes = await runCodingExecutionPhase({
        plan: planToRun,
        session: baseSession,
        orchestration,
        activeModelId: model.id,
        effort,
        agent,
        keys,
        dynamicModels: cloudModels,
        manualModelOverrides: settings.manualModelOverrides ?? [],
        providerValidation,
        preferredRoutes: settings.preferredRoutes,
        resumeMode,
        allowLocalTools: Boolean(settings.localModelToolsEnabled),
        servers: servers.filter((s) => s.enabled),
        confirmBeforeWrite: settings.confirmBeforeWrite,
        alwaysAllowedTools: settings.alwaysAllowedTools,
        alwaysAllowedRules: settings.alwaysAllowedRules ?? [],
        toolPolicies: settings.toolPolicies ?? [],
        toolOutputBudgetChars: settings.toolOutputBudgetChars ?? 8000,
        signal: ctrl.signal,
        fetchFn: expoFetch as unknown as typeof fetch,
        callbacks: buildOrchestratorCallbacks(messageId, () => latestMsgs, setMsgs),
      });
      latestSessionRef.current = execRes.session;
      setCodingSession(execRes.session);
      const finalized = latestMsgs.map((m) =>
        m.id === messageId
          ? {
              ...m,
              content: execRes.finalText,
              codingPlan: execRes.plan,
              isStreaming: false,
            }
          : m
      );
      setMessages(finalized);
      await persistConvSnapshot(finalized, undefined, 'coding', model.id, execRes.session);
      void scheduleRunCompleteNotification(execRes.finalText);
    } catch (error) {
      const isAbort = error instanceof DOMException && error.name === 'AbortError';
      const errMsg = safeErrorMessage(error, Object.values(keys).filter((k): k is string => Boolean(k)));
      const finalized = latestMsgs.map((m) => {
        if (m.id !== messageId) return m;
        const pausedPlan = m.codingPlan
          ? { ...m.codingPlan, phase: (isAbort ? 'paused' : 'failed') as CodingPlan['phase'], updatedAt: Date.now() }
          : m.codingPlan;
        return {
          ...m,
          codingPlan: pausedPlan,
          error: isAbort ? undefined : errMsg,
          content: isAbort
            ? (m.content || 'Paused at checkpoint. Tap Resume to continue.')
            : m.content,
          isStreaming: false,
        };
      });
      setMessages(finalized);
      await persistConvSnapshot(finalized, undefined, 'coding', model.id, latestSessionRef.current);
    } finally {
      setRunning(false);
      setAbortCtrl(null);
    }
  };

  const handleRevisePlan = async (messageId: string, feedback: string) => {
    const trimmed = feedback.trim();
    const targetMsg = messages.find((m) => m.id === messageId);
    if (!trimmed || !targetMsg?.codingPlan || running) return;
    setRevisionDrafts((prev) => ({ ...prev, [messageId]: '' }));
    const ctrl = new AbortController();
    setAbortCtrl(ctrl);
    setRunning(true);
    let latestMsgs = messages.map((m) =>
      m.id === messageId ? { ...m, isStreaming: true, error: undefined } : m
    );
    setMessages(latestMsgs);
    const setMsgs = (next: ChatMessage[]) => {
      latestMsgs = next;
    };
    let keys: ProviderKeys = {};
    try {
      keys = await loadProviderKeys();
      const res = await reviseCodingPlanPhase({
        plan: targetMsg.codingPlan,
        feedback: trimmed,
        session: latestSessionRef.current ?? createInitialCodingSession(),
        orchestration,
        activeModelId: model.id,
        effort,
        agent,
        keys,
        dynamicModels: cloudModels,
        manualModelOverrides: settings.manualModelOverrides ?? [],
        providerValidation,
        preferredRoutes: settings.preferredRoutes,
        allowLocalTools: Boolean(settings.localModelToolsEnabled),
        servers: servers.filter((s) => s.enabled),
        confirmBeforeWrite: settings.confirmBeforeWrite,
        alwaysAllowedTools: settings.alwaysAllowedTools,
        alwaysAllowedRules: settings.alwaysAllowedRules ?? [],
        toolPolicies: settings.toolPolicies ?? [],
        toolOutputBudgetChars: settings.toolOutputBudgetChars ?? 8000,
        signal: ctrl.signal,
        fetchFn: expoFetch as unknown as typeof fetch,
        callbacks: buildOrchestratorCallbacks(messageId, () => latestMsgs, setMsgs),
      });
      latestSessionRef.current = res.session;
      setCodingSession(res.session);
      const finalized = latestMsgs.map((m) =>
        m.id === messageId
          ? { ...m, content: res.summaryText, codingPlan: res.plan, isStreaming: false }
          : m
      );
      setMessages(finalized);
      await persistConvSnapshot(finalized, undefined, 'coding', model.id, res.session);
    } catch (error) {
      const errMsg = safeErrorMessage(error, Object.values(keys).filter((k): k is string => Boolean(k)));
      const finalized = latestMsgs.map((m) =>
        m.id === messageId ? { ...m, error: errMsg, isStreaming: false } : m
      );
      setMessages(finalized);
      await persistConvSnapshot(finalized, undefined, 'coding', model.id, latestSessionRef.current);
    } finally {
      setRunning(false);
      setAbortCtrl(null);
    }
  };

  const handleSend = async (retryText?: string) => {
    const trimmed = (retryText ?? input).trim();
    if (!trimmed || running) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (!retryText) setInput('');
    followLatest.current = true;

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      content: trimmed,
      createdAt: Date.now(),
    };
    const assistantId = `a_${Date.now() + 1}`;
    const assistantMsg: ChatMessage = {
      id: assistantId,
      role: 'assistant',
      content: '',
      toolCalls: [],
      createdAt: Date.now(),
      isStreaming: true,
    };

    const historyBeforeSend = [...messages, userMsg];
    let latestMessages = [...historyBeforeSend, assistantMsg];
    setMessages(latestMessages);
    const setMsgs = (next: ChatMessage[]) => {
      latestMessages = next;
    };
    const ctrl = new AbortController();
    setAbortCtrl(ctrl);
    setRunning(true);

    let keys: ProviderKeys = {};
    let chosenModelId = model.id;
    try {
      if (!retryText) await sqliteHistoryDb.setKv('draft:' + activeConvKey,'');
      const review = await tryReview(trimmed,messages,{agent,servers,settings},ctrl.signal);
      if (review) {
        const done = latestMessages.map(m => m.id === assistantId ? {...m,...review,isStreaming:false} : m);
        setMessages(done);
        await persistConvSnapshot(done,trimmed);
        return;
      }
      keys = await loadProviderKeys();
      const manualOverrides = settings.manualModelOverrides ?? [];
      const available = getAvailableModels(keys, cloudModels, manualOverrides, providerValidation);
      const modelId = retryText || selectedModelId === 'cloud-auto' || (chatMode === 'coding' && !selectedModelId)
        ? 'cloud-auto' : available.some((candidate) => candidate.id === model.id) ? model.id
          : selectedModelId && chatMode === 'coding' ? selectedModelId
            : 'cloud-auto';
      chosenModelId = modelId;

      if (chatMode === 'coding') {
        const baseSession = latestSessionRef.current ?? createInitialCodingSession();
        const planRes = await runCodingPlanPhase({
          prompt: trimmed,
          session: baseSession,
          orchestration,
          activeModelId: modelId,
          effort,
          agent,
          keys,
          dynamicModels: cloudModels,
          retry: Boolean(retryText),
          manualModelOverrides: retryText ? [] : manualOverrides,
          providerValidation,
          preferredRoutes: settings.preferredRoutes,
          allowLocalTools: Boolean(settings.localModelToolsEnabled),
          servers: servers.filter((s) => s.enabled),
          confirmBeforeWrite: settings.confirmBeforeWrite,
          alwaysAllowedTools: settings.alwaysAllowedTools,
          alwaysAllowedRules: settings.alwaysAllowedRules ?? [],
          toolPolicies: settings.toolPolicies ?? [],
          toolOutputBudgetChars: settings.toolOutputBudgetChars ?? 8000,
          signal: ctrl.signal,
          fetchFn: expoFetch as unknown as typeof fetch,
          callbacks: buildOrchestratorCallbacks(assistantId, () => latestMessages, setMsgs),
        });
        latestSessionRef.current = planRes.session;
        setCodingSession(planRes.session);
        const shouldAutoExecute =
          planRes.plan.autoRun || planRes.plan.executionStyle === 'fast';
        if (shouldAutoExecute) {
          const execRes = await runCodingExecutionPhase({
            plan: planRes.plan,
            session: planRes.session,
            orchestration,
            activeModelId: modelId,
            effort,
            agent,
            keys,
            dynamicModels: cloudModels,
            retry: Boolean(retryText),
          manualModelOverrides: retryText ? [] : manualOverrides,
            providerValidation,
            preferredRoutes: settings.preferredRoutes,
            resumeMode: 'fresh',
            allowLocalTools: Boolean(settings.localModelToolsEnabled),
            servers: servers.filter((s) => s.enabled),
            confirmBeforeWrite: settings.confirmBeforeWrite,
            alwaysAllowedTools: settings.alwaysAllowedTools,
            alwaysAllowedRules: settings.alwaysAllowedRules ?? [],
            toolPolicies: settings.toolPolicies ?? [],
            toolOutputBudgetChars: settings.toolOutputBudgetChars ?? 8000,
            signal: ctrl.signal,
            fetchFn: expoFetch as unknown as typeof fetch,
            callbacks: buildOrchestratorCallbacks(assistantId, () => latestMessages, setMsgs),
          });
          latestSessionRef.current = execRes.session;
          setCodingSession(execRes.session);
          const finalized = latestMessages.map((m) =>
            m.id === assistantId
              ? { ...m, content: execRes.finalText, codingPlan: execRes.plan, isStreaming: false }
              : m
          );
          setMessages(finalized);
          await persistConvSnapshot(finalized, trimmed, 'coding', modelId, execRes.session);
          void scheduleRunCompleteNotification(execRes.finalText);
        } else {
          const finalized = latestMessages.map((m) =>
            m.id === assistantId
              ? { ...m, content: planRes.summaryText, codingPlan: planRes.plan, isStreaming: false }
              : m
          );
          setMessages(finalized);
          await persistConvSnapshot(finalized, trimmed, 'coding', modelId, planRes.session);
        }
      } else {
        const res = await runAgentLoop({
          agent,
          modelId,
          chatMode,
          dynamicModels: cloudModels,
          retry: Boolean(retryText),
          manualModelOverrides: retryText ? [] : manualOverrides,
          preferredRoutes: settings.preferredRoutes,
          allowLocalTools: Boolean(settings.localModelToolsEnabled),
          fetchFn: expoFetch as unknown as typeof fetch,
          effort,
          keys,
          servers: servers.filter((s) => s.enabled),
          history: buildHistoryFromMessages(historyBeforeSend),
          a2uiMode: settings.a2uiMode,
          maxSteps: settings.maxAgentSteps,
          confirmBeforeWrite: settings.confirmBeforeWrite,
          alwaysAllowedTools: settings.alwaysAllowedTools,
          toolPolicies: settings.toolPolicies,
          signal: ctrl.signal,
          callbacks: {
            onTextDelta: (fullText) => {
              latestMessages = latestMessages.map((m) =>
                m.id === assistantId ? { ...m, content: fullText } : m
              );
              setMessages(latestMessages);
            },
            onReasoningDelta: (reasoning) => {
              latestMessages = latestMessages.map((m) =>
                m.id === assistantId ? { ...m, reasoning } : m
              );
              setMessages(latestMessages);
            },
            onToolCallsUpdated: (calls: ToolCallRecord[]) => {
              latestMessages = latestMessages.map((m) =>
                m.id === assistantId ? { ...m, toolCalls: calls } : m
              );
              setMessages(latestMessages);
            },
            onTraceUpdated: (trace) => {
              latestMessages = latestMessages.map(m=>m.id===assistantId ? {...m,runTrace:trace} : m);
              setMessages(latestMessages);
            },
            onFallbackNotice: () => {},
            requestApproval: (req) => {
              void scheduleApprovalNeededNotification(req.serverName, req.toolName);
              return new Promise<ApprovalDecision>((resolve) => {
                approvalResolverRef.current = resolve;
                setPendingApproval(req);
              });
            },
            onAlwaysAllowTool: (qualifiedKey) => {
              const updatedAllowed = Array.from(
                new Set([...settings.alwaysAllowedTools, qualifiedKey])
              );
              updateSettingsPersisted({ alwaysAllowedTools: updatedAllowed });
            },
            getServerSecrets: loadServerSecrets,
            saveServerSecrets,
          },
        });

        const finalized = latestMessages.map((m) =>
          m.id === assistantId
            ? {
                ...m,
                content: res.finalText,
                runTrace: res.runTrace,
                reasoning: res.finalReasoning,
                modelId: res.usedModelId,
                isStreaming: false,
              }
            : m
        );
        setMessages(finalized);
        await persistConvSnapshot(finalized, trimmed);
        void scheduleRunCompleteNotification(res.finalText);
      }
    } catch (error) {
      const isAbort = error instanceof DOMException && error.name === 'AbortError';
      if (!isAbort) {
        const classified = classifyProviderFailure(error);
        setModelFailures((prev) => ({
          ...prev,
          [normalizeModelId(chosenModelId)]: {
            status: classified.status,
            badge: classified.badge,
            detail: classified.detail,
          },
        }));
      }
      const message = safeErrorMessage(error, Object.values(keys).filter((key): key is string => Boolean(key)));
      const finalized = latestMessages.map((m) =>
        m.id === assistantId
          ? {
              ...m,
              codingPlan: m.codingPlan
                ? { ...m.codingPlan, phase: (isAbort ? 'paused' : 'failed') as CodingPlan['phase'], updatedAt: Date.now() }
                : m.codingPlan,
              error: isAbort ? undefined : m.content ? 'Incomplete reply · ' + message : message,
              content: isAbort && chatMode === 'coding' ? (m.content || 'Paused at checkpoint.') : m.content,
              isStreaming: false,
            }
          : m
      );
      setMessages(finalized);
      await persistConvSnapshot(finalized, trimmed);
    } finally {
      setRunning(false);
      setAbortCtrl(null);
    }
  };

  const toggleMobileManualOverride = (targetModelId: string) => {
    const normalized = normalizeModelId(targetModelId);
    const current = settings.manualModelOverrides ?? [];
    const exists = current.some((id) => id === targetModelId || normalizeModelId(id) === normalized);
    const nextOverrides = exists
      ? current.filter((id) => id !== targetModelId && normalizeModelId(id) !== normalized)
      : [...current, normalized];
    updateSettingsPersisted({ manualModelOverrides: nextOverrides });
    setModelFailures((prev) => {
      const copy = { ...prev };
      delete copy[targetModelId];
      delete copy[normalized];
      return copy;
    });
  };

  const handleSelectPreferredRoute = (targetModelId: string, provider: CloudProvider | null) => {
    const normalized = normalizeModelId(targetModelId);
    const nextRoutes = { ...(settings.preferredRoutes ?? {}) };
    if (provider) {
      nextRoutes[normalized] = provider;
    } else {
      delete nextRoutes[normalized];
    }
    updateSettingsPersisted({ preferredRoutes: nextRoutes });
  };

  const handleWorkspaceAction = async (
    action: (vfs: WorkspaceVfs) => boolean
  ) => {
    if (!codingSession) return;
    const vfs = new WorkspaceVfs({
      files: codingSession.files,
      diffs: codingSession.diffs,
      checkpoints: codingSession.checkpoints,
    });
    if (!action(vfs)) return;
    const nextSession: CodingSessionState = {
      ...codingSession,
      files: vfs.getFilesSnapshot(),
      diffs: vfs.getDiffsSnapshot(),
      checkpoints: vfs.getCheckpointsSnapshot(),
    };
    latestSessionRef.current = nextSession;
    setCodingSession(nextSession);
    await persistConvSnapshot(messages, undefined, chatMode, model.id, nextSession);
  };

  const pickerModels = getAvailableModels(
    catalogKeys.current,
    cloudModels,
    settings.manualModelOverrides ?? [],
    providerValidation
  );
  const orchestratorModels = getOrchestratorModels({
    keys: catalogKeys.current,
    dynamicModels: cloudModels,
    manualModelOverrides: settings.manualModelOverrides ?? [],
    providerValidation,
  });
  const unavailableModels = getUnavailableCatalogModelsWithDetails(
    pickerModels,
    catalogKeys.current,
    cloudModels,
    providerValidation,
    modelFailures
  );
  const theme = useWorkspaceTheme(Boolean(settings.oledDark));
  const isDark = theme.dark;
  const query = modelQuery.trim().toLowerCase();
  const matchesModel = (entry: ModelConfig) => !query || [
    entry.label, entry.id, ...(entry.id === 'cloud-auto' ? [] : [PROVIDER_INFO[entry.provider].name]),
    ...(entry.routes ?? []).map(route => PROVIDER_INFO[route.provider].name),
  ].some(value => value.toLowerCase().includes(query));
  const visibleModels = (rolePickerTarget
    ? orchestratorModels.filter(entry => entry.id !== 'cloud-auto')
    : [...(pickerModels.some(entry => entry.routes?.length) ? [getModelById('cloud-auto')] : []), ...pickerModels])
    .filter(matchesModel);
  const visibleUnavailable = unavailableModels.filter(entry => matchesModel(entry.model));

  const vfsFiles = Object.values(codingSession?.files ?? {}).sort((a, b) => a.path.localeCompare(b.path));
  const vfsActiveFileCount = vfsFiles.filter((f) => f.status !== 'deleted').length;
  const vfsDiffs = Object.values(codingSession?.diffs ?? {}).sort((a, b) => a.path.localeCompare(b.path));
  const vfsPendingDiffCount = vfsDiffs.filter((d) => d.status === 'pending').length;
  const vfsCheckpoints = [...(codingSession?.checkpoints ?? [])].reverse();
  const vfsTraces = [...(codingSession?.toolTrace ?? [])].reverse();
  const activePreviewFile =
    vfsFiles.find((f) => f.path === selectedFilePath) ??
    vfsFiles.find((f) => f.status !== 'deleted') ??
    vfsFiles[0] ??
    null;

  const activePickerModelId = rolePickerTarget
    ? resolveCodingRoleModel(rolePickerTarget, orchestration, orchestratorModels, model.id).model.id
    : model.id;
  const connectedServerCount = servers.filter((s) => s.enabled && s.status === 'connected').length;
  const activeToolsCount =
    chatMode === 'professional' || chatMode === 'coding'
      ? servers
          .filter((s) => s.enabled && s.status === 'connected')
          .reduce((sum, s) => sum + s.tools.filter((t) => !s.disabledTools?.includes(t.name)).length, 0)
      : 0;

  const workspaceDetails = workspaceOpen && (
    <View style={{ flex: 1, minWidth: 0 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, borderBottomWidth: 1, borderBottomColor: theme.border }}>
        <Text accessibilityRole="header" style={{ color: theme.text, fontSize: 18, fontWeight: '700', flex: 1 }}>Code workspace</Text>
        <Pressable accessibilityRole="button" onPress={() => setWorkspaceOpen(false)} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 }}>
          <Text style={{ color: theme.text, fontWeight: '600' }}>Close</Text>
        </Pressable>
      </View>
      <View style={{ flexDirection: 'row', gap: 6, padding: 12, borderBottomWidth: 1, borderBottomColor: theme.border }}>
        {([
          { id: 'files', label: `Files (${vfsActiveFileCount})` },
          { id: 'diffs', label: `Diffs & Undo (${vfsDiffs.length})` },
          { id: 'trace', label: `Trace (${vfsTraces.length})` },
        ] as const).map((t) => (
          <Pressable
            key={t.id}
            accessibilityRole="button"
            accessibilityState={{ selected: workspaceTab === t.id }}
            onPress={() => setWorkspaceTab(t.id)}
            style={{
              flex: 1,
              minHeight: 44,
              justifyContent: 'center',
              alignItems: 'center',
              borderRadius: 10,
              backgroundColor: workspaceTab === t.id ? theme.accentSurface : theme.mutedPanel,
            }}
          >
            <Text style={{ color: workspaceTab === t.id ? theme.onAccentSurface : theme.text, fontSize: 12, fontWeight: '700' }}>
              {t.label}
            </Text>
          </Pressable>
        ))}
      </View>

      <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
        {workspaceTab === 'files' && (
          vfsFiles.length === 0 ? (
            <Text style={{ color: theme.muted, textAlign: 'center', paddingVertical: 24 }}>
              No workspace files yet. Run a coding task to inspect or edit files.
            </Text>
          ) : (
            <>
              {vfsFiles.map((f) => (
                <Pressable
                  key={f.path}
                  onPress={() => setSelectedFilePath(f.path)}
                  style={{
                    minHeight: 44,
                    padding: 12,
                    borderRadius: 10,
                    borderWidth: 1,
                    borderColor: activePreviewFile?.path === f.path ? theme.accent : theme.border,
                    backgroundColor: theme.panel,
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                  }}
                >
                  <Text style={{ color: theme.text, fontWeight: '600', flex: 1 }}>{f.path}</Text>
                  <Text style={{ color: theme.muted, fontSize: 12 }}>{f.status}</Text>
                </Pressable>
              ))}
              {activePreviewFile && (
                <View style={{ padding: 12, borderRadius: 12, backgroundColor: theme.panel, borderWidth: 1, borderColor: theme.border, gap: 6 }}>
                  <Text style={{ color: theme.text, fontWeight: '700', fontSize: 12 }}>{activePreviewFile.path}</Text>
                  <Text style={{ color: theme.text, fontSize: 11, fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace' }}>
                    {activePreviewFile.content || '// Empty'}
                  </Text>
                </View>
              )}
            </>
          )
        )}

        {workspaceTab === 'diffs' && (
          <>
            {vfsCheckpoints.length > 0 && (
              <View style={{ gap: 8 }}>
                <Text style={{ color: theme.text, fontWeight: '700' }}>Checkpoints</Text>
                {vfsCheckpoints.map((cp) => (
                  <View
                    key={cp.id}
                    style={{
                      padding: 12,
                      borderRadius: 12,
                      backgroundColor: theme.panel,
                      borderWidth: 1,
                      borderColor: theme.border,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                    }}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: theme.text, fontWeight: '600' }}>{cp.label}</Text>
                      <Text style={{ color: theme.muted, fontSize: 11 }}>{Object.keys(cp.files).length} files</Text>
                    </View>
                    <Pressable
                      disabled={running}
                      onPress={() => void handleWorkspaceAction((vfs) => vfs.revertCheckpoint(cp.id))}
                      style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 10, backgroundColor: theme.mutedPanel }}
                    >
                      <Text style={{ color: theme.text, fontWeight: '600', fontSize: 12 }}>Undo</Text>
                    </Pressable>
                  </View>
                ))}
              </View>
            )}

            {vfsDiffs.length === 0 ? (
              <Text style={{ color: theme.muted, textAlign: 'center', paddingVertical: 24 }}>No pending diffs.</Text>
            ) : (
              vfsDiffs.map((d) => (
                <View
                  key={d.path}
                  style={{ padding: 12, borderRadius: 12, backgroundColor: theme.panel, borderWidth: 1, borderColor: theme.border, gap: 8 }}
                >
                  <Text style={{ color: theme.text, fontWeight: '700' }}>{d.path} · {d.status}</Text>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <Pressable
                      disabled={running || d.status === 'accepted'}
                      onPress={() => void handleWorkspaceAction((vfs) => vfs.acceptDiff(d.path))}
                      style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 10, backgroundColor: '#059669' }}
                    >
                      <Text style={{ color: '#FFFFFF', fontWeight: '600' }}>Accept</Text>
                    </Pressable>
                    <Pressable
                      disabled={running}
                      onPress={() => void handleWorkspaceAction((vfs) => vfs.rejectDiff(d.path))}
                      style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 10, backgroundColor: '#DC2626' }}
                    >
                      <Text style={{ color: '#FFFFFF', fontWeight: '600' }}>Reject</Text>
                    </Pressable>
                  </View>
                </View>
              ))
            )}
          </>
        )}

        {workspaceTab === 'trace' && (
          vfsTraces.length === 0 ? (
            <Text style={{ color: theme.muted, textAlign: 'center', paddingVertical: 24 }}>No tool traces yet.</Text>
          ) : (
            vfsTraces.map((tr) => (
              <View key={tr.id} style={{ padding: 12, borderRadius: 12, backgroundColor: theme.panel, borderWidth: 1, borderColor: theme.border, gap: 4 }}>
                <Text style={{ color: theme.text, fontWeight: '700', fontSize: 12 }}>
                  {tr.resolvedToolName} · {tr.validationStatus} · {tr.durationMs}ms
                </Text>
                <Text style={{ color: tr.isError ? theme.danger : theme.muted, fontSize: 11 }}>
                  {tr.outputPreview}
                </Text>
              </View>
            ))
          )
        )}
      </ScrollView>
    </View>
  );

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: theme.background }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 8, gap: 8,
        borderBottomWidth: 1, borderBottomColor: theme.border, backgroundColor: theme.chrome, flexWrap: 'wrap' }}>
        <Pressable accessibilityRole="button" accessibilityLabel={`Agent ${agent.name}, switch agent`}
          onPress={() => void handleCycleAgent()} style={{ minHeight: 46, flex: 1, minWidth: 115, flexDirection: 'row',
            alignItems: 'center', gap: 7, paddingHorizontal: 10, borderRadius: 10, backgroundColor: theme.mutedPanel }}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: theme.muted, fontSize: 11 }}>Chat agent</Text>
            <Text numberOfLines={2} style={{ color: theme.text, fontWeight: '700' }}>{agent.name}</Text>
          </View>
          <ChevronDown color={theme.muted} size={15} />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={`Reasoning effort: ${effort}, tap to cycle`} onPress={() => {
          const next: Record<EffortLevel, EffortLevel> = { low: 'medium', medium: 'high', high: 'low' };
          setEffort((value) => next[value]);
        }} style={{ minHeight: 46, justifyContent: 'center', paddingHorizontal: 10, borderRadius: 10,
          backgroundColor: theme.mutedPanel }}>
          <Text style={{ color: theme.text, fontWeight: '600', textTransform: 'capitalize' }}>{effort}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Coding mode"
          accessibilityState={{ selected: chatMode === 'coding', disabled: running }}
          disabled={running}
          onPress={() => {
            const next = chatMode === 'coding' ? (agent.defaultChatMode === 'coding' ? 'professional' : agent.defaultChatMode ?? 'professional') : 'coding';
            const nextModelId = next === 'coding' ? 'cloud-auto' : agent.defaultModelId;
            setChatMode(next);
            setSelectedModelId(nextModelId);
            void persistConvSnapshot(messages, undefined, next, nextModelId);
          }}
          style={{ minHeight: 46, justifyContent: 'center', paddingHorizontal: 10, borderRadius: 10,
            backgroundColor: chatMode === 'coding' ? theme.accentSurface : theme.mutedPanel }}>
          <Text style={{ color: chatMode === 'coding' ? theme.onAccentSurface : theme.text, fontWeight: '600' }}>Code</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="New chat" onPress={() => void handleNewChat()}
          style={{ minHeight: 46, minWidth: 46, alignItems: 'center', justifyContent: 'center',
            borderRadius: 10, backgroundColor: theme.accentSurface }}>
          <Plus color={theme.onAccentSurface} size={20} />
        </Pressable>
      </View>

      <Pressable accessibilityRole="button" accessibilityLabel="Choose model" disabled={running}
        onPress={() => {
          setRolePickerTarget(null);
          setModelQuery('');
          setModelPickerOpen(true);
        }}
        style={{ minHeight: 44, paddingHorizontal: 14, backgroundColor: theme.panel, borderBottomWidth: 1,
          borderBottomColor: theme.border, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Cpu size={17} color={theme.accent} />
        <View style={{ flex: 1, paddingVertical: 5 }}>
          <Text style={{ color: theme.text, fontWeight: '600' }} numberOfLines={2}>{model.label}</Text>
          {model.id !== 'cloud-auto' && (
            <Text style={{ color: theme.muted, fontSize: 12 }} numberOfLines={1}>
              {PROVIDER_INFO[model.provider].name}
            </Text>
          )}
        </View>
        <ChevronDown color={theme.muted} size={16} />
      </Pressable>

      {/* Code Mode Orchestration Controls */}
      {chatMode === 'coding' && (
        <View style={{ backgroundColor: theme.panel, borderBottomWidth: 1, borderBottomColor: theme.border, paddingHorizontal: 12, paddingVertical: 8, gap: 8 }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, alignItems: 'center' }}>
            {(['auto', 'fast', 'plan'] as CodingExecutionStyle[]).map((styleOption) => {
              const active = (orchestration.executionStyle ?? 'auto') === styleOption;
              return (
                <Pressable
                  key={styleOption}
                  accessibilityRole="button"
                  onPress={() =>
                    updateSettingsPersisted({
                      codeOrchestration: { ...orchestration, executionStyle: styleOption },
                    })
                  }
                  style={{
                    minHeight: 44,
                    justifyContent: 'center',
                    paddingHorizontal: 12,
                    borderRadius: 10,
                    backgroundColor: active ? theme.accentSurface : theme.mutedPanel,
                  }}
                >
                  <Text style={{ color: active ? theme.onAccentSurface : theme.text, fontSize: 12, fontWeight: '700', textTransform: 'capitalize' }}>
                    {styleOption}
                  </Text>
                </Pressable>
              );
            })}
            <Pressable
              accessibilityRole="button"
              onPress={() =>
                updateSettingsPersisted({
                  codeOrchestration: { ...orchestration, autoRun: !orchestration.autoRun },
                })
              }
              style={{
                minHeight: 44,
                justifyContent: 'center',
                paddingHorizontal: 12,
                borderRadius: 10,
                backgroundColor: orchestration.autoRun ? theme.accentSurface : theme.mutedPanel,
              }}
            >
              <Text style={{ color: orchestration.autoRun ? theme.onAccentSurface : theme.text, fontSize: 12, fontWeight: '600' }}>
                Auto-Run: {orchestration.autoRun ? 'On' : 'Off'}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => setWorkspaceOpen(true)}
              style={{
                minHeight: 44,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                paddingHorizontal: 12,
                borderRadius: 10,
                borderWidth: 1,
                borderColor: theme.border,
                backgroundColor: theme.background,
              }}
            >
              <FolderCode color={theme.text} size={15} />
              <Text style={{ color: theme.text, fontSize: 12, fontWeight: '600' }}>
                Files {vfsActiveFileCount} · {vfsPendingDiffCount}d
              </Text>
            </Pressable>
          </ScrollView>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            {(['architect', 'coder', 'reviewer'] as CodingRole[]).map((role) => {
              const resolved = resolveCodingRoleModel(role, orchestration, orchestratorModels, model.id);
              return (
                <Pressable
                  key={role}
                  accessibilityRole="button"
                  disabled={running}
                  onPress={() => {
                    setRolePickerTarget(role);
                    setModelQuery('');
                    setModelPickerOpen(true);
                  }}
                  style={{
                    minHeight: 44,
                    justifyContent: 'center',
                    paddingHorizontal: 10,
                    borderRadius: 10,
                    borderWidth: 1,
                    borderColor: theme.border,
                    backgroundColor: theme.background,
                  }}
                >
                  <Text style={{ color: theme.muted, fontSize: 10, fontWeight: '700', textTransform: 'uppercase' }}>
                    {CODING_ROLE_METADATA[role].label}
                  </Text>
                  <Text style={{ color: theme.text, fontSize: 12, fontWeight: '600' }}>
                    {getShortModelName(resolved.model)}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      )}

      {/* Model & Route Picker Bottom Sheet */}
      <BottomSheetModal
        visible={modelPickerOpen && !pendingApproval}
        onClose={() => {
          setModelPickerOpen(false);
          setRolePickerTarget(null);
        }}
        title={rolePickerTarget ? `Choose ${CODING_ROLE_METADATA[rolePickerTarget].label} Model` : 'Choose AI Model'}
        subtitle="Verified capabilities and availability status"
      >
        <View style={{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: 8, gap: 8 }}>
          <TextInput
            value={modelQuery}
            onChangeText={setModelQuery}
            autoCorrect={false}
            placeholder="Search models or providers"
            accessibilityLabel="Search models"
            autoCapitalize="none"
            clearButtonMode="while-editing"
            placeholderTextColor={theme.muted}
            style={{
              minHeight: 44,
              color: theme.text,
              borderWidth: 1,
              borderColor: theme.controlBorder,
              backgroundColor: theme.background,
              paddingHorizontal: 12,
              borderRadius: 12,
            }}
          />
          <Text accessibilityLiveRegion="polite" style={{color:theme.muted,fontSize:12}}>
            {query ? visibleModels.length + ' available matches' : 'Current · ' + getShortModelName(model)}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setModelPickerOpen(false);
              setRolePickerTarget(null);
              router.navigate({ pathname: '/(tabs)/settings', params: { section: 'providers' } });
            }}
            style={{
              minHeight: 44,
              alignSelf: 'flex-start',
              justifyContent: 'center',
              paddingHorizontal: 12,
              borderRadius: 12,
              backgroundColor: theme.mutedPanel,
            }}
          >
            <Text style={{ color: theme.text, fontWeight: '600', fontSize: 12 }}>Provider settings</Text>
          </Pressable>
        </View>
        <FlatList
          keyboardShouldPersistTaps="handled"
          style={{ maxHeight: 460 }}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 16, gap: 10 }}
          data={visibleModels}
          ListEmptyComponent={
            <Text style={{ color: theme.muted, padding: 8 }}>No available models match this search.</Text>
          }
          ListHeaderComponent={
            rolePickerTarget ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  updateSettingsPersisted({
                    codeOrchestration: {
                      ...orchestration,
                      mode: 'custom',
                      roles: { ...orchestration.roles, [rolePickerTarget]: null },
                    },
                  });
                  setModelPickerOpen(false);
                  setRolePickerTarget(null);
                }}
                style={{
                  minHeight: 44,
                  padding: 12,
                  borderRadius: 12,
                  backgroundColor: theme.background,
                  borderWidth: 1,
                  borderColor: !orchestration.roles[rolePickerTarget] ? theme.accent : theme.border,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <Text style={{ color: theme.text, fontWeight: '600' }}>
                  Automatic {CODING_ROLE_METADATA[rolePickerTarget].label} model
                </Text>
                {!orchestration.roles[rolePickerTarget] && <Check size={16} color={theme.accent} />}
              </Pressable>
            ) : null
          }
          ListFooterComponent={
            visibleUnavailable.length ? (
              <View style={{ paddingVertical: 8, gap: 8 }}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded: showUnavailableModels }}
                  onPress={() => setShowUnavailableModels((value) => !value)}
                  style={{ minHeight: 44, justifyContent: 'center' }}
                >
                  <Text style={{ color: theme.text, fontWeight: '600' }}>
                    Unavailable / Unverified models ({visibleUnavailable.length})
                  </Text>
                </Pressable>
                {showUnavailableModels && (
                  <View style={{ gap: 8 }}>
                    <Text style={{ color: theme.muted, fontSize: 12 }}>
                      Models with valid API keys can be enabled manually below.
                    </Text>
                    {visibleUnavailable.map((entry) => (
                      <View
                        key={entry.model.id}
                        style={{
                          padding: 12,
                          borderRadius: 12,
                          backgroundColor: theme.background,
                          borderWidth: 1,
                          borderColor: theme.border,
                          gap: 6,
                        }}
                      >
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                          <Text style={{ color: theme.text, fontWeight: '600', flex: 1 }}>
                            {entry.model.label}
                          </Text>
                          <Text
                            style={{
                              color: entry.status === 'invalid_key' ? theme.danger : theme.warning,
                              fontSize: 11,
                              fontWeight: '700',
                            }}
                          >
                            {entry.badge}
                          </Text>
                        </View>
                        <Text style={{ color: theme.muted, fontSize: 12 }}>{entry.detail}</Text>
                        {entry.canOverride && (
                          <Pressable
                            accessibilityRole="button"
                            onPress={() => toggleMobileManualOverride(entry.model.id)}
                            style={{
                              minHeight: 44,
                              paddingHorizontal: 12,
                              borderRadius: 10,
                              backgroundColor: theme.accentSurface,
                              justifyContent: 'center',
                              alignItems: 'center',
                              alignSelf: 'flex-start',
                            }}
                          >
                            <Text style={{ color: theme.onAccentSurface, fontWeight: '600', fontSize: 12 }}>
                              Enable Model
                            </Text>
                          </Pressable>
                        )}
                      </View>
                    ))}
                  </View>
                )}
              </View>
            ) : null
          }
          keyExtractor={(entry) => entry.id}
          renderItem={({ item }) => {
            const summary = getModelCapabilitySummary({
              model: item,
              preferredRoutes: settings.preferredRoutes ?? {},
              providerValidation,
              modelFailures,
              manualModelOverrides: settings.manualModelOverrides ?? [],
              providerKeys: catalogKeys.current,
            });
            const incompatible = Boolean(rolePickerTarget && !supportsCodingRole(item, rolePickerTarget));
            const isSelected = normalizeModelId(item.id) === normalizeModelId(activePickerModelId);
            const toneColor =
              summary.availabilityTone === 'valid'
                ? theme.success
                : summary.availabilityTone === 'danger'
                  ? theme.danger
                  : summary.availabilityTone === 'warning'
                    ? theme.warning
                    : theme.muted;

            return (
              <View
                style={{
                  padding: 12,
                  borderRadius: 14,
                  backgroundColor: isSelected ? theme.accentSurface : theme.background,
                  borderWidth: isSelected ? 1.5 : 1,
                  borderColor: isSelected ? theme.accent : theme.border,
                  gap: 8,
                  opacity: incompatible ? 0.6 : 1,
                }}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                  disabled={incompatible}
                  onPress={() => {
                    if (rolePickerTarget) {
                      updateSettingsPersisted({
                        codeOrchestration: {
                          ...orchestration,
                          mode: 'custom',
                          roles: { ...orchestration.roles, [rolePickerTarget]: item.id },
                        },
                      });
                    } else {
                      setSelectedModelId(item.id);
                      void persistConvSnapshot(messages, undefined, chatMode, item.id);
                    }
                    setModelPickerOpen(false);
                    setRolePickerTarget(null);
                  }}
                  style={{ minHeight: 44, justifyContent: 'center', gap: 5 }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <Text style={{ color: theme.text, fontWeight: '700', flex: 1 }}>
                      {getShortModelName(item)}
                    </Text>
                    <Text style={{ color: toneColor, fontSize: 11, fontWeight: '700' }}>
                      {summary.availabilityLabel}
                    </Text>
                    {isSelected && (
                      <View
                        style={{
                          paddingHorizontal: 7,
                          paddingVertical: 3,
                          borderRadius: 6,
                          backgroundColor: theme.accent,
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 3,
                        }}
                      >
                        <Check size={12} color={theme.onAccent} />
                        <Text style={{ color: theme.onAccent, fontSize: 10, fontWeight: '700' }}>Active</Text>
                      </View>
                    )}
                  </View>
                  <Text style={{ color: theme.muted, fontSize: 12 }}>
                    {summary.contextLabel} · {summary.costLabel}
                  </Text>
                  {(summary.tools || summary.vision || summary.webSearch) && (
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingTop: 2 }}>
                      {summary.tools && (
                        <View
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 4,
                            paddingHorizontal: 7,
                            paddingVertical: 3,
                            borderRadius: 6,
                            backgroundColor: theme.mutedPanel,
                            borderWidth: 1,
                            borderColor: theme.border,
                          }}
                        >
                          <Wrench size={11} color={theme.accent} />
                          <Text style={{ color: theme.text, fontSize: 11, fontWeight: '600' }}>Tools</Text>
                        </View>
                      )}
                      {summary.vision && (
                        <View
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 4,
                            paddingHorizontal: 7,
                            paddingVertical: 3,
                            borderRadius: 6,
                            backgroundColor: theme.mutedPanel,
                            borderWidth: 1,
                            borderColor: theme.border,
                          }}
                        >
                          <Eye size={11} color={theme.secondaryAccent} />
                          <Text style={{ color: theme.text, fontSize: 11, fontWeight: '600' }}>Vision</Text>
                        </View>
                      )}
                      {summary.webSearch && (
                        <View
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 4,
                            paddingHorizontal: 7,
                            paddingVertical: 3,
                            borderRadius: 6,
                            backgroundColor: theme.mutedPanel,
                            borderWidth: 1,
                            borderColor: theme.border,
                          }}
                        >
                          <Globe size={11} color={theme.success} />
                          <Text style={{ color: theme.text, fontSize: 11, fontWeight: '600' }}>Web Search</Text>
                        </View>
                      )}
                    </View>
                  )}
                  {incompatible && (
                    <Text style={{ color: theme.warning, fontSize: 12 }}>
                      This coding role requires tool calling.
                    </Text>
                  )}
                  {item.routes?.some((route) => route.dataTerms) ? (
                    <Text style={{ color: theme.muted, fontSize: 12 }}>
                      A free route may retain prompts for training.
                    </Text>
                  ) : null}
                </Pressable>

                {summary.uniqueRoutes.length > 1 && (
                  <View
                    style={{
                      flexDirection: 'row',
                      flexWrap: 'wrap',
                      gap: 6,
                      paddingTop: 6,
                      borderTopWidth: 1,
                      borderTopColor: theme.border,
                    }}
                  >
                    {summary.uniqueRoutes.map((route) => {
                      const routeActive = summary.activeRoute?.provider === route.provider;
                      return (
                        <Pressable
                          key={route.provider}
                          accessibilityRole="button"
                          onPress={() => handleSelectPreferredRoute(item.id, route.provider)}
                          style={{
                            minHeight: 44,
                            justifyContent: 'center',
                            paddingHorizontal: 10,
                            borderRadius: 8,
                            backgroundColor: routeActive ? theme.accent : theme.mutedPanel,
                          }}
                        >
                          <Text
                            style={{
                              color: routeActive ? theme.onAccent : theme.text,
                              fontSize: 11,
                              fontWeight: '600',
                            }}
                          >
                            {PROVIDER_INFO[route.provider].name}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                )}

                {summary.overridden && (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => toggleMobileManualOverride(item.id)}
                    style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}
                  >
                    <Text style={{ color: theme.muted, fontSize: 12, fontWeight: '600' }}>
                      Disable manual override
                    </Text>
                  </Pressable>
                )}
              </View>
            );
          }}
        />
      </BottomSheetModal>

      {/* MCP Tools & Grounding Bottom Sheet */}
      <BottomSheetModal
        visible={toolsSheetOpen && !pendingApproval}
        onClose={() => setToolsSheetOpen(false)}
        title="MCP Tools & Grounding"
        subtitle={`${activeToolsCount} active tool${activeToolsCount === 1 ? '' : 's'} · ${connectedServerCount} connected`}
      >
        <ScrollView style={{ maxHeight: 460 }} contentContainerStyle={{ padding: 16, gap: 16 }}>
          <View style={{ gap: 8 }}>
            <Text style={{ color: theme.muted, fontSize: 11, fontWeight: '700', textTransform: 'uppercase' }}>
              MCP Servers
            </Text>
            {servers.map((srv) => {
              const connected = srv.status === 'connected';
              const readyCount = srv.tools.filter((t) => !srv.disabledTools?.includes(t.name)).length;
              return (
                <View
                  key={srv.id}
                  style={{
                    padding: 12,
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: srv.enabled && connected ? theme.accent : theme.border,
                    backgroundColor: theme.background,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                  }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                    <Server size={16} color={connected ? theme.accent : theme.muted} />
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: theme.text, fontWeight: '700', fontSize: 13 }}>{srv.name}</Text>
                      <Text style={{ color: theme.muted, fontSize: 11 }}>
                        {connected ? `${readyCount} tools ready` : srv.status}
                      </Text>
                    </View>
                  </View>
                  <Pressable
                    accessibilityRole="switch"
                    accessibilityState={{ checked: srv.enabled }}
                    onPress={() => void handleToggleServerEnabled(srv.id)}
                    style={{
                      minHeight: 44,
                      minWidth: 76,
                      justifyContent: 'center',
                      alignItems: 'center',
                      paddingHorizontal: 12,
                      borderRadius: 10,
                      backgroundColor: srv.enabled ? theme.accentSurface : theme.mutedPanel,
                      borderWidth: 1,
                      borderColor: srv.enabled ? theme.accent : theme.border,
                    }}
                  >
                    <Text
                      style={{
                        color: srv.enabled ? theme.onAccentSurface : theme.text,
                        fontSize: 12,
                        fontWeight: '700',
                      }}
                    >
                      {srv.enabled ? 'Enabled' : 'Disabled'}
                    </Text>
                  </Pressable>
                </View>
              );
            })}
          </View>

          <View style={{ gap: 8 }}>
            <Text style={{ color: theme.muted, fontSize: 11, fontWeight: '700', textTransform: 'uppercase' }}>
              Knowledge Source
            </Text>
            {(
              [
                { id: 'auto', label: 'Auto', hint: 'Balanced context selection', Icon: Sparkles },
                { id: 'uploaded', label: 'Uploaded Files', hint: 'Prioritize attached documents', Icon: FolderCode },
                {
                  id: 'web',
                  label: 'Web Search',
                  hint:
                    model.provider === 'gemini'
                      ? 'Google Search grounding enabled'
                      : 'Switch to a Gemini model for live web grounding',
                  Icon: Globe,
                },
                { id: 'general', label: 'AI Knowledge', hint: 'Model training without extra grounding', Icon: Cpu },
              ] as const
            ).map(({ id, label, hint, Icon }) => {
              const selected = knowledgeSource === id;
              return (
                <Pressable
                  key={id}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => setKnowledgeSource(id)}
                  style={{
                    minHeight: 48,
                    padding: 12,
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: selected ? theme.accent : theme.border,
                    backgroundColor: selected ? theme.accentSurface : theme.background,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                  }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                    <Icon size={16} color={selected ? theme.accent : theme.muted} />
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: theme.text, fontWeight: '700', fontSize: 13 }}>{label}</Text>
                      <Text style={{ color: theme.muted, fontSize: 11 }}>{hint}</Text>
                    </View>
                  </View>
                  {selected && <Check size={16} color={theme.accent} />}
                </Pressable>
              );
            })}
          </View>

          <Pressable
            accessibilityRole="switch"
            accessibilityState={{ checked: settings.confirmBeforeWrite }}
            onPress={() => updateSettingsPersisted({ confirmBeforeWrite: !settings.confirmBeforeWrite })}
            style={{
              minHeight: 48,
              padding: 12,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: theme.border,
              backgroundColor: theme.background,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
              <ShieldCheck size={18} color={theme.accent} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: theme.text, fontWeight: '700', fontSize: 13 }}>
                  Confirm before write tools
                </Text>
                <Text style={{ color: theme.muted, fontSize: 11 }}>
                  Pause before executing mutating MCP actions
                </Text>
              </View>
            </View>
            <Text style={{ color: settings.confirmBeforeWrite ? theme.accent : theme.muted, fontWeight: '700', fontSize: 12 }}>
              {settings.confirmBeforeWrite ? 'On' : 'Off'}
            </Text>
          </Pressable>
        </ScrollView>
      </BottomSheetModal>

      {!dockWorkspace && (
        <Modal visible={workspaceOpen && !pendingApproval} animationType={theme.reduceMotion ? 'none' : 'slide'}
          onRequestClose={() => setWorkspaceOpen(false)}>
          <SafeAreaView style={{ flex: 1, backgroundColor: theme.background }}>
            {workspaceDetails}
          </SafeAreaView>
        </Modal>
      )}

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1, flexDirection: 'row' }}
      >
        <View style={{ flex: 1, minWidth: 0 }}>
          <FlatList
            ref={threadRef}
            data={messages}
            keyboardShouldPersistTaps="handled"
            onScroll={({ nativeEvent: { contentSize, layoutMeasurement, contentOffset } }) => {
              followLatest.current = contentSize.height - layoutMeasurement.height - contentOffset.y < 64;
            }}
            scrollEventThrottle={32}
            onContentSizeChange={() => {
              if (followLatest.current && messages.length) threadRef.current?.scrollToEnd({ animated: false });
            }}
            keyExtractor={(m) => m.id}
            contentContainerStyle={[
              workspaceLayout.thread,
              messages.length === 0 ? { flexGrow: 1, justifyContent: 'center' } : null,
            ]}
            ListEmptyComponent={
              <View style={{gap:12}}><NewChatHeroMobile
                arcKey={arcKey}
                chatMode={chatMode}
                modelLabel={getShortModelName(model)}
                modelProvider={model.provider}
                activeToolsCount={activeToolsCount}

                onSelectShortcut={handleSelectHeroShortcut}
                onOpenModelPicker={() => {
                  setRolePickerTarget(null);
                  setModelQuery('');
                  setModelPickerOpen(true);
                }}
              />
              <View style={{flexDirection:'row',flexWrap:'wrap',justifyContent:'center',gap:8}}>
                {['Draft a reply','Summarize this','Review a PR'].map(label=><Pressable key={label} onPress={()=>{
                  setInput(label + ' '); inputRef.current?.focus();
                }}><Text style={{color:theme.accent,padding:10}}>{label}</Text></Pressable>)}
              </View>
              {conversations.filter(c=>c.id!==activeConvId && c.messages.length).slice(0,3).map(c=>
                <Pressable key={c.id} onPress={async ()=>{
                  await saveMobilePrefs({activeConversationId:c.id,selectedAgentId:c.agentId});
                  setActiveConvId(c.id); setMessages(c.messages); setChatMode(c.chatMode ?? 'general');
                  setSelectedModelId(c.modelId); setEffort(c.effort); setCodingSession(c.codingSession);
                  setKnowledgeSource(c.knowledgeSource ?? 'auto');
                }}><Text numberOfLines={1} style={{color:theme.muted,padding:8}}>↗  {c.title}</Text></Pressable>)}
              </View>
            }
            renderItem={({ item }) => {
              if (item.role === 'user') {
                return <Text selectable style={{ alignSelf: 'flex-end', maxWidth: '90%', backgroundColor: theme.accent,
                  color: theme.onAccent, padding: 12, borderRadius: 14, fontSize: 15, lineHeight: 22 }}>{item.content}</Text>;
              }
              const plan = item.codingPlan;
              const isPlanRunning = Boolean(
                running &&
                  plan &&
                  (plan.phase === 'planning' || plan.phase === 'executing' || plan.phase === 'verifying' || plan.phase === 'reviewing')
              );
              const canResumePlan = Boolean(!running && plan && (plan.phase === 'paused' || plan.phase === 'failed'));
              const failedTaskCount = plan?.tasks.filter((t) => t.status === 'failed').length ?? 0;

              return (
                <View style={{ backgroundColor: theme.panel, padding: 13, borderWidth: 1, borderColor: theme.border,
                  borderRadius: 15, gap: 10 }}>
                  <Text style={{ color: theme.muted, fontWeight: '600', fontSize: 12 }}>
                    {item.role === 'assistant' ? 'Assistant' : 'Workspace'}
                  </Text>
                  {item.modelId === 'demo-sandbox' && <Text style={{color:theme.muted}}>Simulation · Sandbox Demo</Text>}
                  <RunDetails message={item} />
                  {!!item.reasoning && (
                    <View>
                      <Pressable accessibilityRole="button" accessibilityState={{ expanded: showReasoning === item.id }}
                        onPress={() => setShowReasoning(showReasoning === item.id ? null : item.id)}>
                        <Text style={{ color: theme.muted, paddingVertical: 8 }}>Reasoning details</Text>
                      </Pressable>
                      {showReasoning === item.id && <ChatReply content={item.reasoning} theme={theme} />}
                    </View>
                  )}

                  {plan && (
                    <View style={{ padding: 12, borderRadius: 12, backgroundColor: theme.background, borderWidth: 1, borderColor: theme.border, gap: 10 }}>
                      <Text style={{ color: theme.text, fontWeight: '700', fontSize: 13 }}>
                        {plan.phase.replace('_', ' ')} · {plan.tasks.filter((t) => t.status === 'completed').length}/{plan.tasks.length} tasks
                      </Text>
                      <Text style={{ color: theme.text, fontSize: 13 }}>{plan.summary}</Text>

                      {plan.tasks.map((task, idx) => (
                        <Text key={task.id} style={{ color: task.status === 'failed' ? theme.danger : task.status === 'completed' ? theme.success : theme.muted, fontSize: 12 }}>
                          {idx + 1}. {task.title} ({task.status}){task.error ? ` — ${task.error}` : ''}
                        </Text>
                      ))}

                      {(plan.phase === 'awaiting_approval' || plan.phase === 'paused' || plan.phase === 'failed') && !running && (
                        <View style={[workspaceLayout.row, { gap: 6 }]}>
                          <TextInput
                            value={revisionDrafts[item.id] ?? ''}
                            onChangeText={(txt) => setRevisionDrafts((prev) => ({ ...prev, [item.id]: txt }))}
                            placeholder="Ask Architect to revise..."
                            placeholderTextColor={theme.muted}
                            style={{
                              flex: 1,
                              minHeight: 44,
                              paddingHorizontal: 10,
                              borderRadius: 10,
                              borderWidth: 1,
                              borderColor: theme.border,
                              color: theme.text,
                              backgroundColor: theme.panel,
                            }}
                          />
                          <Pressable
                            disabled={!(revisionDrafts[item.id] ?? '').trim()}
                            onPress={() => void handleRevisePlan(item.id, revisionDrafts[item.id] ?? '')}
                            style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 10, backgroundColor: theme.mutedPanel }}
                          >
                            <Text style={{ color: theme.text, fontWeight: '600', fontSize: 12 }}>Revise</Text>
                          </Pressable>
                        </View>
                      )}

                      {plan.walkthrough && (
                        <View style={{ padding: 10, borderRadius: 10, backgroundColor: theme.panel, gap: 4 }}>
                          <Text style={{ color: theme.text, fontWeight: '700', fontSize: 12 }}>Walkthrough & Verification</Text>
                          <Text style={{ color: theme.muted, fontSize: 12 }}>{plan.walkthrough.summary}</Text>
                          {plan.walkthrough.checksRun.map((chk, idx) => (
                            <Text key={idx} style={{ color: chk.status === 'failed' ? '#EF4444' : theme.muted, fontSize: 11 }}>
                              • {chk.name}: {chk.status.toUpperCase()}
                            </Text>
                          ))}
                          {plan.walkthrough.reviewerNotes ? (
                            <Text style={{ color: theme.muted, fontSize: 11 }}>Reviewer: {plan.walkthrough.reviewerNotes}</Text>
                          ) : null}
                        </View>
                      )}

                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                        {plan.phase === 'awaiting_approval' && !running && (
                          <Pressable
                            onPress={() => void handleRunCodingExecution(item.id, plan, 'fresh')}
                            style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, borderRadius: 10, backgroundColor: theme.accent }}
                          >
                            <Play size={14} color={theme.onAccent} />
                            <Text style={{ color: theme.onAccent, fontWeight: '700', fontSize: 12 }}>Approve & Build</Text>
                          </Pressable>
                        )}
                        {isPlanRunning && (
                          <Pressable
                            onPress={() => abortCtrl?.abort()}
                            style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, borderRadius: 10, backgroundColor: '#D97706' }}
                          >
                            <Pause size={14} color="#FFFFFF" />
                            <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 12 }}>Pause</Text>
                          </Pressable>
                        )}
                        {canResumePlan && (
                          <>
                            <Pressable
                              onPress={() => void handleRunCodingExecution(item.id, plan, 'resume')}
                              style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, borderRadius: 10, backgroundColor: theme.accent }}
                            >
                              <Play size={14} color={theme.onAccent} />
                              <Text style={{ color: theme.onAccent, fontWeight: '700', fontSize: 12 }}>Resume</Text>
                            </Pressable>
                            {failedTaskCount > 0 && (
                              <Pressable
                                onPress={() => void handleRunCodingExecution(item.id, plan, 'retry_failed')}
                                style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, borderRadius: 10, backgroundColor: theme.mutedPanel }}
                              >
                                <RotateCcw size={14} color={theme.text} />
                                <Text style={{ color: theme.text, fontWeight: '700', fontSize: 12 }}>Retry Failed</Text>
                              </Pressable>
                            )}
                          </>
                        )}
                      </View>
                    </View>
                  )}

                  {item.modelId === 'github-review' ? <>
                    <Text selectable style={{color:theme.text}}>{item.content}</Text>
                    {item.citations?.map(c=><Text key={c.url} style={{color:theme.accent}} onPress={()=>void Linking.openURL(c.url)}>{c.title}</Text>)}
                    <Pressable onPress={async ()=>{
                      await sqliteHistoryDb.setKv('draft:' + activeConvKey,redactSecrets(input));
                      router.push({pathname:'/canvas',params:{url:item.citations?.[0]?.url, revision:item.content.slice(-12)}});
                    }}><Text style={{color:theme.accent,paddingVertical:10}}>Open in Canvas</Text></Pressable>
                  </> : item.content && <ChatReply content={item.content} theme={theme} />}
                  {item.content === connectPrompt && <Text style={{color:theme.accent}} onPress={()=>router.navigate({pathname:'/(tabs)/settings',params:{section:'connections'}})}>Connect GitHub</Text>}
                  {item.error && <Text style={{ color: isDark ? '#fca5a5' : '#991b1b', lineHeight: 20 }}>{item.error}</Text>}
                  {item.error && !running && !plan && item.id === messages.at(-1)?.id &&
                    <Pressable onPress={()=>void handleSend(messages.slice().reverse().find(m=>m.role==='user')?.content)}>
                      <Text style={{color:theme.accent,paddingVertical:10}}>Retry</Text>
                    </Pressable>}
                  {!item.content && !item.error && item.isStreaming && <Text accessibilityLiveRegion="polite" style={{ color: theme.muted }}>Running…</Text>}
                </View>
              );
            }}
          />

          {pendingApproval && (
            <View style={{ width: '100%', maxWidth: 760, alignSelf: 'center', gap: 8, padding: 12,
              backgroundColor: theme.panel, borderTopWidth: 1, borderTopColor: theme.warning }}>
                <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={{ fontSize: 17, fontWeight: '700', color: theme.text }}>
                  Waiting for approval
                </Text>
                <Text style={{ fontSize: 13, color: isDark ? '#CBD5E1' : '#334155' }}>
                  {pendingApproval.serverName} · {pendingApproval.toolName}
                </Text>
                <ScrollView style={{ maxHeight: 90 }}><Text selectable
                  style={{
                    fontSize: 12,
                    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
                    backgroundColor: isDark ? '#020617' : '#F1F5F9',
                    color: isDark ? '#E2E8F0' : '#0F172A',
                    padding: 10,
                    borderRadius: 10,
                  }}
                >
                  {pendingApproval.toolName.startsWith("github_create_") ? approvalChanges({}, pendingApproval.arguments, {}, pendingApproval.toolName).map(c=>c.name + "\n" + c.next).join("\n") : JSON.stringify(pendingApproval.arguments, null, 2)}
                </Text></ScrollView>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => resolveApproval('deny')}
                    style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 10, backgroundColor: '#DC2626' }}
                  >
                    <Text style={{ color: '#FFFFFF', fontWeight: '600' }}>Deny</Text>
                  </Pressable>
                  {!pendingApproval.toolName.startsWith('github_') && <Pressable
                    accessibilityRole="button"
                    onPress={() => resolveApproval('always_allow')}
                    style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 10, backgroundColor: '#0F766E' }}
                  >
                    <Text style={{ color: '#FFFFFF', fontWeight: '600' }}>Always allow</Text>
                  </Pressable>}
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => resolveApproval('approve')}
                    style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 10, backgroundColor: theme.accent }}
                  >
                    <Text style={{ color: theme.onAccent, fontWeight: '600' }}>Approve once</Text>
                  </Pressable>
                </View>
            </View>
          )}
          <View style={{ backgroundColor: theme.panel, borderTopWidth: 1, borderTopColor: theme.border }}>
            {voiceHint ? (
              <View style={{ paddingHorizontal: 14, paddingTop: 6 }}>
                <Text style={{ fontSize: 11, color: isDark ? '#93C5FD' : '#1D4ED8' }}>{voiceHint}</Text>
              </View>
            ) : null}
            <View style={workspaceLayout.composer}>
              <Pressable
                onPress={() => setToolsSheetOpen(true)}
                accessibilityRole="button"
                accessibilityLabel="Open MCP tools and knowledge settings"
                style={{
                  minWidth: 44,
                  minHeight: 44,
                  borderRadius: 16,
                  backgroundColor: theme.mutedPanel,
                  borderWidth: 1,
                  borderColor: theme.border,
                  justifyContent: 'center',
                  alignItems: 'center',
                  paddingHorizontal: 10,
                }}
              >
                <Wrench size={18} color={theme.accent} />
              </Pressable>
              <TextInput
                ref={inputRef}
                accessibilityLabel="Chat message"
                value={input}
                onChangeText={setInput}
                placeholder={isListening ? 'Listening…' : 'Describe a task…'}
                placeholderTextColor={theme.muted}
                style={{
                  flex: 1,
                  minHeight: 44,
                  paddingHorizontal: 14,
                  borderRadius: 16,
                  backgroundColor: theme.background,
                  color: theme.text,
                  borderWidth: 1,
                  borderColor: theme.controlBorder,
                }}
              />
              <Pressable
                onPress={() => void handleToggleVoice()}
                accessibilityRole="button"
                accessibilityLabel={isListening ? 'Stop microphone' : 'Start microphone'}
                style={{
                  minWidth: 44,
                  minHeight: 44,
                  borderRadius: 16,
                  backgroundColor: isListening ? '#DC2626' : theme.mutedPanel,
                  justifyContent: 'center',
                  alignItems: 'center',
                  paddingHorizontal: 12,
                }}
              >
                {isListening ? <MicOff size={18} color="#ffffff" /> : <Mic size={18} color={theme.text} />}
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={running ? 'Stop generation' : 'Send message'}
                accessibilityState={{ disabled: !running && !input.trim() }}
                disabled={!running && !input.trim()}
                onPress={running ? () => abortCtrl?.abort() : () => void handleSend()}
                style={{
                  minWidth: 44,
                  minHeight: 44,
                  borderRadius: 16,
                  backgroundColor: running ? '#b91c1c' : input.trim() ? theme.accent : theme.mutedPanel,
                  justifyContent: 'center',
                  alignItems: 'center',
                  paddingHorizontal: 14,
                }}
              >
                {running ? <Square size={17} color="#FFFFFF" fill="#FFFFFF" />
                  : <ArrowUp size={21} color={input.trim() ? theme.onAccent : theme.muted} />}
              </Pressable>
            </View>
          </View>
        </View>
        {dockWorkspace && workspaceOpen && (
          <View style={{ width: Math.min(430, width * .38), borderLeftWidth: 1, borderLeftColor: theme.border, backgroundColor: theme.panel }}>
            {workspaceDetails}
          </View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
