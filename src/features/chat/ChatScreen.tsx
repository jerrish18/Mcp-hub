import { PullRequestDiffPanel } from './PullRequestDiffPanel';
import { connectPrompt } from '../../services/mcp/review';
import { useHubFields } from '../../store/useHubFields';
import { useFocusTimer, formatPomodoroTime } from './useFocusTimer';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  ArrowUp,
  AtSign,
  Bookmark,
  BookmarkCheck,
  BookMarked,
  BookOpen,
  Briefcase,
  Check,
  ChevronDown,
  Columns,
  Command,
  Copy,
  Cpu,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  FolderKanban,
  GitFork,
  Globe,
  HelpCircle,
  History,
  Info,
  Layers,
  LayoutGrid,
  ListChecks,
  Loader2,
  Maximize2,
  MessageCircle,
  MessageSquarePlus,
  Mic,
  MicOff,
  PanelRight,
  Pause,
  Pencil,
  Play,
  Plus,
  Presentation,
  RotateCcw,
  Share2,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Square,
  Terminal,
  Timer,
  Trash2,
  Upload,
  UserCheck,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { getModelById, getShortModelName, PROVIDER_INFO } from '../../config/models';
import { buildAgentToolCatalog } from '../../services/llm/agentLoop';
import { resolveCodingRoleModel } from '../../services/llm/codingOrchestrator';
import { getAvailableModels, getOrchestratorModels } from '../../services/llm/provider';
import { getMcpPrompt, readMcpResource } from '../../services/mcp/client';
import { getAccountScope } from '../../services/storage/accountSync';
import { loadServerSecrets, saveServerSecrets } from '../../services/storage/secureStorage';
import {
  DEFAULT_SETTINGS,
  DEFAULT_STUDY_INSTRUCTIONS,
  STUDY_INSTRUCTION_PRESETS,
} from '../../store/defaults';
import { type CompareResultItem, useHubStore } from '../../store/useHubStore';
import type {
  A2uiMode,
  ChatAttachment,
  ChatMessage,
  ChatMode,
  CodingRole,
  EffortLevel,
  KnowledgeSourceMode,
  McpPrompt,
  McpResource,
  McpServerConfig,
  RunTrace,
} from '../../types';
import { BottomSheet } from '../../ui/BottomSheet';
import { MarkdownRenderer, type MarkdownCanvasRequest } from '../../ui/MarkdownRenderer';
import { OverflowMenu } from '../../ui/OverflowMenu';
import { ThinkingBlock } from '../../ui/ThinkingBlock';
import { ToolCallCard } from '../../ui/ToolCallCard';
import { TypingIndicator } from '../../ui/TypingIndicator';
import { useMediaQuery } from '../../ui/useMediaQuery';
import { WriteApprovalBanner } from '../../ui/WriteApprovalBanner';
import { resolveA2uiMode } from '../../utils/a2ui';
import { parseAppArtifactBlock } from '../../utils/appArtifact';
import { formatFileSize, processUploadedFiles } from '../../utils/attachments';
import {
  CHAT_MODES_META,
  CHAT_MODE_ORDER,
  shouldShowChatModePicker,
} from '../../utils/chatUiHelpers';
import { parseDelimitedDataset } from '../../utils/dataAnalysis';
import { downloadDocumentSpec, markdownToDocSpec, type DocFormat } from '../../utils/docExport';
import { triggerHaptic } from '../../utils/haptics';
import { stripMarkdownForSpeech } from '../../utils/markdownParser';
import { M3_EMPHASIZED_EASE, popoverVariants } from '../../utils/motion';
import {
  buildExecutionPlanDraft,
  buildPlanGuidedPrompt,
  shouldOfferProPlan,
  type PlanStepItem,
} from '../../utils/proFeatures';
import {
  buildFlashcardsGenerationPrompt,
  buildQuickStudyActionPrompt,
  buildQuizGenerationPrompt,
  extractFlashcardsFromMarkdown,
  extractQuizFromMarkdown,
  type StudyFlashcard,
  type StudyQuizQuestion,
} from '../../utils/studyTools';
import { QuickConnectSheet } from '../servers/QuickConnectSheet';
import { AgentSwitcherSheet } from './AgentSwitcherSheet';
import { ChatModePicker } from './ChatModePicker';
import { CodeOrchestrationBar } from './CodeOrchestrationBar';
import { CodeWorkspaceDrawer } from './CodeWorkspaceDrawer';
import { CodingPlanCard } from './CodingPlanCard';
import { CommandPaletteModal } from './CommandPaletteModal';
import { CompareModelsPane } from './CompareModelsPane';
import { HistoryListContent, HistorySheet } from './HistorySheet';
import { InlineRunTraceBar } from './InlineRunTraceBar';
import { ModelSwitcherSheet } from './ModelSwitcherSheet';
import { ProCanvasPanel } from './ProCanvasPanel';
import { ProjectsModal } from './ProjectsModal';
import { PromptMacrosSheet } from './PromptMacrosSheet';
import { RunTraceSheet, type ConversationTraceEntry } from './RunTraceSheet';
import { SavedNotesModal } from './SavedNotesModal';
import { StudyFlashcardsModal } from './StudyFlashcardsModal';
import { StudyQuizModal } from './StudyQuizModal';
import { StudyReaderModal } from './StudyReaderModal';
import { useCanvasDraft } from './useCanvasDraft';

interface ChatScreenProps {
  onOpenSettings: () => void;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const MODE_ICONS: Record<ChatMode, typeof MessageCircle> = {
  general: MessageCircle,
  professional: Briefcase,
  study: BookOpen,
  coding: Terminal,
};

const KNOWLEDGE_SOURCE_OPTIONS: Array<{
  id: KnowledgeSourceMode;
  label: string;
  shortLabel: string;
  hint: string;
  Icon: typeof Sparkles;
}> = [
  { id: 'auto', label: 'Auto', shortLabel: 'Auto', hint: 'Smart source selection', Icon: Sparkles },
  {
    id: 'uploaded',
    label: 'Uploaded Source',
    shortLabel: 'Uploaded',
    hint: 'Ground in attached files',
    Icon: Upload,
  },
  {
    id: 'web',
    label: 'Web Search',
    shortLabel: 'Web',
    hint: 'Live web citations',
    Icon: Globe,
  },
  {
    id: 'general',
    label: 'AI Knowledge',
    shortLabel: 'AI Knowledge',
    hint: 'Pure reasoning & training',
    Icon: BookOpen,
  },
];

export function ChatScreen({ onOpenSettings }: ChatScreenProps) {
  const {
    authUser,
    agents,
    servers,
    conversations,
    activeConversationId,
    providerKeys,
    providerValidation,
    validatingKeys,
    modelFailures,
    dynamicModels,
    toggleManualModelOverride,
    syncModels,
    settings,
    savedStudyNotes,
    savedPrompts,
    projects,
    isRunning,
    pendingApproval,
    sendMessage,
    stopRun,
    resolvePendingApproval,
    startNewConversation,
    selectConversation,
    renameConversation,
    deleteConversation,
    setActiveAgent,
    setActiveModel,
    setActiveEffort,
    setChatMode,
    setKnowledgeSource,
    setStudyInstructions,
    setConversationProject,
    saveProject,
    deleteProject,
    updateMessageA2uiState,
    saveStudyNote,
    removeSavedStudyNote,
    savePromptMacro,
    deletePromptMacro,
    runCompareTurn,
    acceptComparedReply,
    verifyAssistantMessage,
    editAndRerunUserMessage,
    regenerateAssistantMessage,
    forkConversationFromMessage,
    retryToolCall,
    updateSettings,
    approveCodingPlan,
    reviseCodingPlan,
    updateCodingPlanRequirements,
    toggleCodeAutoRun,
    setCodeOrchestrationMode,
    setCodeExecutionStyle,
    setCodeRoleAssignment,
    setPreferredRoute,
    acceptWorkspaceDiff,
    rejectWorkspaceDiff,
    revertWorkspaceCheckpoint,
  } = useHubFields([
    'authUser', 'agents', 'servers', 'conversations',
    'activeConversationId', 'providerKeys', 'providerValidation', 'validatingKeys',
    'modelFailures', 'dynamicModels', 'toggleManualModelOverride', 'syncModels',
    'settings', 'savedStudyNotes', 'savedPrompts', 'projects',
    'isRunning', 'pendingApproval', 'sendMessage', 'stopRun',
    'resolvePendingApproval', 'startNewConversation', 'selectConversation', 'renameConversation',
    'deleteConversation', 'setActiveAgent', 'setActiveModel', 'setActiveEffort',
    'setChatMode', 'setKnowledgeSource', 'setStudyInstructions', 'setConversationProject',
    'saveProject', 'deleteProject', 'updateMessageA2uiState', 'saveStudyNote',
    'removeSavedStudyNote', 'savePromptMacro', 'deletePromptMacro', 'runCompareTurn',
    'acceptComparedReply', 'verifyAssistantMessage', 'editAndRerunUserMessage', 'regenerateAssistantMessage',
    'forkConversationFromMessage', 'retryToolCall', 'updateSettings', 'approveCodingPlan',
    'reviseCodingPlan', 'updateCodingPlanRequirements', 'toggleCodeAutoRun', 'setCodeOrchestrationMode',
    'setCodeExecutionStyle', 'setCodeRoleAssignment', 'setPreferredRoute', 'acceptWorkspaceDiff',
    'rejectWorkspaceDiff', 'revertWorkspaceCheckpoint',
  ]);

  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState<ChatAttachment[]>([]);
  const [uploadError, setUploadError] = useState('');
  const [previewAttachment, setPreviewAttachment] = useState<string | null>(null);
  const selectedAttachment = attachments.find((item) => item.id === previewAttachment);
  const [isDragging, setIsDragging] = useState(false);

  // Pre-chat 4-mode picker & header dropdown state
  const [pickedConversationIds, setPickedConversationIds] = useState<Record<string, boolean>>({});
  const [modeDropdownOpen, setModeDropdownOpen] = useState(false);
  const [plusMenuOpen, setPlusMenuOpen] = useState(false);

  // Separate sheets for Models vs Agents
  const [modelSheetOpen, setModelSheetOpen] = useState(false);
  const [roleSheet, setRoleSheet] = useState<CodingRole | null>(null);
  const [agentSheetOpen, setAgentSheetOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);

  // MCP @ Resource & / Prompt pickers
  const [mcpPickerMode, setMcpPickerMode] = useState<'resource' | 'prompt' | null>(null);
  const [mcpPickerQuery, setMcpPickerQuery] = useState('');
  const [mcpBusy, setMcpBusy] = useState(false);
  const [promptArgsTarget, setPromptArgsTarget] = useState<{
    server: McpServerConfig;
    prompt: McpPrompt;
  } | null>(null);
  const [promptArgsValues, setPromptArgsValues] = useState<Record<string, string>>({});

  // Study Suite state
  const [studyPlanOpen, setStudyPlanOpen] = useState(false);
  const [vaultOpen, setVaultOpen] = useState(false);

  // Pro Canvas & Document Export state
  const [reviewId, setReviewId] = useState('');
  const [canvasOpen, setCanvasOpen] = useState(false);
  const [codeWorkspaceOpen, setCodeWorkspaceOpen] = useState(false);
  const wideWorkspace = useMediaQuery('(min-width: 1200px)');
  const canvasScope = getAccountScope(authUser);
  const {
    artifact: canvasArtifact,
    change: setCanvasArtifact,
    saveFailed: canvasSaveFailed,
    loaded: canvasDraftLoaded,
    flush: saveCanvasDraft,
  } = useCanvasDraft(canvasScope, activeConversationId);
  const [githubConnectOpen, setGithubConnectOpen] = useState(false);
  const [exportingKey, setExportingKey] = useState<string | null>(null);

  // Run Trace, Saved Macros & Compare Mode
  const [traceSheetState, setTraceSheetState] = useState<{
    trace: RunTrace;
    messageId?: string;
    title: string;
  } | null>(null);
  const [macrosSheetOpen, setMacrosSheetOpen] = useState(false);
  const [compareEnabled, setCompareEnabled] = useState(false);
  const [compareModelIds, setCompareModelIds] = useState<string[]>([
    'demo-sandbox',
    'gemini-4-hydrogen',
  ]);
  const [compareLastPrompt, setCompareLastPrompt] = useState('');
  const [compareLastAttachments, setCompareLastAttachments] = useState<ChatAttachment[]>([]);
  const [compareResults, setCompareResults] = useState<CompareResultItem[]>([]);

  const [readerState, setReaderState] = useState<{
    title: string;
    content: string;
    modelLabel?: string;
    citations?: ChatMessage['citations'];
  } | null>(null);
  const [flashcardsState, setFlashcardsState] = useState<{
    title: string;
    cards: StudyFlashcard[];
    sourceText: string;
  } | null>(null);
  const [quizState, setQuizState] = useState<{
    title: string;
    questions: StudyQuizQuestion[];
    sourceText: string;
  } | null>(null);

  const { focusPhase, setFocusPhase, focusSecondsLeft, setFocusSecondsLeft,
    focusRunning, setFocusRunning } = useFocusTimer(settings.hapticsEnabled);

  // Voice & Message feedback
  const [isListening, setIsListening] = useState(false);
  const [voiceReplies, setVoiceReplies] = useState(false);
  const spokenReplyId = useRef<string | undefined>(undefined);
  const voiceConversationId = useRef<string | null>(null);
  const [speechNotice, setSpeechNotice] = useState('');
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);

  // Projects, Command Palette, Plan-then-execute, Message Branching & Verify
  const [projectsModalOpen, setProjectsModalOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [planMode, setPlanMode] = useState(false);
  const [pendingPlanDraft, setPendingPlanDraft] = useState<{
    prompt: string;
    attachments: ChatAttachment[];
    steps: PlanStepItem[];
  } | null>(null);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingMsgText, setEditingMsgText] = useState('');
  const [verifyingMsgId, setVerifyingMsgId] = useState<string | null>(null);
  const [regenPickerMsgId, setRegenPickerMsgId] = useState<string | null>(null);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const followLatest = useRef(true);
  const lastThread = useRef(activeConversationId);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const modeDropdownRef = useRef<HTMLDivElement | null>(null);
  const plusMenuRef = useRef<HTMLDivElement | null>(null);
  const plusButtonRef = useRef<HTMLButtonElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const speechTimerRef = useRef<number | null>(null);

  const activeConv = conversations.find((c) => c.id === activeConversationId) ?? conversations[0];
  const inspectedTrace =
    activeConv?.messages.find((message) => message.id === traceSheetState?.messageId)?.runTrace ??
    traceSheetState?.trace;
  const reviewMessage = activeConv?.messages.find(m=>m.id===reviewId);
  useEffect(()=>{ if (!canvasOpen) setReviewId(''); },[canvasOpen]);
  const dockTrace = Boolean(traceSheetState && wideWorkspace && !canvasOpen && !codeWorkspaceOpen);
  const activeAgent = agents.find((a) => a.id === activeConv?.agentId) ?? agents[0];
  const activeProject = activeConv?.projectId
    ? (projects.find((p) => p.id === activeConv.projectId) ?? null)
    : null;
  const allCatalogModels = useMemo(
    () =>
      getAvailableModels(
        providerKeys,
        dynamicModels,
        settings.manualModelOverrides ?? [],
        providerValidation
      ),
    [dynamicModels, providerKeys, providerValidation, settings.manualModelOverrides]
  );
  const orchestratorModels = useMemo(
    () =>
      getOrchestratorModels({
        keys: providerKeys,
        dynamicModels,
        manualModelOverrides: settings.manualModelOverrides ?? [],
        providerValidation,
      }),
    [dynamicModels, providerKeys, providerValidation, settings.manualModelOverrides]
  );
  const activeModel = getModelById(activeConv?.modelId ?? activeAgent.defaultModelId, dynamicModels);
  const activeModelShort = getShortModelName(activeModel);
  const activeEffort: EffortLevel = activeConv?.effort ?? activeAgent.defaultEffort;
  const activeChatMode: ChatMode = activeConv?.chatMode ?? 'professional';
  const activeModeMeta = CHAT_MODES_META[activeChatMode];
  const ActiveModeIcon = MODE_ICONS[activeChatMode];
  const activeKnowledgeSource: KnowledgeSourceMode = activeConv?.knowledgeSource ?? 'auto';
  const activeStudyInstructions = activeConv?.studyInstructions ?? DEFAULT_STUDY_INSTRUCTIONS;
  const resolvedA2uiMode: A2uiMode = resolveA2uiMode(settings);

  const showModePicker = shouldShowChatModePicker({
    messageCount: activeConv?.messages.length ?? 0,
    pickedConversationIds,
    activeConversationId: activeConv?.id ?? null,
    compareResultsCount: compareResults.length,
    hasPendingPlanDraft: Boolean(pendingPlanDraft),
  });

  const cycleA2uiMode = () => {
    const nextMode: A2uiMode =
      resolvedA2uiMode === 'smart'
        ? 'always'
        : resolvedA2uiMode === 'always'
          ? 'off'
          : 'smart';
    triggerHaptic(settings.hapticsEnabled, 'light');
    updateSettings({ a2uiMode: nextMode, a2uiEnabled: nextMode !== 'off' });
  };

  const activeSourceOption =
    KNOWLEDGE_SOURCE_OPTIONS.find((o) => o.id === activeKnowledgeSource) ??
    KNOWLEDGE_SOURCE_OPTIONS[0];

  const { tools } = buildAgentToolCatalog(
    activeAgent,
    servers,
    activeProject?.allowedServerIds ?? null
  );
  const activeToolsCount =
    activeChatMode === 'professional' || activeChatMode === 'coding' ? tools.length : 0;
  const lastMsg = activeConv?.messages[activeConv.messages.length - 1];

  const showTypingIndicator = Boolean(
    isRunning &&
      !pendingApproval &&
      (!lastMsg ||
        lastMsg.role !== 'assistant' ||
        (!lastMsg.content &&
          !lastMsg.reasoning &&
          (!lastMsg.toolCalls || lastMsg.toolCalls.length === 0)))
  );

  useEffect(() => {
    if (
      !voiceReplies ||
      voiceConversationId.current !== activeConversationId ||
      isRunning ||
      lastMsg?.role !== 'assistant' ||
      lastMsg.isStreaming ||
      lastMsg.error ||
      !lastMsg.content ||
      spokenReplyId.current === lastMsg.id ||
      !('speechSynthesis' in window)
    ) {
      return;
    }
    spokenReplyId.current = lastMsg.id;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(stripMarkdownForSpeech(lastMsg.content));
    utterance.lang = navigator.language;
    utterance.onend = utterance.onerror = () => setSpeakingMsgId(null);
    setSpeakingMsgId(lastMsg.id);
    window.speechSynthesis.speak(utterance);
  }, [voiceReplies, lastMsg, isRunning, activeConversationId]);

  const availableResources = useMemo(() => {
    const items: Array<{ server: McpServerConfig; resource: McpResource }> = [];
    for (const srv of servers) {
      if (!srv.enabled || srv.status !== 'connected') continue;
      for (const res of srv.resources) {
        items.push({ server: srv, resource: res });
      }
    }
    return items;
  }, [servers]);

  const availablePrompts = useMemo(() => {
    const items: Array<{ server: McpServerConfig; prompt: McpPrompt }> = [];
    for (const srv of servers) {
      if (!srv.enabled || srv.status !== 'connected') continue;
      for (const prompt of srv.prompts) {
        items.push({ server: srv, prompt });
      }
    }
    return items;
  }, [servers]);

  const filteredMcpResources = useMemo(() => {
    const q = mcpPickerQuery.trim().toLowerCase();
    if (!q) return availableResources;
    return availableResources.filter(
      ({ resource, server }) =>
        resource.name.toLowerCase().includes(q) ||
        resource.uri.toLowerCase().includes(q) ||
        server.name.toLowerCase().includes(q)
    );
  }, [availableResources, mcpPickerQuery]);

  const filteredMcpPrompts = useMemo(() => {
    const q = mcpPickerQuery.trim().toLowerCase();
    if (!q) return availablePrompts;
    return availablePrompts.filter(
      ({ prompt, server }) =>
        prompt.name.toLowerCase().includes(q) ||
        (prompt.description ?? '').toLowerCase().includes(q) ||
        server.name.toLowerCase().includes(q)
    );
  }, [availablePrompts, mcpPickerQuery]);

  const savedByMessageId = useMemo(() => {
    const map = new Map<string, string>();
    for (const note of savedStudyNotes) {
      if (note.messageId) map.set(note.messageId, note.id);
    }
    return map;
  }, [savedStudyNotes]);

  const conversationTraces = useMemo<ConversationTraceEntry[]>(() => {
    const msgs = activeConv?.messages ?? [];
    const entries: ConversationTraceEntry[] = [];
    for (let i = 0; i < msgs.length; i++) {
      const m = msgs[i];
      if (m.role !== 'assistant' || !m.runTrace) continue;
      const mModel = getShortModelName(getModelById(m.modelId ?? activeModel.id, dynamicModels));
      const prevUser = msgs
        .slice(0, i)
        .reverse()
        .find((u) => u.role === 'user');
      const promptSnippet = (prevUser?.displayContent ?? prevUser?.content ?? 'Turn').slice(0, 36);
      entries.push({
        id: m.id,
        label: `${promptSnippet} · ${mModel}`,
        trace: m.runTrace,
      });
    }
    return entries;
  }, [activeConv?.messages, activeModel.id, dynamicModels]);

  useEffect(() => {
    const el = scrollRef.current;
    if (lastThread.current !== activeConversationId) {
      lastThread.current = activeConversationId;
      followLatest.current = true;
    }
    if (!el || !followLatest.current) return;
    const raf = window.requestAnimationFrame(() => {
      if (followLatest.current) el.scrollTop = el.scrollHeight;
    });
    return () => window.cancelAnimationFrame(raf);
  }, [
    activeConversationId,
    activeConv?.messages.length,
    lastMsg?.content,
    lastMsg?.isStreaming,
    lastMsg?.toolCalls?.length,
    lastMsg?.error,
    showTypingIndicator,
  ]);

  useEffect(() => {
    recognitionRef.current?.stop();
    setIsListening(false);
    setModeDropdownOpen(false);
    setPlusMenuOpen(false);
    setCanvasOpen(false);
    setCodeWorkspaceOpen(false);
    setVoiceReplies(false);
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  }, [activeConversationId]);

  useEffect(() => {
    if (!modeDropdownOpen && !plusMenuOpen) return;
    const handlePointerDown = (ev: MouseEvent) => {
      const target = ev.target as Node;
      if (modeDropdownOpen && modeDropdownRef.current && !modeDropdownRef.current.contains(target)) {
        setModeDropdownOpen(false);
      }
      if (
        plusMenuOpen &&
        plusMenuRef.current &&
        !plusMenuRef.current.contains(target) &&
        !plusButtonRef.current?.contains(target)
      ) {
        setPlusMenuOpen(false);
      }
    };
    const handleKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        setModeDropdownOpen(false);
        setPlusMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKey);
    };
  }, [modeDropdownOpen, plusMenuOpen]);

  useEffect(() => {
    const handleGlobalKeyDown = (ev: KeyboardEvent) => {
      if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === 'k') {
        const openDialog = document.querySelector('dialog[open]');
        if (openDialog && openDialog.getAttribute('data-testid') !== 'command-palette-modal') return;
        ev.preventDefault();
        setCommandPaletteOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => {
      window.removeEventListener('keydown', handleGlobalKeyDown);
      if (speechTimerRef.current !== null) window.clearTimeout(speechTimerRef.current);
      recognitionRef.current?.stop();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const handleStartFreshChat = () => {
    startNewConversation(activeAgent.id, activeModel.id);
    const nextConvId = useHubStore.getState().activeConversationId;
    if (nextConvId) {
      setPickedConversationIds((prev) => {
        if (!prev[nextConvId]) return prev;
        const copy = { ...prev };
        delete copy[nextConvId];
        return copy;
      });
    }
  };

  const handleChooseInitialMode = (mode: ChatMode) => {
    triggerHaptic(settings.hapticsEnabled, 'light');
    setChatMode(mode);
    const key = activeConv?.id ?? '__new__';
    setPickedConversationIds((prev) => ({ ...prev, [key]: true }));
    window.setTimeout(() => composerRef.current?.focus(), 80);
  };

  const handleFilesSelected = async (files: FileList | File[]) => {
    setUploadError('');
    const { attachments: parsed, errors } = await processUploadedFiles(files);
    if (files.length + attachments.length > 4) {
      errors.push('Up to four attachments can be added per message.');
    }
    if (errors.length > 0) setUploadError(errors.join(' '));
    if (parsed.length > 0) {
      setAttachments((prev) => {
        const unique = [...prev];
        for (const file of parsed) {
          if (
            !unique.some(
              (existing) =>
                existing.name === file.name &&
                existing.size === file.size &&
                existing.textContent === file.textContent &&
                existing.dataBase64 === file.dataBase64
            )
          ) {
            unique.push(file);
          }
        }
        return unique.slice(0, 4);
      });
      if (activeKnowledgeSource === 'auto') {
        setKnowledgeSource('uploaded');
      }
      triggerHaptic(settings.hapticsEnabled, 'light');
    }
  };

  const handleRemoveAttachment = (id: string) => {
    setAttachments((prev) => prev.filter((a) => a.id !== id));
  };

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if ((!input.trim() && attachments.length === 0) || isRunning) return;
    followLatest.current = true;
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
    }
    const msg = input;
    const currentAttachments = attachments;
    setInput('');
    setAttachments([]);
    setUploadError('');
    setStudyPlanOpen(false);
    setPlusMenuOpen(false);
    setModeDropdownOpen(false);
    setMcpPickerMode(null);
    triggerHaptic(settings.hapticsEnabled, 'light');

    if (
      (activeChatMode === 'professional' || activeChatMode === 'coding') &&
      planMode &&
      !compareEnabled &&
      msg.trim().length > 0
    ) {
      setPendingPlanDraft({
        prompt: msg,
        attachments: currentAttachments,
        steps: buildExecutionPlanDraft(msg, activeToolsCount),
      });
      return;
    }

    if (compareEnabled && compareModelIds.length > 0) {
      setCompareLastPrompt(msg);
      setCompareLastAttachments(currentAttachments);
      setCompareResults(
        compareModelIds.map((mId) => ({
          modelId: mId,
          status: 'running',
          content: '',
          reasoning: '',
          citations: [],
          durationMs: 0,
        }))
      );
      await runCompareTurn(msg, compareModelIds, {
        attachments: currentAttachments,
        onModelUpdate: (mId, updatedItem) => {
          setCompareResults((prev) => {
            const exists = prev.some((r) => r.modelId === mId);
            return exists
              ? prev.map((r) => (r.modelId === mId ? updatedItem : r))
              : [...prev, updatedItem];
          });
        },
      });
      return;
    }

    await sendMessage(msg, { attachments: currentAttachments });
  };

  const handleComposerChange = (value: string) => {
    setInput(value);
    const resMatch = value.match(/(?:^|\s)@([^\s]*)$/);
    if (resMatch && availableResources.length > 0) {
      setMcpPickerMode('resource');
      setMcpPickerQuery(resMatch[1] ?? '');
      return;
    }
    const promptMatch = value.match(/(?:^|\s)\/([^\s]*)$/);
    if (promptMatch && availablePrompts.length > 0) {
      setMcpPickerMode('prompt');
      setMcpPickerQuery(promptMatch[1] ?? '');
      return;
    }
    if (mcpPickerMode) {
      setMcpPickerMode(null);
      setMcpPickerQuery('');
    }
  };

  const handleSelectMcpResource = async (server: McpServerConfig, resource: McpResource) => {
    setMcpBusy(true);
    setUploadError('');
    try {
      const secrets = await loadServerSecrets(server.id);
      const res = await readMcpResource({
        server,
        secrets,
        saveUpdatedSecrets: (u) => saveServerSecrets(server.id, u),
        uri: resource.uri,
      });
      const content = `[MCP Resource: ${resource.name} (${resource.uri}) from ${server.name}]\n${res.textSummary}`;
      const attachment: ChatAttachment = {
        id: `res_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: `@${resource.name}`,
        mimeType: resource.mimeType ?? 'text/plain',
        kind: 'file',
        size: new Blob([content]).size,
        textContent: content,
      };
      setAttachments((prev) => [...prev, attachment].slice(0, 4));
      setInput((prev) =>
        prev.replace(/(?:^|\s)@[^\s]*$/, (m) => (m.startsWith(' ') ? ' ' : '')).trimStart()
      );
      setMcpPickerMode(null);
      setMcpPickerQuery('');
      triggerHaptic(settings.hapticsEnabled, 'light');
      setTimeout(() => composerRef.current?.focus(), 30);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Failed to read MCP resource.');
    } finally {
      setMcpBusy(false);
    }
  };

  const executeGetMcpPrompt = async (
    server: McpServerConfig,
    prompt: McpPrompt,
    args: Record<string, string>
  ) => {
    setMcpBusy(true);
    setUploadError('');
    try {
      const secrets = await loadServerSecrets(server.id);
      const res = await getMcpPrompt({
        server,
        secrets,
        saveUpdatedSecrets: (u) => saveServerSecrets(server.id, u),
        name: prompt.name,
        arguments: args,
      });
      const baseWithoutTrigger = input
        .replace(/(?:^|\s)\/[^\s]*$/, (m) => (m.startsWith(' ') ? ' ' : ''))
        .trim();
      const nextText = baseWithoutTrigger
        ? `${baseWithoutTrigger}\n\n${res.composedText}`
        : res.composedText || `Run prompt "${prompt.name}"`;
      setInput(nextText);
      setMcpPickerMode(null);
      setMcpPickerQuery('');
      setPromptArgsTarget(null);
      setPromptArgsValues({});
      triggerHaptic(settings.hapticsEnabled, 'light');
      setTimeout(() => composerRef.current?.focus(), 40);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Failed to load MCP prompt.');
    } finally {
      setMcpBusy(false);
    }
  };

  const handleSelectMcpPrompt = async (server: McpServerConfig, prompt: McpPrompt) => {
    if (prompt.arguments && prompt.arguments.length > 0) {
      const defaults: Record<string, string> = {};
      for (const arg of prompt.arguments) defaults[arg.name] = '';
      setPromptArgsValues(defaults);
      setPromptArgsTarget({ server, prompt });
      setMcpPickerMode(null);
      return;
    }
    await executeGetMcpPrompt(server, prompt, {});
  };

  const handleQuickPrompt = async (promptText: string, displayText?: string) => {
    if (isRunning) return;
    followLatest.current = true;
    setStudyPlanOpen(false);
    setPlusMenuOpen(false);
    setModeDropdownOpen(false);
    setMcpPickerMode(null);
    triggerHaptic(settings.hapticsEnabled, 'light');
    await sendMessage(promptText, displayText ? { displayText } : undefined);
  };

  const handleToggleVoiceDictation = () => {
    setSpeechNotice('');
    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = win.SpeechRecognition ?? win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setSpeechNotice(
        'Voice dictation is unavailable in this browser. Use your keyboard mic or Chrome/Safari.'
      );
      if (speechTimerRef.current !== null) window.clearTimeout(speechTimerRef.current);
      speechTimerRef.current = window.setTimeout(() => setSpeechNotice(''), 3500);
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = navigator.language || 'en-US';
      rec.interimResults = true;
      rec.continuous = false;
      const baseText = input.trim();

      rec.onresult = (ev) => {
        let transcript = '';
        for (let i = 0; i < ev.results.length; i++) {
          transcript += ev.results[i][0]?.transcript ?? '';
        }
        setInput(baseText ? `${baseText} ${transcript}` : transcript);
      };
      rec.onerror = () => setIsListening(false);
      rec.onend = () => setIsListening(false);

      recognitionRef.current = rec;
      rec.start();
      triggerHaptic(settings.hapticsEnabled, 'medium');
      setIsListening(true);
    } catch {
      setIsListening(false);
    }
  };

  const handleCopyMessage = async (msgId: string, content: string) => {
    try {
      await navigator.clipboard?.writeText(content);
      setCopiedMsgId(msgId);
      triggerHaptic(settings.hapticsEnabled, 'light');
      setTimeout(() => setCopiedMsgId(null), 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleSpeakMessage = (msgId: string, content: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (speakingMsgId === msgId) {
      window.speechSynthesis.cancel();
      setSpeakingMsgId(null);
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(stripMarkdownForSpeech(content));
    utterance.onend = () => setSpeakingMsgId(null);
    utterance.onerror = () => setSpeakingMsgId(null);
    setSpeakingMsgId(msgId);
    window.speechSynthesis.speak(utterance);
  };

  const handleShareMessage = async (content: string) => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: 'MCP Hub Notes', text: content });
        return;
      } catch {
        // user cancelled share sheet
      }
    }
    await navigator.clipboard?.writeText(content);
  };

  const openFlashcardsFromText = (title: string, markdownText: string) => {
    const cards = extractFlashcardsFromMarkdown(markdownText);
    setFlashcardsState({
      title,
      cards,
      sourceText: markdownText,
    });
  };

  const openQuizFromText = (title: string, markdownText: string) => {
    const questions = extractQuizFromMarkdown(markdownText);
    setQuizState({
      title,
      questions,
      sourceText: markdownText,
    });
  };

  const handleOpenInCanvas = (
    payload: MarkdownCanvasRequest,
    messageId: string,
    block: number
  ) => {
    const id = JSON.stringify([messageId, block]);
    if (canvasArtifact?.id !== id) setCanvasArtifact({ ...payload, id });
    setCanvasOpen(true);
    triggerHaptic(settings.hapticsEnabled, 'light');
  };

  const isTabularAttachment = (att: ChatAttachment) =>
    Boolean(att.textContent) && /\.(csv|tsv|xlsx|xls)$/i.test(att.name);

  const handleAnalyzeDatasetAttachment = (att: ChatAttachment) => {
    if (!att.textContent) return;
    const spec = parseDelimitedDataset(att.textContent, att.name);
    if (!spec) {
      setUploadError(`Could not parse tabular rows from ${att.name}.`);
      return;
    }
    setCanvasArtifact({
      kind: 'dataset',
      id: `canvas_ds_${Date.now()}`,
      title: spec.title,
      spec,
    });
    setCanvasOpen(true);
    triggerHaptic(settings.hapticsEnabled, 'light');
  };

  const handleToggleHeaderCanvas = () => {
    if (canvasArtifact) {
      saveCanvasDraft();
      setCanvasOpen((v) => !v);
      return;
    }
    setCanvasArtifact({
      kind: 'code',
      id: `canvas_${Date.now()}`,
      title: 'Pro Canvas Scratchpad',
      language: 'html',
      code: `<!DOCTYPE html>\n<html lang="en">\n<head>\n  <meta charset="UTF-8" />\n  <style>\n    body { font-family: system-ui, sans-serif; padding: 24px; background: #f8fafc; color: #0f172a; }\n    .card { max-width: 480px; margin: 0 auto; background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 20px; }\n  </style>\n</head>\n<body>\n  <div class="card">\n    <h2>Interactive Pro Canvas</h2>\n    <p>Ask the Pro agent to build HTML widgets, SVG diagrams, PPTX decks, XLSX workbooks, or PDF/DOCX reports.</p>\n  </div>\n</body>\n</html>`,
    });
    setCanvasOpen(true);
  };

  const handleQuickExportPro = async (msgId: string, content: string, format: DocFormat) => {
    const key = `${msgId}:${format}`;
    setExportingKey(key);
    try {
      const spec = markdownToDocSpec(content, activeConv?.title || 'MCP Hub Report', format);
      await downloadDocumentSpec(spec);
      triggerHaptic(settings.hapticsEnabled, 'success');
    } finally {
      setExportingKey(null);
    }
  };

  const lastAssistantIdx = useMemo(() => {
    const msgs = activeConv?.messages ?? [];
    for (let i = msgs.length - 1; i >= 0; i--) {
      if (msgs[i].role === 'assistant' && !msgs[i].isStreaming && msgs[i].content.trim()) {
        return i;
      }
    }
    return -1;
  }, [activeConv?.messages]);

  const latestCodingPlanMessageId = useMemo(() => {
    const msgs = activeConv?.messages ?? [];
    for (let i = msgs.length - 1; i >= 0; i--) {
      if (msgs[i].codingPlan) return msgs[i].id;
    }
    return undefined;
  }, [activeConv?.messages]);

  const codeOrchestration = settings.codeOrchestration ?? DEFAULT_SETTINGS.codeOrchestration!;
  const sidebarHidden =
    canvasOpen || codeWorkspaceOpen || dockTrace || settings.chatLayout === 'focus';

  return (
    <div
      className="chat-workspace flex h-full min-h-0"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        if (e.dataTransfer?.files?.length) {
          void handleFilesSelected(e.dataTransfer.files);
        }
      }}
    >
      {/* Desktop Conversation History Sidebar */}
      <aside
        style={{ borderColor: 'var(--m3-outline)' }}
        className={`${sidebarHidden ? 'hidden' : 'hidden xl:flex'} chat-history shrink-0 flex-col border-r bg-[var(--hub-surface-glass)]`}
      >
        <div className="mb-3">
          <h2 className="font-display text-sm font-semibold text-[var(--hub-ink)]">
            Conversations
          </h2>
          <p className="text-xs text-[var(--hub-muted)]">
            {authUser ? 'Account synced' : 'Local history'} · {conversations.length} saved
          </p>
        </div>
        <div className="flex-1 min-h-0">
          <HistoryListContent
            conversations={conversations}
            activeConversationId={activeConv?.id ?? null}
            onSelect={selectConversation}
            onNewChat={handleStartFreshChat}
            onRename={renameConversation}
            onDelete={deleteConversation}
          />
        </div>
      </aside>

      {/* Main Chat Pane */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0 relative">
        {isDragging && (
          <div className="absolute inset-3 z-30 rounded-[28px] border-2 border-dashed border-[var(--m3-primary)] bg-[var(--m3-primary)]/10 backdrop-blur-xs flex items-center justify-center pointer-events-none">
            <div className="px-5 py-3 rounded-2xl bg-[var(--m3-surface-container)] shadow-lg text-sm font-semibold text-[var(--hub-ink)] flex items-center gap-2">
              <Upload className="w-4 h-4 text-[var(--m3-primary)]" />
              Drop images or study files to attach
            </div>
          </div>
        )}

        {/* Minimal Single-Row Header */}
        <header className="chat-toolbar shrink-0 px-3 sm:px-5 py-2 border-b flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <button
              type="button"
              onClick={() => setHistoryOpen(true)}
              aria-label="Open chat history"
              className={`${sidebarHidden ? '' : 'xl:hidden'} min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center text-[var(--hub-muted)] hover:text-[var(--hub-ink)] hover:bg-[var(--m3-surface-container-high)] transition-colors shrink-0`}
            >
              <History className="w-4 h-4" />
            </button>

            {showModePicker ? (
              <span className="font-display text-sm font-semibold text-[var(--hub-ink)] truncate px-1">
                New Conversation
              </span>
            ) : (
              /* Active Mode Chip with Dropdown Switcher */
              <div ref={modeDropdownRef} className="relative shrink-0">
                <button
                  type="button"
                  data-testid="chat-mode-dropdown-btn"
                  aria-haspopup="menu"
                  aria-expanded={modeDropdownOpen}
                  onClick={() => setModeDropdownOpen((v) => !v)}
                  style={{
                    backgroundColor: activeModeMeta.accentTintBg,
                    color:
                      activeChatMode === 'study'
                        ? 'var(--hub-on-secondary-container)'
                        : 'var(--m3-on-primary-container)',
                    borderColor: `color-mix(in srgb, ${activeModeMeta.accentHex} 28%, transparent)`,
                  }}
                  className="min-h-[38px] px-3 rounded-full border text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-opacity hover:opacity-90"
                >
                  <ActiveModeIcon className="w-3.5 h-3.5 shrink-0" />
                  <span>{activeModeMeta.shortLabel}</span>
                  <ChevronDown className="w-3.5 h-3.5 opacity-75 shrink-0" />
                </button>

                <AnimatePresence>
                  {modeDropdownOpen && (
                    <motion.div
                      role="menu"
                      aria-label="Switch chat mode"
                      data-testid="chat-mode-menu"
                      variants={popoverVariants}
                      initial="initial"
                      animate="animate"
                      exit="exit"
                      className="absolute left-0 top-full mt-2 z-40 w-64 max-w-[calc(100vw-24px)] rounded-[20px] border border-[var(--m3-outline)] bg-[var(--m3-surface-container-high)]/95 backdrop-blur-xl p-1.5 shadow-xl space-y-0.5"
                    >
                      {CHAT_MODE_ORDER.map((id) => {
                        const meta = CHAT_MODES_META[id];
                        const Icon = MODE_ICONS[id];
                        const active = activeChatMode === id;
                        return (
                          <button
                            key={id}
                            type="button"
                            role="menuitemradio"
                            aria-checked={active}
                            data-testid={`chat-mode-${id}`}
                            onClick={() => {
                              triggerHaptic(settings.hapticsEnabled, 'light');
                              setChatMode(id);
                              setModeDropdownOpen(false);
                            }}
                            style={
                              active
                                ? {
                                    backgroundColor: meta.accentTintBg,
                                    color:
                                      id === 'study'
                                        ? 'var(--hub-on-secondary-container)'
                                        : 'var(--m3-on-primary-container)',
                                  }
                                : undefined
                            }
                            className="w-full min-h-[46px] px-3 py-2 rounded-2xl text-left flex items-center justify-between gap-2.5 text-[var(--hub-ink)] hover:bg-[var(--m3-surface-container)] transition-colors"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <Icon
                                style={{ color: meta.accentHex }}
                                className="w-4 h-4 shrink-0"
                              />
                              <div className="min-w-0">
                                <div className="text-xs font-semibold flex items-center gap-1.5">
                                  <span>{meta.label}</span>
                                  {(id === 'professional' || id === 'coding') && tools.length > 0 && (
                                    <span className="text-[10px] opacity-75 font-mono tabular-nums">
                                      · {tools.length} tools
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] opacity-75 truncate">
                                  {meta.tagline}
                                </div>
                              </div>
                            </div>
                            {active && <Check className="w-4 h-4 shrink-0" />}
                          </button>
                        );
                      })}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}

            {/* Model Switcher Pill */}
            <button
              type="button"
              data-testid="model-picker-btn"
              onClick={() => setModelSheetOpen(true)}
              aria-label={`Model: ${activeModelShort}, switch model`}
              className="min-h-[38px] px-2.5 sm:px-3 rounded-full border border-[var(--m3-outline)] bg-[var(--m3-surface-container)]/85 text-xs font-semibold text-[var(--hub-ink)] hover:bg-[var(--m3-surface-container-high)] inline-flex items-center gap-1.5 whitespace-nowrap min-w-0 transition-colors"
            >
              {activeModel.provider === 'gemini' ? (
                <Sparkles style={{ color: 'var(--m3-primary)' }} className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <Cpu style={{ color: 'var(--m3-primary)' }} className="w-3.5 h-3.5 shrink-0" />
              )}
              <span className="truncate max-w-[116px] sm:max-w-[200px]">
                {activeModel.id === 'cloud-auto' ? (
                  <>
                    <span className="sm:hidden">Auto</span>
                    <span className="hidden sm:inline">{activeModelShort}</span>
                  </>
                ) : (
                  activeModelShort
                )}
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-[var(--hub-muted)] shrink-0" />
            </button>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {!showModePicker && activeChatMode === 'study' && focusRunning && (
              <button
                type="button"
                onClick={() => setFocusRunning(false)}
                aria-label="Pause focus timer"
                style={{
                  backgroundColor: 'var(--hub-secondary-container)',
                  color: 'var(--hub-on-secondary-container)',
                }}
                className="min-h-[38px] px-2.5 rounded-full text-xs font-semibold tabular-nums inline-flex items-center gap-1"
              >
                <Timer className="w-3.5 h-3.5" />
                <span>{formatPomodoroTime(focusSecondsLeft)}</span>
              </button>
            )}

            {!showModePicker &&
              (activeChatMode === 'professional' ||
                activeChatMode === 'coding' ||
                Boolean(canvasArtifact)) && (
                <button
                  type="button"
                  data-testid="pro-canvas-toggle-btn"
                  disabled={!canvasDraftLoaded}
                  onClick={handleToggleHeaderCanvas}
                  aria-label="Canvas"
                  aria-pressed={canvasOpen}
                  style={
                    canvasOpen
                      ? {
                          backgroundColor: 'var(--m3-primary-container)',
                          color: 'var(--m3-on-primary-container)',
                          borderColor: 'var(--m3-primary)',
                        }
                      : {
                          backgroundColor: 'var(--m3-surface-container)',
                          borderColor: 'var(--m3-outline)',
                        }
                  }
                  className="min-h-[38px] px-3 rounded-full border text-xs font-semibold text-[var(--hub-ink)] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 hover:opacity-90"
                >
                  <PanelRight className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Canvas</span>
                </button>
              )}

            {/* Overflow Menu for Secondary Chat Controls */}
            <OverflowMenu
              label="Chat options"
              testId="chat-header-overflow-btn"
              triggerClassName="min-h-[38px] min-w-[38px] rounded-full border border-[var(--m3-outline)] bg-[var(--m3-surface-container)] text-[var(--hub-muted)] hover:text-[var(--hub-ink)] hover:bg-[var(--m3-surface-container-high)] flex items-center justify-center transition-colors"
              menuClassName="min-w-[248px]"
            >
              {(close) => (
                <div className="space-y-0.5 text-xs">
                  <button
                    type="button"
                    role="menuitem"
                    data-testid="agent-picker-btn"
                    onClick={() => {
                      close();
                      setAgentSheetOpen(true);
                    }}
                    className="w-full min-h-[40px] px-3 rounded-xl text-left font-medium text-[var(--hub-ink)] hover:bg-[var(--m3-surface-container)] flex items-center justify-between gap-2"
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <UserCheck className="w-4 h-4 text-[var(--hub-muted)] shrink-0" />
                      <span className="truncate">Agent: {activeAgent.name}</span>
                    </span>
                    <span className="text-[11px] text-[var(--hub-muted)] capitalize shrink-0">
                      {activeEffort}
                    </span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    data-testid="project-picker-btn"
                    onClick={() => {
                      close();
                      setProjectsModalOpen(true);
                    }}
                    className="w-full min-h-[40px] px-3 rounded-xl text-left font-medium text-[var(--hub-ink)] hover:bg-[var(--m3-surface-container)] flex items-center justify-between gap-2"
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <FolderKanban className="w-4 h-4 text-[var(--hub-muted)] shrink-0" />
                      <span className="truncate">Project</span>
                    </span>
                    <span className="text-[11px] text-[var(--hub-muted)] truncate max-w-[90px]">
                      {activeProject ? activeProject.name : 'None'}
                    </span>
                  </button>

                  {!showModePicker && (
                    <>
                      <button
                        type="button"
                        role="menuitem"
                        data-testid="compare-toggle-btn"
                        onClick={() => {
                          close();
                          triggerHaptic(settings.hapticsEnabled, 'light');
                          setCompareEnabled((v) => !v);
                        }}
                        className="w-full min-h-[40px] px-3 rounded-xl text-left font-medium text-[var(--hub-ink)] hover:bg-[var(--m3-surface-container)] flex items-center justify-between gap-2"
                      >
                        <span className="inline-flex items-center gap-2">
                          <Columns className="w-4 h-4 text-[var(--hub-muted)]" />
                          <span>Compare Models</span>
                        </span>
                        <span className="text-[11px] font-semibold text-[var(--m3-primary)]">
                          {compareEnabled ? 'On' : 'Off'}
                        </span>
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        data-testid="a2ui-toggle-btn"
                        onClick={() => {
                          cycleA2uiMode();
                        }}
                        className="w-full min-h-[40px] px-3 rounded-xl text-left font-medium text-[var(--hub-ink)] hover:bg-[var(--m3-surface-container)] flex items-center justify-between gap-2"
                      >
                        <span className="inline-flex items-center gap-2">
                          <LayoutGrid className="w-4 h-4 text-[var(--hub-muted)]" />
                          <span>A2UI Widgets</span>
                        </span>
                        <span className="text-[11px] capitalize font-semibold text-[var(--m3-primary)]">
                          {resolvedA2uiMode}
                        </span>
                      </button>

                      {activeChatMode === 'professional' && (
                        <button
                          type="button"
                          role="menuitem"
                          data-testid="pro-plan-toggle"
                          onClick={() => {
                            triggerHaptic(settings.hapticsEnabled, 'light');
                            setPlanMode((v) => !v);
                            close();
                          }}
                          className="w-full min-h-[40px] px-3 rounded-xl text-left font-medium text-[var(--hub-ink)] hover:bg-[var(--m3-surface-container)] flex items-center justify-between gap-2"
                        >
                          <span className="inline-flex items-center gap-2">
                            <ListChecks className="w-4 h-4 text-[var(--hub-muted)]" />
                            <span>Plan-First Mode</span>
                          </span>
                          <span className="text-[11px] font-semibold text-[var(--m3-primary)]">
                            {planMode ? 'On' : 'Off'}
                          </span>
                        </button>
                      )}

                      {activeChatMode === 'study' && (
                        <>
                          <div className="my-1 border-t border-[var(--m3-outline)]/65" />
                          <div className="flex items-center justify-between px-3 py-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                triggerHaptic(settings.hapticsEnabled, 'light');
                                setFocusRunning((r) => !r);
                              }}
                              className="inline-flex items-center gap-2 font-medium text-[var(--hub-ink)]"
                            >
                              <Timer className="w-4 h-4 text-[var(--hub-secondary)]" />
                              <span>Focus ({formatPomodoroTime(focusSecondsLeft)})</span>
                              {focusRunning ? (
                                <Pause className="w-3.5 h-3.5" />
                              ) : (
                                <Play className="w-3.5 h-3.5" />
                              )}
                            </button>
                            {focusSecondsLeft !==
                              (focusPhase === 'focus' ? 25 * 60 : 5 * 60) && (
                              <button
                                type="button"
                                aria-label="Reset focus timer"
                                onClick={() => {
                                  setFocusRunning(false);
                                  setFocusPhase('focus');
                                  setFocusSecondsLeft(25 * 60);
                                }}
                                className="p-1 text-[var(--hub-muted)] hover:text-[var(--hub-ink)]"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>

                          <button
                            type="button"
                            role="menuitem"
                            data-testid="study-vault-btn"
                            onClick={() => {
                              close();
                              setVaultOpen(true);
                            }}
                            className="w-full min-h-[40px] px-3 rounded-xl text-left font-medium text-[var(--hub-ink)] hover:bg-[var(--m3-surface-container)] flex items-center justify-between gap-2"
                          >
                            <span className="inline-flex items-center gap-2">
                              <Bookmark className="w-4 h-4 text-[var(--hub-muted)]" />
                              <span>Study Vault</span>
                            </span>
                            <span className="text-[11px] tabular-nums text-[var(--hub-muted)]">
                              {savedStudyNotes.length}
                            </span>
                          </button>

                          <button
                            type="button"
                            role="menuitem"
                            data-testid="study-plan-btn"
                            onClick={() => {
                              close();
                              setStudyPlanOpen((v) => !v);
                            }}
                            className="w-full min-h-[40px] px-3 rounded-xl text-left font-medium text-[var(--hub-ink)] hover:bg-[var(--m3-surface-container)] flex items-center justify-between gap-2"
                          >
                            <span className="inline-flex items-center gap-2">
                              <SlidersHorizontal className="w-4 h-4 text-[var(--hub-muted)]" />
                              <span>Study Style Drawer</span>
                            </span>
                            <span className="text-[11px] text-[var(--hub-muted)]">
                              {studyPlanOpen ? 'Open' : 'Closed'}
                            </span>
                          </button>
                        </>
                      )}

                      {'speechSynthesis' in window && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            spokenReplyId.current = lastMsg?.id;
                            voiceConversationId.current = activeConversationId;
                            if (voiceReplies) {
                              window.speechSynthesis.cancel();
                              setSpeakingMsgId(null);
                            }
                            setVoiceReplies(!voiceReplies);
                            close();
                          }}
                          className="w-full min-h-[40px] px-3 rounded-xl text-left font-medium text-[var(--hub-ink)] hover:bg-[var(--m3-surface-container)] flex items-center justify-between gap-2"
                        >
                          <span className="inline-flex items-center gap-2">
                            <Volume2 className="w-4 h-4 text-[var(--hub-muted)]" />
                            <span>Voice Replies</span>
                          </span>
                          <span className="text-[11px] text-[var(--m3-primary)] font-semibold">
                            {voiceReplies ? 'On' : 'Off'}
                          </span>
                        </button>
                      )}
                    </>
                  )}

                  <div className="my-1 border-t border-[var(--m3-outline)]/65" />

                  <button
                    type="button"
                    role="menuitem"
                    data-testid="command-palette-btn"
                    onClick={() => {
                      close();
                      setCommandPaletteOpen(true);
                    }}
                    className="w-full min-h-[40px] px-3 rounded-xl text-left font-medium text-[var(--hub-ink)] hover:bg-[var(--m3-surface-container)] flex items-center justify-between gap-2"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Command className="w-4 h-4 text-[var(--hub-muted)]" />
                      <span>Command Palette</span>
                    </span>
                    <span className="font-mono text-[11px] text-[var(--hub-muted)]">⌘K</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      close();
                      handleStartFreshChat();
                    }}
                    className="w-full min-h-[40px] px-3 rounded-xl text-left font-medium text-[var(--hub-ink)] hover:bg-[var(--m3-surface-container)] flex items-center gap-2"
                  >
                    <MessageSquarePlus className="w-4 h-4 text-[var(--m3-primary)]" />
                    <span>New Conversation</span>
                  </button>
                </div>
              )}
            </OverflowMenu>
          </div>
        </header>

        {showModePicker ? (
          <ChatModePicker
            activeMode={activeChatMode}
            toolsCount={tools.length}
            modelLabel={activeModelShort}
            onSelectMode={handleChooseInitialMode}
          />
        ) : (
          <>
            {/* Collapsible Study Style Drawer */}
            {activeChatMode === 'study' && studyPlanOpen && (
              <div
                style={{ borderColor: 'var(--m3-outline)' }}
                className="mx-3 sm:mx-5 mt-2 rounded-2xl border bg-[var(--m3-surface-container)] p-3 space-y-2.5 shrink-0"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--hub-ink)]">
                    Study Teaching Method &amp; Structure
                  </span>
                  <button
                    type="button"
                    onClick={() => setStudyPlanOpen(false)}
                    aria-label="Close study style panel"
                    className="text-xs text-[var(--hub-muted)] hover:text-[var(--hub-ink)]"
                  >
                    Done
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {STUDY_INSTRUCTION_PRESETS.map((preset) => {
                    const isActive = activeStudyInstructions.trim() === preset.instructions.trim();
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        title={preset.shortHint}
                        onClick={() => {
                          setStudyInstructions(preset.instructions);
                          triggerHaptic(settings.hapticsEnabled, 'light');
                        }}
                        style={
                          isActive
                            ? {
                                backgroundColor: 'var(--hub-secondary-container)',
                                color: 'var(--hub-on-secondary-container)',
                                borderColor: 'var(--hub-secondary)',
                              }
                            : {
                                backgroundColor: 'var(--m3-surface)',
                                borderColor: 'var(--m3-outline)',
                              }
                        }
                        className="min-h-[32px] px-3 rounded-full border text-xs font-medium text-[var(--hub-ink)] hover:opacity-90"
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
                <textarea
                  id="study-instructions-input"
                  data-testid="study-instructions-textarea"
                  rows={3}
                  value={activeStudyInstructions}
                  onChange={(e) => setStudyInstructions(e.target.value)}
                  placeholder="Define the exact teaching style & structure..."
                  className="w-full p-2.5 rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface)] text-xs leading-relaxed text-[var(--hub-ink)]"
                />
              </div>
            )}

            {activeChatMode === 'coding' && (
              <CodeOrchestrationBar
                orchestration={codeOrchestration}
                availableModels={orchestratorModels}
                activeModelId={activeModel.id}
                codingSession={activeConv?.codingSession}
                workspaceOpen={codeWorkspaceOpen}
                onToggleWorkspace={() => {
                  setCodeWorkspaceOpen((v) => {
                    const next = !v;
                    if (next) setCanvasOpen(false);
                    return next;
                  });
                }}
                onSetOrchestrationMode={setCodeOrchestrationMode}
                onSetExecutionStyle={setCodeExecutionStyle}
                onChooseRole={(role) => {
                  setRoleSheet(role);
                  void syncModels();
                }}
                onToggleAutoRun={toggleCodeAutoRun}
              />
            )}

            {compareEnabled && (
              <CompareModelsPane
                allModels={allCatalogModels}
                selectedModelIds={compareModelIds}
                results={compareResults}
                lastPrompt={compareLastPrompt}
                isRunning={isRunning}
                a2uiEnabled={resolvedA2uiMode !== 'off'}
                onToggleModel={(mId) => {
                  setCompareModelIds((prev) => {
                    if (prev.includes(mId)) {
                      return prev.length > 1 ? prev.filter((id) => id !== mId) : prev;
                    }
                    return prev.length >= 3 ? [...prev.slice(1), mId] : [...prev, mId];
                  });
                }}
                onAcceptReply={(item) => {
                  void acceptComparedReply(compareLastPrompt, item, compareLastAttachments).then(
                    () => {
                      setCompareResults([]);
                      setCompareEnabled(false);
                    }
                  );
                }}
                onClearResults={() => setCompareResults([])}
                onCloseCompare={() => setCompareEnabled(false)}
              />
            )}

            {/* Scrollable Message Stream */}
            <div
              ref={scrollRef}
              onScroll={({ currentTarget }) => {
                followLatest.current =
                  currentTarget.scrollHeight -
                    currentTarget.clientHeight -
                    currentTarget.scrollTop <=
                  72;
              }}
              className="chat-thread flex-1 min-h-0 overflow-y-auto px-3.5 sm:px-6 pt-5 pb-8 space-y-5"
            >
              {(!activeConv || activeConv.messages.length === 0) && (
                <div className="chat-empty max-w-lg mx-auto py-8 sm:py-12 text-center space-y-3">
                  <span
                    style={{
                      background: activeModeMeta.accentTintBg,
                      color:
                        activeChatMode === 'study'
                          ? 'var(--hub-on-secondary-container)'
                          : 'var(--m3-on-primary-container)',
                    }}
                    className="w-12 h-12 rounded-2xl inline-flex items-center justify-center mx-auto"
                  >
                    <ActiveModeIcon className="w-5 h-5" />
                  </span>
                  <h1 className="font-display text-2xl font-bold text-[var(--hub-ink)] text-balance">
                    {activeChatMode === 'study'
                      ? 'What do you want to master?'
                      : activeChatMode === 'general'
                        ? 'What are we working on?'
                        : 'What would you like to build?'}
                  </h1>
                  <p className="text-sm text-[var(--hub-muted)]">
                    {(() => {
                      const providerLabel =
                        activeModel.id === 'cloud-auto'
                          ? 'Automatic routing'
                          : PROVIDER_INFO[activeModel.provider].name;
                      const showProvider =
                        providerLabel.toLowerCase() !== activeModelShort.toLowerCase();
                      return (
                        <>
                          {activeModelShort}
                          {showProvider ? ` · ${providerLabel}` : ''}
                          {(activeChatMode === 'professional' || activeChatMode === 'coding') &&
                            ` · ${activeToolsCount} active MCP tool${activeToolsCount === 1 ? '' : 's'}`}
                        </>
                      );
                    })()}
                  </p>
                </div>
              )}

              {activeConv?.messages.map((msg, msgIdx) => {
                if (msg.role === 'system_notice') {
                  return (
                    <div
                      key={msg.id}
                      data-testid="fallback-notice"
                      style={{
                        backgroundColor: 'var(--m3-primary-container)',
                        color: 'var(--m3-on-primary-container)',
                      }}
                      className="max-w-3xl mx-auto rounded-2xl px-3.5 py-2.5 text-xs flex items-center gap-2"
                    >
                      <Info className="w-4 h-4 shrink-0" />
                      <span>{msg.content}</span>
                    </div>
                  );
                }

                if (msg.role === 'user') {
                  const isEditingThis = editingMsgId === msg.id;
                  return (
                    <motion.div
                      key={msg.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={M3_EMPHASIZED_EASE}
                      className="max-w-3xl mx-auto flex flex-col items-end gap-1.5 group"
                    >
                      {msg.attachments && msg.attachments.length > 0 && (
                        <div className="flex flex-wrap justify-end gap-2 max-w-[85%]">
                          {msg.attachments.map((att) =>
                            att.kind === 'image' && att.previewUrl ? (
                              <img
                                key={att.id}
                                src={att.previewUrl}
                                alt={att.name}
                                className="w-28 h-28 object-cover rounded-2xl border border-[var(--m3-outline)] shadow-xs"
                              />
                            ) : (
                              <div
                                key={att.id}
                                className="px-3 py-1.5 rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface-container-high)] text-xs text-[var(--hub-ink)] inline-flex items-center gap-2"
                              >
                                <FileText className="w-3.5 h-3.5 shrink-0" />
                                <span className="truncate max-w-[160px]">{att.name}</span>
                                {isTabularAttachment(att) && (
                                  <button
                                    type="button"
                                    onClick={() => handleAnalyzeDatasetAttachment(att)}
                                    className="px-2 py-0.5 rounded-full bg-[var(--m3-primary)] text-white text-[10px] font-semibold inline-flex items-center gap-1"
                                  >
                                    <FileSpreadsheet className="w-3 h-3" />
                                    <span>Analyze</span>
                                  </button>
                                )}
                              </div>
                            )
                          )}
                        </div>
                      )}

                      {isEditingThis ? (
                        <div className="w-full max-w-[92%] hub-glass-card p-3 space-y-2">
                          <textarea
                            rows={3}
                            value={editingMsgText}
                            onChange={(e) => setEditingMsgText(e.target.value)}
                            className="w-full p-2.5 rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface)] text-sm text-[var(--hub-ink)]"
                          />
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingMsgId(null);
                                setEditingMsgText('');
                              }}
                              className="min-h-[34px] px-3 rounded-full text-xs font-medium text-[var(--hub-muted)] hover:text-[var(--hub-ink)]"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={!editingMsgText.trim() || isRunning}
                              onClick={() => {
                                const nextText = editingMsgText.trim();
                                setEditingMsgId(null);
                                setEditingMsgText('');
                                void editAndRerunUserMessage(msg.id, nextText);
                              }}
                              className="hub-btn-primary !min-h-[34px] !px-4 !text-xs"
                            >
                              Save &amp; Rerun
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div
                            style={{ background: 'var(--hub-button-gradient)', color: '#FFFFFF' }}
                            className="max-w-[86%] rounded-[22px] rounded-br-md px-4 py-2.5 text-[15px] leading-relaxed shadow-sm"
                          >
                            {msg.displayContent ?? msg.content}
                          </div>
                          {!isRunning && (
                            <button
                              type="button"
                              data-testid={`edit-user-msg-${msg.id}`}
                              onClick={() => {
                                setEditingMsgId(msg.id);
                                setEditingMsgText(msg.displayContent ?? msg.content);
                              }}
                              className="min-h-[28px] px-2 rounded-full text-[11px] font-medium text-[var(--hub-muted)] hover:text-[var(--hub-ink)] inline-flex items-center gap-1 opacity-80 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 transition-opacity"
                            >
                              <Pencil className="w-3 h-3" />
                              <span>Edit</span>
                            </button>
                          )}
                        </>
                      )}
                    </motion.div>
                  );
                }

                const isStudyResponse = (msg.chatMode ?? activeChatMode) === 'study';
                const msgModel = getModelById(msg.modelId ?? activeModel.id, dynamicModels);
                const msgModelShort = msg.modelId === 'github-review' ? 'GitHub' : getShortModelName(msgModel);
                const savedNoteId = savedByMessageId.get(msg.id);
                const isLatestCompleted = msgIdx === lastAssistantIdx;

                return (
                  <motion.div
                    key={msg.id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={M3_EMPHASIZED_EASE}
                    className="chat-reply max-w-3xl mx-auto min-w-0 space-y-2.5"
                  >
                    <div className="chat-reply-byline flex items-center justify-between gap-2 text-xs text-[var(--hub-muted)]">
                      <div className="flex items-center gap-1.5 min-w-0 truncate">
                        <Sparkles
                          style={{ color: 'var(--m3-primary)' }}
                          className="chat-reply-mark w-3.5 h-3.5 shrink-0"
                        />
                        <span className="font-semibold text-[var(--hub-ink)] truncate">
                          {activeAgent.name}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{msgModelShort}</span>
                      </div>

                      {isStudyResponse && msg.content.trim() && !msg.isStreaming && (
                        <button
                          type="button"
                          onClick={() =>
                            setReaderState({
                              title: activeConv?.title || 'Study Notes',
                              content: msg.content,
                              modelLabel: msgModelShort,
                              citations: msg.citations,
                            })
                          }
                          className="text-xs font-medium text-[var(--hub-muted)] hover:text-[var(--hub-ink)] inline-flex items-center gap-1 shrink-0"
                        >
                          <Maximize2 className="w-3.5 h-3.5" />
                          <span>Focus Read</span>
                        </button>
                      )}
                    </div>

                    <ThinkingBlock
                      reasoning={msg.reasoning ?? ''}
                      isStreaming={msg.isStreaming}
                      isStillThinking={Boolean(
                        msg.isStreaming &&
                          !msg.content &&
                          (!msg.toolCalls || msg.toolCalls.length === 0)
                      )}
                      durationMs={msg.thinkingDurationMs}
                    />

                    {msg.toolCalls && msg.toolCalls.length > 0 && (
                      <div className="space-y-1">
                        {msg.toolCalls.map((tc) => (
                          <ToolCallCard key={tc.id} record={tc} />
                        ))}
                      </div>
                    )}

                    {msg.codingPlan && (
                      <CodingPlanCard
                        plan={msg.codingPlan}
                        messageId={msg.id}
                        dynamicModels={dynamicModels}
                        isRunning={isRunning}
                        onApprovePlan={(id) => void approveCodingPlan(id)}
                        onRevisePlan={(id, feedback) => void reviseCodingPlan(id, feedback)}
                        onResumePlan={(id, mode) => void approveCodingPlan(id, mode)}
                        onStopRun={stopRun}
                        onUpdateRequirements={(id, reqs, extra) =>
                          void updateCodingPlanRequirements(id, reqs, extra)
                        }
                        onToggleAutoRun={toggleCodeAutoRun}
                        onOpenWorkspace={() => {
                          setCanvasOpen(false);
                          setCodeWorkspaceOpen(true);
                        }}
                      />
                    )}

                    {msg.content && (
                      <div className="space-y-3">
                        <article
                          data-testid="assistant-response-card"
                          onClick={(e) => {
                            const target = e.target as HTMLElement;
                            if (target.closest('button, a, pre, code, table, summary, details, svg'))
                              return;
                            if (isStudyResponse && !msg.isStreaming && msg.content.trim()) {
                              setReaderState({
                                title: activeConv?.title || 'Study Notes',
                                content: msg.content,
                                modelLabel: msgModelShort,
                                citations: msg.citations,
                              });
                            }
                          }}
                          className={`chat-reply-content min-w-0 ${isStudyResponse && !msg.isStreaming ? 'cursor-pointer' : ''}`}
                        >
                          {msg.modelId === 'github-review' ? <>
                            <p className="whitespace-pre-wrap break-words">{msg.content}</p>
                            <button className="mt-3 rounded-full bg-blue-600 px-4 py-2 text-white" onClick={()=>{setReviewId(msg.id);setCodeWorkspaceOpen(false);setCanvasOpen(true);}}>Open in Canvas</button>
                          </> : <MarkdownRenderer
                            content={msg.content}
                            isStreaming={msg.isStreaming}
                            a2uiEnabled={resolvedA2uiMode !== 'off'}
                            a2uiWidgetState={msg.a2uiWidgetState}
                            onUpdateA2uiWidgetState={(patch) => updateMessageA2uiState(msg.id, patch)}
                            onToggleA2ui={() =>
                              updateSettings({ a2uiMode: 'smart', a2uiEnabled: true })
                            }
                            onA2UIAction={(promptText, displayLabel) => {
                              void handleQuickPrompt(promptText, displayLabel);
                            }}
                            onOpenInteractiveFlashcards={() =>
                              openFlashcardsFromText(activeConv?.title || 'Flashcards', msg.content)
                            }
                            onOpenInteractiveQuiz={() =>
                              openQuizFromText(activeConv?.title || 'Practice Quiz', msg.content)
                            }
                            onOpenInCanvas={(payload, block) =>
                              handleOpenInCanvas(payload, msg.id, block)
                            }
                          />}
                          {msg.content === connectPrompt && <button className="mt-2 text-blue-500" onClick={()=>setGithubConnectOpen(true)}>Connect GitHub</button>}

                          {msg.citations && msg.citations.length > 0 && (
                            <div className="mt-4 pt-3 border-t border-[var(--m3-outline)]/65 flex flex-wrap items-center gap-1.5">
                              <span className="text-[11px] font-semibold text-[var(--hub-muted)] mr-1">
                                Sources:
                              </span>
                              {msg.citations.map((c) => (
                                <a
                                  key={c.url}
                                  href={c.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="px-2.5 py-1 rounded-full border border-[var(--m3-outline)] bg-[var(--m3-surface-container)] text-[11px] font-medium text-[var(--hub-ink)] inline-flex items-center gap-1 hover:opacity-85"
                                >
                                  <span className="truncate max-w-[160px]">{c.title}</span>
                                  <ExternalLink className="w-3 h-3 shrink-0" />
                                </a>
                              ))}
                            </div>
                          )}
                        </article>

                        {/* Clean Reply Action Bar + Overflow Menu */}
                        {!msg.isStreaming && (
                          <div className="chat-reply-actions flex flex-wrap items-center justify-between gap-2 pt-1">
                            <div className="flex flex-wrap items-center gap-1">
                              <button
                                type="button"
                                onClick={() => void handleCopyMessage(msg.id, msg.content)}
                                aria-label="Copy response"
                                className="min-h-[34px] px-2.5 rounded-full text-xs text-[var(--hub-muted)] hover:text-[var(--hub-ink)] inline-flex items-center gap-1 transition-colors"
                              >
                                {copiedMsgId === msg.id ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                                <span>{copiedMsgId === msg.id ? 'Copied' : 'Copy'}</span>
                              </button>

                              {(isStudyResponse || msg.content.length > 260) && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setReaderState({
                                      title: activeConv?.title || 'Study Notes',
                                      content: msg.content,
                                      modelLabel: msgModelShort,
                                      citations: msg.citations,
                                    })
                                  }
                                  data-testid="open-study-reader-btn"
                                  style={
                                    isStudyResponse
                                      ? {
                                          backgroundColor: 'var(--hub-secondary-container)',
                                          color: 'var(--hub-on-secondary-container)',
                                        }
                                      : undefined
                                  }
                                  className={`min-h-[34px] px-3 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                                    isStudyResponse
                                      ? ''
                                      : 'text-[var(--hub-muted)] hover:text-[var(--hub-ink)]'
                                  }`}
                                >
                                  <BookOpen className="w-3.5 h-3.5" />
                                  <span>Study Reader</span>
                                </button>
                              )}
                            </div>

                            <div className="relative flex items-center gap-1">
                              {regenPickerMsgId === msg.id && (
                                <div
                                  className="absolute right-10 bottom-full mb-1.5 z-30 w-56 rounded-2xl border border-[var(--m3-outline)] bg-[var(--m3-surface-container-high)]/95 backdrop-blur-xl p-1.5 shadow-xl space-y-0.5"
                                >
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setRegenPickerMsgId(null);
                                      void regenerateAssistantMessage(msg.id);
                                    }}
                                    className="w-full min-h-[36px] px-2.5 rounded-xl text-left text-xs font-semibold text-[var(--hub-ink)] hover:bg-[var(--m3-surface-container)]"
                                  >
                                    Retry with {activeModelShort}
                                  </button>
                                  <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--hub-muted)]">
                                    Or switch model
                                  </div>
                                  {allCatalogModels.slice(0, 6).map((m) => (
                                    <button
                                      key={m.id}
                                      type="button"
                                      onClick={() => {
                                        setRegenPickerMsgId(null);
                                        void regenerateAssistantMessage(msg.id, m.id);
                                      }}
                                      className="w-full min-h-[34px] px-2.5 rounded-xl text-left text-xs text-[var(--hub-ink)] hover:bg-[var(--m3-surface-container)] truncate"
                                    >
                                      {getShortModelName(m)}
                                    </button>
                                  ))}
                                </div>
                              )}

                              <OverflowMenu
                                label="More response actions"
                                placement="top"
                                triggerClassName="min-h-[34px] min-w-[34px] rounded-full flex items-center justify-center text-[var(--hub-muted)] hover:text-[var(--hub-ink)] hover:bg-[var(--m3-surface-container-high)] transition-colors"
                              >
                                {(close) => (
                                  <div className="space-y-0.5 text-xs">
                                    {isStudyResponse && (
                                      <>
                                        <button
                                          type="button"
                                          role="menuitem"
                                          data-testid="open-flashcards-btn"
                                          onClick={() => {
                                            close();
                                            openFlashcardsFromText(
                                              activeConv?.title || 'Flashcards',
                                              msg.content
                                            );
                                          }}
                                          className="w-full min-h-[38px] px-3 rounded-xl text-left font-medium text-[var(--hub-ink)] hover:bg-[var(--m3-surface-container)] flex items-center gap-2"
                                        >
                                          <Layers className="w-3.5 h-3.5 text-[var(--hub-muted)]" />
                                          <span>Flashcards</span>
                                        </button>
                                        <button
                                          type="button"
                                          role="menuitem"
                                          data-testid="open-quiz-btn"
                                          onClick={() => {
                                            close();
                                            openQuizFromText(
                                              activeConv?.title || 'Practice Quiz',
                                              msg.content
                                            );
                                          }}
                                          className="w-full min-h-[38px] px-3 rounded-xl text-left font-medium text-[var(--hub-ink)] hover:bg-[var(--m3-surface-container)] flex items-center gap-2"
                                        >
                                          <HelpCircle className="w-3.5 h-3.5 text-[var(--hub-muted)]" />
                                          <span>Quiz Me</span>
                                        </button>
                                        <button
                                          type="button"
                                          role="menuitem"
                                          data-testid="save-study-note-btn"
                                          onClick={() => {
                                            close();
                                            triggerHaptic(settings.hapticsEnabled, 'light');
                                            if (savedNoteId) {
                                              removeSavedStudyNote(savedNoteId);
                                            } else {
                                              saveStudyNote({
                                                title: activeConv?.title || 'Study Note',
                                                content: msg.content,
                                                modelLabel: msgModelShort,
                                                messageId: msg.id,
                                              });
                                            }
                                          }}
                                          className="w-full min-h-[38px] px-3 rounded-xl text-left font-medium text-[var(--hub-ink)] hover:bg-[var(--m3-surface-container)] flex items-center gap-2"
                                        >
                                          {savedNoteId ? (
                                            <BookmarkCheck className="w-3.5 h-3.5 text-[var(--m3-primary)]" />
                                          ) : (
                                            <Bookmark className="w-3.5 h-3.5 text-[var(--hub-muted)]" />
                                          )}
                                          <span>{savedNoteId ? 'Saved in Vault' : 'Save to Vault'}</span>
                                        </button>
                                        <div className="my-1 border-t border-[var(--m3-outline)]/65" />
                                      </>
                                    )}

                                    <button
                                      type="button"
                                      role="menuitem"
                                      data-testid="verify-msg-btn"
                                      disabled={isRunning || verifyingMsgId === msg.id}
                                      onClick={() => {
                                        close();
                                        setVerifyingMsgId(msg.id);
                                        void verifyAssistantMessage(msg.id).finally(() =>
                                          setVerifyingMsgId(null)
                                        );
                                      }}
                                      className="w-full min-h-[38px] px-3 rounded-xl text-left font-medium text-[var(--hub-ink)] hover:bg-[var(--m3-surface-container)] flex items-center gap-2 disabled:opacity-50"
                                    >
                                      <ShieldCheck className="w-3.5 h-3.5 text-[var(--hub-muted)]" />
                                      <span>
                                        {verifyingMsgId === msg.id
                                          ? 'Verifying…'
                                          : 'Verify with 2nd Model'}
                                      </span>
                                    </button>

                                    <button
                                      type="button"
                                      role="menuitem"
                                      data-testid="regen-msg-btn"
                                      disabled={isRunning}
                                      onClick={() => {
                                        close();
                                        setRegenPickerMsgId((curr) =>
                                          curr === msg.id ? null : msg.id
                                        );
                                      }}
                                      className="w-full min-h-[38px] px-3 rounded-xl text-left font-medium text-[var(--hub-ink)] hover:bg-[var(--m3-surface-container)] flex items-center gap-2 disabled:opacity-50"
                                    >
                                      <RotateCcw className="w-3.5 h-3.5 text-[var(--hub-muted)]" />
                                      <span>Regenerate</span>
                                    </button>

                                    <button
                                      type="button"
                                      role="menuitem"
                                      data-testid="fork-msg-btn"
                                      disabled={isRunning}
                                      onClick={() => {
                                        close();
                                        void forkConversationFromMessage(msg.id);
                                      }}
                                      className="w-full min-h-[38px] px-3 rounded-xl text-left font-medium text-[var(--hub-ink)] hover:bg-[var(--m3-surface-container)] flex items-center gap-2 disabled:opacity-50"
                                    >
                                      <GitFork className="w-3.5 h-3.5 text-[var(--hub-muted)]" />
                                      <span>Fork Branch</span>
                                    </button>

                                    <button
                                      type="button"
                                      role="menuitem"
                                      onClick={() => {
                                        close();
                                        handleSpeakMessage(msg.id, msg.content);
                                      }}
                                      className="w-full min-h-[38px] px-3 rounded-xl text-left font-medium text-[var(--hub-ink)] hover:bg-[var(--m3-surface-container)] flex items-center gap-2"
                                    >
                                      {speakingMsgId === msg.id ? (
                                        <VolumeX className="w-3.5 h-3.5 text-rose-500" />
                                      ) : (
                                        <Volume2 className="w-3.5 h-3.5 text-[var(--hub-muted)]" />
                                      )}
                                      <span>
                                        {speakingMsgId === msg.id ? 'Stop Reading' : 'Read Aloud'}
                                      </span>
                                    </button>

                                    <button
                                      type="button"
                                      role="menuitem"
                                      onClick={() => {
                                        close();
                                        void handleShareMessage(msg.content);
                                      }}
                                      className="w-full min-h-[38px] px-3 rounded-xl text-left font-medium text-[var(--hub-ink)] hover:bg-[var(--m3-surface-container)] flex items-center gap-2"
                                    >
                                      <Share2 className="w-3.5 h-3.5 text-[var(--hub-muted)]" />
                                      <span>Share</span>
                                    </button>

                                    {['professional', 'coding'].includes(
                                      msg.chatMode ?? activeChatMode
                                    ) && (
                                      <>
                                        <div className="my-1 border-t border-[var(--m3-outline)]/65" />
                                        <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--hub-muted)]">
                                          Export Document
                                        </div>
                                        <div className="grid grid-cols-2 gap-1 px-1 pb-1">
                                          {(
                                            [
                                              { fmt: 'pdf', label: 'PDF', Icon: FileText },
                                              { fmt: 'docx', label: 'DOCX', Icon: FileText },
                                              { fmt: 'xlsx', label: 'XLSX', Icon: FileSpreadsheet },
                                              { fmt: 'pptx', label: 'PPTX', Icon: Presentation },
                                            ] as const
                                          ).map(({ fmt, label, Icon }) => {
                                            const busy = exportingKey === `${msg.id}:${fmt}`;
                                            return (
                                              <button
                                                key={fmt}
                                                type="button"
                                                disabled={busy}
                                                data-testid={`export-msg-${fmt}`}
                                                onClick={() => {
                                                  close();
                                                  void handleQuickExportPro(
                                                    msg.id,
                                                    msg.content,
                                                    fmt
                                                  );
                                                }}
                                                className="min-h-[34px] px-2 rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface)] text-[11px] font-semibold text-[var(--hub-ink)] inline-flex items-center justify-center gap-1 hover:opacity-85 disabled:opacity-50"
                                              >
                                                <Icon className="w-3 h-3" />
                                                <span>{busy ? '…' : label}</span>
                                              </button>
                                            );
                                          })}
                                        </div>
                                      </>
                                    )}
                                  </div>
                                )}
                              </OverflowMenu>
                            </div>
                          </div>
                        )}

                        {msg.verification && (
                          <div
                            data-testid="msg-verification-card"
                            className={`rounded-2xl border px-3.5 py-2.5 text-xs space-y-1 ${
                              msg.verification.verdict === 'verified'
                                ? 'border-emerald-300/70 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200'
                                : msg.verification.verdict === 'issues'
                                  ? 'border-rose-300/70 dark:border-rose-800/70 bg-rose-50/70 dark:bg-rose-950/30 text-rose-900 dark:text-rose-200'
                                  : 'border-amber-300/70 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 font-semibold">
                              <span className="inline-flex items-center gap-1.5 uppercase tracking-wide text-[11px]">
                                <ShieldCheck className="w-3.5 h-3.5" />
                                <span>
                                  {msg.verification.verdict === 'verified'
                                    ? 'Verified'
                                    : msg.verification.verdict === 'issues'
                                      ? 'Issues Flagged'
                                      : 'Caution / Review'}
                                </span>
                              </span>
                              <span className="text-[11px] opacity-80 font-normal">
                                Reviewed by{' '}
                                {getShortModelName(
                                  getModelById(msg.verification.modelId, dynamicModels)
                                )}
                              </span>
                            </div>
                            <p className="leading-relaxed whitespace-pre-wrap">
                              {msg.verification.summary}
                            </p>
                          </div>
                        )}

                        {isStudyResponse && isLatestCompleted && !isRunning && (
                          <div className="flex flex-wrap items-center gap-1.5 pt-1">
                            {[
                              {
                                label: 'Explain simpler',
                                prompt: buildQuickStudyActionPrompt('simplify', msg.content),
                                display: 'Explain this much more simply',
                              },
                              {
                                label: 'Real-world analogy',
                                prompt: buildQuickStudyActionPrompt('analogy', msg.content),
                                display: 'Give me vivid real-world analogies for this',
                              },
                              {
                                label: 'Quiz me on this',
                                prompt: buildQuizGenerationPrompt(msg.content),
                                display: 'Create a 4-question practice quiz from these notes',
                              },
                              {
                                label: 'Cheat sheet',
                                prompt: buildQuickStudyActionPrompt('takeaways', msg.content),
                                display: 'Turn this into a quick revision cheat sheet',
                              },
                            ].map((pill) => (
                              <button
                                key={pill.label}
                                type="button"
                                onClick={() => void handleQuickPrompt(pill.prompt, pill.display)}
                                className="min-h-[32px] px-3 rounded-full border border-[var(--m3-outline)] bg-[var(--m3-surface-container)] text-xs font-medium text-[var(--hub-ink)] hover:border-[var(--m3-primary)]/60 transition-colors"
                              >
                                {pill.label}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {msg.runTrace && (
                      <InlineRunTraceBar
                        trace={msg.runTrace}
                        dynamicModels={dynamicModels}
                        onOpenFullWaterfall={() =>
                          setTraceSheetState({
                            trace: msg.runTrace!,
                            messageId: msg.id,
                            title: activeConv?.title || msgModelShort,
                          })
                        }
                      />
                    )}

                    {msg.error && (
                      <div
                        role="alert"
                        className="rounded-2xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-sm text-rose-800 dark:text-rose-200 flex flex-wrap items-start justify-between gap-3"
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                          <span className="break-words">{msg.error}</span>
                        </div>
                        {msg.error.toLowerCase().includes('api key') && (
                          <button
                            type="button"
                            onClick={onOpenSettings}
                            className="shrink-0 text-xs font-semibold underline"
                          >
                            Open Settings
                          </button>
                        )}
                        {!msg.content &&
                          !isRunning &&
                          !msg.error.toLowerCase().includes('api key') && (
                            <button
                              type="button"
                              onClick={() => void regenerateAssistantMessage(msg.id)}
                              className="shrink-0 text-xs font-semibold underline"
                            >
                              Try again
                            </button>
                          )}
                      </div>
                    )}
                  </motion.div>
                );
              })}

              {/* Animated Typing Indicator while awaiting stream/tool response */}
              {showTypingIndicator && (
                <div className="max-w-3xl mx-auto">
                  <TypingIndicator
                    label={activeChatMode === 'coding' ? 'Working' : 'Thinking'}
                  />
                </div>
              )}
            </div>

            {/* Interactive Write-Action Confirmation Gate */}
            <AnimatePresence>
              {pendingApproval && (
                <WriteApprovalBanner
                  key={pendingApproval.toolCallId}
                  approval={pendingApproval}
                  onDecision={(resolution) => {
                    triggerHaptic(
                      settings.hapticsEnabled,
                      resolution.decision === 'deny' ? 'warning' : 'success'
                    );
                    resolvePendingApproval(resolution);
                  }}
                />
              )}
            </AnimatePresence>

            {speechNotice && (
              <div className="px-4 pb-1 text-center text-xs text-[var(--hub-muted)]">
                {speechNotice}
              </div>
            )}

            {/* Inline Editable Plan-Then-Execute Card */}
            {pendingPlanDraft && (
              <div className="px-3 sm:px-6 pb-2">
                <div
                  data-testid="execution-plan-card"
                  style={{ borderColor: 'var(--m3-primary)' }}
                  className="max-w-3xl mx-auto hub-glass-card p-3.5 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[var(--hub-ink)]">
                      <ListChecks className="w-4 h-4 text-[var(--m3-primary)]" />
                      <span>Execution Plan — Review &amp; Edit Before Running</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setPendingPlanDraft((curr) =>
                          curr
                            ? {
                                ...curr,
                                steps: [
                                  ...curr.steps,
                                  {
                                    id: `plan_${Date.now()}`,
                                    title: 'Additional step',
                                    done: false,
                                  },
                                ],
                              }
                            : null
                        );
                      }}
                      className="text-xs font-semibold text-[var(--m3-primary)] hover:underline inline-flex items-center gap-1"
                    >
                      <Plus className="w-3 h-3" /> Add step
                    </button>
                  </div>
                  <div className="space-y-1.5">
                    {pendingPlanDraft.steps.map((step, sIdx) => (
                      <div key={step.id} className="flex items-center gap-2">
                        <span className="text-[11px] font-mono text-[var(--hub-muted)] w-5 shrink-0">
                          {sIdx + 1}.
                        </span>
                        <input
                          type="text"
                          value={step.title}
                          onChange={(e) => {
                            const val = e.target.value;
                            setPendingPlanDraft((curr) =>
                              curr
                                ? {
                                    ...curr,
                                    steps: curr.steps.map((st, idx) =>
                                      idx === sIdx ? { ...st, title: val } : st
                                    ),
                                  }
                                : null
                            );
                          }}
                          className="flex-1 min-h-[36px] px-2.5 rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface)] text-xs text-[var(--hub-ink)]"
                        />
                        {pendingPlanDraft.steps.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setPendingPlanDraft((curr) =>
                                curr
                                  ? {
                                      ...curr,
                                      steps: curr.steps.filter((_, idx) => idx !== sIdx),
                                    }
                                  : null
                              )
                            }
                            aria-label="Remove plan step"
                            className="text-[var(--hub-muted)] hover:text-rose-500 p-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setInput(pendingPlanDraft.prompt);
                        setAttachments(pendingPlanDraft.attachments);
                        setPendingPlanDraft(null);
                      }}
                      className="min-h-[36px] px-3 rounded-full text-xs font-medium text-[var(--hub-muted)] hover:text-[var(--hub-ink)]"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const draft = pendingPlanDraft;
                        setPendingPlanDraft(null);
                        void sendMessage(draft.prompt, { attachments: draft.attachments });
                      }}
                      className="workspace-secondary !min-h-[36px]"
                    >
                      Run Direct
                    </button>
                    <button
                      type="button"
                      data-testid="approve-plan-execute-btn"
                      onClick={() => {
                        const draft = pendingPlanDraft;
                        setPendingPlanDraft(null);
                        void sendMessage(buildPlanGuidedPrompt(draft.prompt, draft.steps), {
                          attachments: draft.attachments,
                          displayText: draft.prompt,
                        });
                      }}
                      className="hub-btn-primary !min-h-[36px] !px-4 !text-xs"
                    >
                      Approve &amp; Execute
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Minimal Composer + Suggested Prompt Chips */}
            <form
              onSubmit={handleSend}
              className="chat-composer-shell shrink-0 px-3 sm:px-6 pt-1 pb-2.5 space-y-2"
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept="image/*,.txt,.md,.markdown,.csv,.tsv,.xlsx,.xls,.json,.yaml,.yml,.pdf,.py,.js,.ts,.tsx,.jsx,.html,.css,.sql,.log"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.length) {
                    void handleFilesSelected(e.target.files);
                    e.target.value = '';
                  }
                }}
              />

              {/* Suggested-Prompt Chips above empty composer */}
              {(!activeConv || activeConv.messages.length === 0) && !isRunning && (
                <div
                  data-testid="suggested-prompts-bar"
                  className="max-w-3xl mx-auto flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5"
                >
                  {activeModeMeta.suggestedPrompts.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => void handleQuickPrompt(item.prompt)}
                      className="min-h-[36px] px-3.5 rounded-full border border-[var(--m3-outline)] bg-[var(--m3-surface-container)]/90 text-xs font-medium text-[var(--hub-ink)] hover:border-[var(--m3-primary)]/60 whitespace-nowrap shrink-0 transition-colors"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              )}

              <div className="chat-composer-width max-w-3xl mx-auto relative">
                {/* Upward '+' Action Menu (Attachments, Knowledge Source, Macros, MCP @ / /) */}
                <AnimatePresence>
                  {plusMenuOpen && (
                    <motion.div
                      ref={plusMenuRef}
                      variants={popoverVariants}
                      initial="initial"
                      animate="animate"
                      exit="exit"
                      role="menu"
                      aria-label="Attachments and composer tools"
                      data-testid="composer-plus-menu"
                      className="absolute left-0 bottom-full mb-2 w-72 max-w-[calc(100vw-24px)] rounded-[22px] border border-[var(--m3-outline)] bg-[var(--m3-surface-container-high)]/95 backdrop-blur-xl p-1.5 shadow-xl z-30 space-y-1"
                    >
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setPlusMenuOpen(false);
                          fileInputRef.current?.click();
                        }}
                        className="w-full min-h-[42px] px-3 rounded-xl text-left text-xs font-semibold text-[var(--hub-ink)] hover:bg-[var(--m3-surface-container)] flex items-center gap-2.5"
                      >
                        <Upload className="w-4 h-4 text-[var(--m3-primary)]" />
                        <span>Attach image or file</span>
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        data-testid="macros-picker-btn"
                        onClick={() => {
                          setPlusMenuOpen(false);
                          setMacrosSheetOpen(true);
                        }}
                        className="w-full min-h-[42px] px-3 rounded-xl text-left text-xs font-medium text-[var(--hub-ink)] hover:bg-[var(--m3-surface-container)] flex items-center gap-2.5"
                      >
                        <BookMarked className="w-4 h-4 text-[var(--hub-muted)]" />
                        <span>Saved Prompt Macros</span>
                      </button>

                      {availableResources.length > 0 && (
                        <button
                          type="button"
                          role="menuitem"
                          data-testid="mcp-resource-picker-btn"
                          onClick={() => {
                            setPlusMenuOpen(false);
                            setMcpPickerQuery('');
                            setMcpPickerMode('resource');
                          }}
                          className="w-full min-h-[42px] px-3 rounded-xl text-left text-xs font-medium text-[var(--hub-ink)] hover:bg-[var(--m3-surface-container)] flex items-center gap-2.5"
                        >
                          <AtSign className="w-4 h-4 text-[var(--hub-muted)]" />
                          <span>Attach MCP Resource (@)</span>
                        </button>
                      )}

                      {availablePrompts.length > 0 && (
                        <button
                          type="button"
                          role="menuitem"
                          data-testid="mcp-prompt-picker-btn"
                          onClick={() => {
                            setPlusMenuOpen(false);
                            setMcpPickerQuery('');
                            setMcpPickerMode('prompt');
                          }}
                          className="w-full min-h-[42px] px-3 rounded-xl text-left text-xs font-medium text-[var(--hub-ink)] hover:bg-[var(--m3-surface-container)] flex items-center gap-2.5"
                        >
                          <Terminal className="w-4 h-4 text-[var(--hub-muted)]" />
                          <span>Insert MCP Prompt (/)</span>
                        </button>
                      )}

                      <div className="my-1 border-t border-[var(--m3-outline)]/65" />

                      <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--hub-muted)]">
                        Answer Knowledge Source
                      </div>
                      {KNOWLEDGE_SOURCE_OPTIONS.map(({ id, label, hint, Icon }) => {
                        const selected = activeKnowledgeSource === id;
                        return (
                          <button
                            key={id}
                            type="button"
                            role="menuitemradio"
                            aria-checked={selected}
                            data-testid={`source-chip-${id}`}
                            onClick={() => {
                              triggerHaptic(settings.hapticsEnabled, 'light');
                              setKnowledgeSource(id);
                              setPlusMenuOpen(false);
                            }}
                            style={
                              selected
                                ? {
                                    backgroundColor: 'var(--m3-primary-container)',
                                    color: 'var(--m3-on-primary-container)',
                                  }
                                : undefined
                            }
                            className="w-full min-h-[40px] px-3 py-1.5 rounded-xl text-left flex items-center justify-between gap-2 text-[var(--hub-ink)] hover:bg-[var(--m3-surface-container)] transition-colors"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <Icon className="w-3.5 h-3.5 shrink-0" />
                              <div className="min-w-0">
                                <div className="text-xs font-semibold truncate">{label}</div>
                                <div className="text-[10px] opacity-75 truncate">{hint}</div>
                              </div>
                            </div>
                            {selected && <Check className="w-3.5 h-3.5 shrink-0" />}
                          </button>
                        );
                      })}
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Upward MCP Resource (@) & Prompt (/) Picker Popover */}
                <AnimatePresence>
                  {mcpPickerMode && (
                    <motion.div
                      variants={popoverVariants}
                      initial="initial"
                      animate="animate"
                      exit="exit"
                      data-testid={`mcp-${mcpPickerMode}-popover`}
                      className="absolute left-0 bottom-full mb-2 w-80 max-w-[calc(100vw-24px)] max-h-64 overflow-y-auto rounded-[22px] border border-[var(--m3-outline)] bg-[var(--m3-surface-container-high)]/95 backdrop-blur-xl p-1.5 shadow-xl z-30"
                    >
                      <div className="flex items-center justify-between px-3 py-1.5">
                        <span className="text-[11px] font-semibold text-[var(--hub-muted)]">
                          {mcpPickerMode === 'resource'
                            ? 'Attach MCP Resource (@)'
                            : 'Insert MCP Prompt (/)'}
                        </span>
                        <button
                          type="button"
                          onClick={() => setMcpPickerMode(null)}
                          aria-label="Close MCP picker"
                          className="text-[var(--hub-muted)] hover:text-[var(--hub-ink)]"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {mcpBusy && (
                        <div className="px-3 py-2 text-xs text-[var(--m3-primary)] inline-flex items-center gap-1.5">
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Fetching from MCP server...</span>
                        </div>
                      )}

                      {mcpPickerMode === 'resource' ? (
                        filteredMcpResources.length === 0 ? (
                          <div className="px-3 py-2 text-xs text-[var(--hub-muted)]">
                            No matching MCP resources found.
                          </div>
                        ) : (
                          filteredMcpResources.map(({ server, resource }) => (
                            <button
                              key={`${server.id}:${resource.uri}`}
                              type="button"
                              onClick={() => void handleSelectMcpResource(server, resource)}
                              className="w-full min-h-[44px] px-3 py-2 rounded-xl text-left hover:bg-[var(--m3-surface-container)] transition-colors"
                            >
                              <div className="text-xs font-semibold text-[var(--hub-ink)] truncate">
                                @{resource.name}
                              </div>
                              <div className="text-[11px] text-[var(--hub-muted)] font-mono truncate">
                                {server.name} · {resource.uri}
                              </div>
                            </button>
                          ))
                        )
                      ) : filteredMcpPrompts.length === 0 ? (
                        <div className="px-3 py-2 text-xs text-[var(--hub-muted)]">
                          No matching MCP prompts found.
                        </div>
                      ) : (
                        filteredMcpPrompts.map(({ server, prompt }) => (
                          <button
                            key={`${server.id}:${prompt.name}`}
                            type="button"
                            onClick={() => void handleSelectMcpPrompt(server, prompt)}
                            className="w-full min-h-[44px] px-3 py-2 rounded-xl text-left hover:bg-[var(--m3-surface-container)] transition-colors"
                          >
                            <div className="text-xs font-semibold text-[var(--hub-ink)] truncate">
                              /{prompt.name}
                            </div>
                            <div className="text-[11px] text-[var(--hub-muted)] truncate">
                              {server.name}
                              {prompt.description ? ` · ${prompt.description}` : ''}
                            </div>
                          </button>
                        ))
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>

                <div className="chat-composer border px-3.5 pt-2.5 pb-2 space-y-1.5">
                  {uploadError && (
                    <div className="text-xs text-rose-600 dark:text-rose-400 px-1">
                      {uploadError}
                    </div>
                  )}

                  {attachments.length > 0 && (
                    <div className="flex flex-wrap gap-2 px-1">
                      {attachments.map((att) => (
                        <div
                          key={att.id}
                          className="relative flex items-center gap-2 rounded-2xl border border-[var(--m3-outline)] bg-[var(--m3-surface)] pl-2 pr-1.5 py-1.5 text-xs text-[var(--hub-ink)]"
                        >
                          {att.kind === 'image' && att.previewUrl ? (
                            <img
                              src={att.previewUrl}
                              alt={att.name}
                              className="w-8 h-8 rounded-lg object-cover shrink-0"
                            />
                          ) : (
                            <FileText className="w-4 h-4 text-[var(--hub-muted)] shrink-0" />
                          )}
                          <div className="min-w-0 max-w-[140px]">
                            <button
                              type="button"
                              className="truncate font-medium underline max-w-full"
                              onClick={() => setPreviewAttachment(att.id)}
                            >
                              {att.name}
                            </button>
                            <div className="text-[10px] text-[var(--hub-muted)]">
                              {formatFileSize(att.size)}
                            </div>
                          </div>
                          {isTabularAttachment(att) && (
                            <button
                              type="button"
                              onClick={() => handleAnalyzeDatasetAttachment(att)}
                              title="Open tabular explorer in Canvas"
                              className="min-h-[24px] px-2 rounded-full bg-[var(--m3-primary)] text-white text-[10px] font-semibold inline-flex items-center gap-1"
                            >
                              <FileSpreadsheet className="w-3 h-3" />
                              <span>Analyze</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleRemoveAttachment(att.id)}
                            aria-label={`Remove ${att.name}`}
                            className="min-h-[26px] min-w-[26px] rounded-full flex items-center justify-center text-[var(--hub-muted)] hover:text-rose-600"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {selectedAttachment && (
                    <section className="rounded-xl border border-[var(--m3-outline)] p-2 space-y-2 text-xs">
                      <div className="flex justify-between gap-2">
                        <strong className="truncate">{selectedAttachment.name}</strong>
                        <button
                          type="button"
                          className="underline"
                          onClick={() => setPreviewAttachment(null)}
                        >
                          Close preview
                        </button>
                      </div>
                      {selectedAttachment.kind === 'image' && selectedAttachment.previewUrl ? (
                        <img
                          src={selectedAttachment.previewUrl}
                          alt={selectedAttachment.name}
                          className="max-h-40 object-contain"
                        />
                      ) : (
                        <pre className="max-h-32 overflow-auto whitespace-pre-wrap break-words">
                          {selectedAttachment.textContent?.slice(0, 5000) ||
                            'No text preview available.'}
                        </pre>
                      )}
                    </section>
                  )}

                  {shouldOfferProPlan(input, activeChatMode) &&
                    !planMode &&
                    !pendingPlanDraft && (
                      <div className="px-1 flex items-center justify-between gap-2 text-[11px] text-[var(--hub-muted)]">
                        <span>Multi-step Pro task detected — want to review a plan first?</span>
                        <button
                          type="button"
                          onClick={() => setPlanMode(true)}
                          className="font-semibold text-[var(--m3-primary)] hover:underline shrink-0"
                        >
                          Enable Plan Mode
                        </button>
                      </div>
                    )}

                  <textarea
                    ref={composerRef}
                    rows={1}
                    value={input}
                    onChange={(e) => handleComposerChange(e.target.value)}
                    onPaste={(e) => {
                      const files = Array.from(e.clipboardData?.files ?? []);
                      if (files.length > 0) {
                        void handleFilesSelected(files);
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape' && mcpPickerMode) {
                        setMcpPickerMode(null);
                        return;
                      }
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        void handleSend();
                      }
                    }}
                    placeholder={
                      isListening
                        ? 'Listening...'
                        : activeChatMode === 'study'
                          ? 'Ask anything to study, quiz, or outline...'
                          : activeChatMode === 'general'
                            ? 'Ask a question or start writing…'
                            : activeChatMode === 'coding'
                              ? 'Describe what to inspect, build, or fix…'
                              : `Ask ${activeAgent.name}… (@, /)`
                    }
                    aria-label="Chat message input"
                    className="w-full min-h-[44px] max-h-36 px-1.5 py-1.5 leading-[22px] bg-transparent text-[15px] text-[var(--hub-ink)] placeholder:text-[var(--hub-muted)] resize-none focus:outline-none"
                  />

                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <button
                        ref={plusButtonRef}
                        type="button"
                        data-testid="composer-plus-btn"
                        aria-haspopup="menu"
                        aria-expanded={plusMenuOpen}
                        aria-label="Attachments, knowledge source, and tools"
                        onClick={() => setPlusMenuOpen((v) => !v)}
                        className="min-h-[38px] min-w-[38px] rounded-full border border-[var(--m3-outline)] bg-[var(--m3-surface-container)] flex items-center justify-center shrink-0 text-[var(--hub-ink)] hover:bg-[var(--m3-surface-container-high)] transition-colors"
                      >
                        <Plus className="w-4 h-4" />
                      </button>

                      {activeKnowledgeSource !== 'auto' && (
                        <button
                          type="button"
                          data-testid="source-menu-trigger"
                          onClick={() => setPlusMenuOpen(true)}
                          style={{
                            backgroundColor: 'var(--m3-primary-container)',
                            color: 'var(--m3-on-primary-container)',
                            borderColor: 'var(--m3-primary)',
                          }}
                          className="min-h-[34px] px-2.5 rounded-full border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <activeSourceOption.Icon className="w-3.5 h-3.5 shrink-0" />
                          <span>{activeSourceOption.shortLabel}</span>
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={handleToggleVoiceDictation}
                        aria-label={isListening ? 'Stop voice dictation' : 'Voice dictation'}
                        style={
                          isListening
                            ? {
                                backgroundColor: 'var(--m3-primary-container)',
                                color: 'var(--m3-on-primary-container)',
                              }
                            : undefined
                        }
                        className={`min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center shrink-0 transition-colors ${
                          isListening
                            ? 'animate-pulse'
                            : 'text-[var(--hub-muted)] hover:text-[var(--hub-ink)] hover:bg-[var(--m3-surface-container-high)]'
                        }`}
                      >
                        {isListening ? (
                          <MicOff className="w-5 h-5" />
                        ) : (
                          <Mic className="w-5 h-5" />
                        )}
                      </button>

                      {isRunning ? (
                        <button
                          type="button"
                          onClick={() => {
                            triggerHaptic(settings.hapticsEnabled, 'warning');
                            stopRun();
                          }}
                          aria-label="Stop generation"
                          className="min-h-[40px] px-4 rounded-full bg-rose-600 hover:bg-rose-700 text-white font-semibold text-xs inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors"
                        >
                          <Square aria-hidden="true" className="w-3.5 h-3.5 fill-current" />
                          <span>Stop</span>
                        </button>
                      ) : (
                        <button
                          type="submit"
                          disabled={!input.trim() && attachments.length === 0}
                          aria-label="Send message"
                          style={
                            input.trim() || attachments.length > 0
                              ? { background: 'var(--hub-button-gradient)', color: '#FFFFFF' }
                              : undefined
                          }
                          className="chat-send min-h-[40px] min-w-[44px] px-4 flex items-center justify-center gap-1.5 shrink-0"
                        >
                          <span>Send</span>
                          <ArrowUp aria-hidden="true" className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </form>
          </>
        )}
      </div>

      {/* Pro Coding & Document Canvas Split Pane / Mobile Sheet */}
      {canvasOpen && canvasSaveFailed && (
        <div
          role="alert"
          className="absolute bottom-20 right-4 z-50 rounded-xl bg-rose-700 text-white p-3 text-xs"
        >
          Canvas autosave failed. Export your work to retain a copy.
        </div>
      )}
      {canvasOpen && reviewMessage && <PullRequestDiffPanel key={reviewId} message={reviewMessage}
        context={{agent:activeAgent, servers, settings, project:activeProject}} close={()=>setCanvasOpen(false)}/>}
      <ProCanvasPanel
        key={JSON.stringify([canvasScope, activeConversationId])}
        open={canvasOpen && !reviewMessage}
        artifact={canvasArtifact}
        storageScope={JSON.stringify([canvasScope, activeConversationId])}
        isRunning={isRunning}
        githubConnected={Boolean(
          servers.find((s) => s.presetId === 'github' || s.id === 'srv_github')?.status ===
            'connected'
        )}
        onRequestConnectGithub={() => setGithubConnectOpen(true)}
        onChangeArtifact={setCanvasArtifact}
        onSaveDraft={saveCanvasDraft}
        onAskCanvasAction={(promptText, label) => {
          void handleQuickPrompt(promptText, label);
        }}
        onClose={() => {
          saveCanvasDraft();
          setCanvasOpen(false);
        }}
      />

      <CodeWorkspaceDrawer
        open={codeWorkspaceOpen}
        onClose={() => setCodeWorkspaceOpen(false)}
        session={activeConv?.codingSession}
        dynamicModels={dynamicModels}
        isRunning={isRunning}
        activePlanMessageId={latestCodingPlanMessageId}
        onApprovePlan={(id) => void approveCodingPlan(id)}
        onAcceptDiff={(path) => void acceptWorkspaceDiff(path)}
        onRejectDiff={(path) => void rejectWorkspaceDiff(path)}
        onRevertCheckpoint={(cpId) => void revertWorkspaceCheckpoint(cpId)}
        onOpenPreviewInCanvas={(artifactJson) => {
          const parsed = parseAppArtifactBlock('artifact-app', artifactJson);
          if (!parsed) return;
          setCanvasArtifact({
            kind: 'app',
            id: `workspace_${activeConv?.id ?? 'code'}`,
            title: parsed.title,
            spec: parsed,
          });
          setCodeWorkspaceOpen(false);
          setCanvasOpen(true);
        }}
      />

      <QuickConnectSheet
        presetId={githubConnectOpen ? 'github' : null}
        server={servers.find((s) => s.presetId === 'github' || s.id === 'srv_github')}
        onClose={() => setGithubConnectOpen(false)}
      />

      {/* Dedicated Model Switcher Sheet */}
      {(modelSheetOpen || roleSheet) && (
        <ModelSwitcherSheet
          key={roleSheet ?? 'chat'}
          open
          onClose={() => {
            setModelSheetOpen(false);
            setRoleSheet(null);
          }}
          dynamicModels={dynamicModels}
          activeModelId={
            roleSheet
              ? resolveCodingRoleModel(
                  roleSheet,
                  codeOrchestration,
                  orchestratorModels,
                  activeModel.id
                ).model.id
              : activeModel.id
          }
          providerKeys={providerKeys}
          manualModelOverrides={settings.manualModelOverrides ?? []}
          preferredRoutes={settings.preferredRoutes ?? {}}
          providerValidation={providerValidation}
          modelFailures={modelFailures}
          codingRole={roleSheet ?? undefined}
          roleIsAutomatic={Boolean(roleSheet && !codeOrchestration.roles[roleSheet])}
          catalogRefreshing={validatingKeys}
          onUseAutomatic={roleSheet ? () => setCodeRoleAssignment(roleSheet, null) : undefined}
          onToggleManualOverride={toggleManualModelOverride}
          onSelectPreferredRoute={setPreferredRoute}
          onSelectModel={
            roleSheet ? (modelId) => setCodeRoleAssignment(roleSheet, modelId) : setActiveModel
          }
          onRefresh={syncModels}
          onOpenSettings={onOpenSettings}
        />
      )}

      {/* Dedicated Agent & Effort Switcher Sheet */}
      <AgentSwitcherSheet
        open={agentSheetOpen}
        onClose={() => setAgentSheetOpen(false)}
        agents={agents}
        activeAgentId={activeAgent.id}
        activeEffort={activeEffort}
        onSelectAgent={setActiveAgent}
        onSelectEffort={setActiveEffort}
      />

      <HistorySheet
        open={historyOpen}
        isSynced={Boolean(authUser)}
        onClose={() => setHistoryOpen(false)}
        conversations={conversations}
        activeConversationId={activeConv?.id ?? null}
        onSelect={selectConversation}
        onNewChat={handleStartFreshChat}
        onRename={renameConversation}
        onDelete={deleteConversation}
      />

      <SavedNotesModal
        open={vaultOpen}
        isSynced={Boolean(authUser)}
        notes={savedStudyNotes}
        onClose={() => setVaultOpen(false)}
        onOpenReader={(note) =>
          setReaderState({
            title: note.title,
            content: note.content,
            modelLabel: note.modelLabel,
          })
        }
        onOpenFlashcards={(note) => openFlashcardsFromText(note.title, note.content)}
        onDeleteNote={removeSavedStudyNote}
      />

      <AnimatePresence>
        {readerState && (
          <StudyReaderModal
            open={Boolean(readerState)}
            title={readerState.title}
            content={readerState.content}
            modelLabel={readerState.modelLabel}
            citations={readerState.citations}
            onClose={() => setReaderState(null)}
            onAskFollowUp={() => {
              setInput('Follow-up question on the previous study notes: ');
              setTimeout(() => composerRef.current?.focus(), 60);
            }}
            onOpenFlashcards={() => {
              const target = readerState;
              if (target) openFlashcardsFromText(target.title, target.content);
            }}
            onOpenQuiz={() => {
              const target = readerState;
              if (target) openQuizFromText(target.title, target.content);
            }}
          />
        )}
      </AnimatePresence>

      {flashcardsState && (
        <StudyFlashcardsModal
          open={Boolean(flashcardsState)}
          title={flashcardsState.title}
          cards={flashcardsState.cards}
          onClose={() => setFlashcardsState(null)}
          onGenerateDeepDeck={() => {
            const source = flashcardsState.sourceText;
            setFlashcardsState(null);
            void handleQuickPrompt(
              buildFlashcardsGenerationPrompt(source),
              'Generate 6 active-recall flashcards from these notes'
            );
          }}
        />
      )}

      {quizState && (
        <StudyQuizModal
          open={Boolean(quizState)}
          title={quizState.title}
          questions={quizState.questions}
          onClose={() => setQuizState(null)}
          onGenerateAiQuiz={() => {
            const source = quizState.sourceText;
            setQuizState(null);
            void handleQuickPrompt(
              buildQuizGenerationPrompt(source),
              'Create a 4-question practice quiz from these notes'
            );
          }}
          onReviewMistakes={(missedSummary) => {
            setQuizState(null);
            void handleQuickPrompt(
              buildQuickStudyActionPrompt('review_mistakes', missedSummary),
              'Review the quiz questions I missed'
            );
          }}
        />
      )}

      <BottomSheet
        open={Boolean(promptArgsTarget)}
        onClose={() => setPromptArgsTarget(null)}
        title={promptArgsTarget ? `/${promptArgsTarget.prompt.name}` : 'Prompt Arguments'}
        subtitle={
          promptArgsTarget?.prompt.description ?? 'Provide arguments for this MCP prompt'
        }
      >
        {promptArgsTarget && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void executeGetMcpPrompt(
                promptArgsTarget.server,
                promptArgsTarget.prompt,
                promptArgsValues
              );
            }}
            className="space-y-3"
          >
            {(promptArgsTarget.prompt.arguments ?? []).map((arg) => (
              <div key={arg.name}>
                <label className="block text-xs font-medium text-[var(--hub-muted)] mb-1">
                  {arg.name} {arg.required ? '*' : '(optional)'}
                </label>
                <input
                  type="text"
                  required={Boolean(arg.required)}
                  value={promptArgsValues[arg.name] ?? ''}
                  onChange={(e) =>
                    setPromptArgsValues((prev) => ({ ...prev, [arg.name]: e.target.value }))
                  }
                  placeholder={arg.description ?? `Enter ${arg.name}`}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface)] text-sm text-[var(--hub-ink)]"
                />
              </div>
            ))}
            <button
              type="submit"
              disabled={mcpBusy}
              className="hub-btn-primary w-full !min-h-[46px]"
            >
              {mcpBusy ? 'Loading prompt...' : 'Insert into Composer'}
            </button>
          </form>
        )}
      </BottomSheet>

      <RunTraceSheet
        open={Boolean(traceSheetState)}
        trace={inspectedTrace ?? null}
        docked={dockTrace}
        messageTitle={traceSheetState?.title}
        dynamicModels={dynamicModels}
        conversationTraces={conversationTraces}
        onSelectTrace={(entry) =>
          setTraceSheetState({
            trace: entry.trace,
            title: entry.label,
            messageId: entry.id,
          })
        }
        onRetryToolCall={retryToolCall}
        onClose={() => setTraceSheetState(null)}
      />

      <PromptMacrosSheet
        open={macrosSheetOpen}
        macros={savedPrompts}
        onClose={() => setMacrosSheetOpen(false)}
        onInsertMacro={(resolved) => {
          setInput((prev) => (prev.trim() ? `${prev.trim()}\n\n${resolved}` : resolved));
          setTimeout(() => composerRef.current?.focus(), 40);
        }}
        onSaveMacro={savePromptMacro}
        onDeleteMacro={deletePromptMacro}
      />

      <ProjectsModal
        open={projectsModalOpen}
        onClose={() => setProjectsModalOpen(false)}
        projects={projects}
        activeProjectId={activeConv?.projectId ?? null}
        agents={agents}
        servers={servers}
        onSelectProject={(projectId) => setConversationProject(projectId)}
        onSaveProject={saveProject}
        onDeleteProject={deleteProject}
      />

      <CommandPaletteModal
        open={commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
        savedPrompts={savedPrompts}
        servers={servers}
        projects={projects}
        onInsertPrompt={(text) => {
          setInput((prev) => (prev.trim() ? `${prev.trim()} ${text}` : text));
          setTimeout(() => composerRef.current?.focus(), 40);
        }}
        onSwitchMode={(mode) => setChatMode(mode)}
        onSelectProject={(projectId) => setConversationProject(projectId)}
        onStartNewChat={handleStartFreshChat}
        onToggleCompare={() => setCompareEnabled((v) => !v)}
        onOpenTrace={() => {
          if (conversationTraces[0]) {
            setTraceSheetState({
              trace: conversationTraces[conversationTraces.length - 1].trace,
              title: conversationTraces[conversationTraces.length - 1].label,
            });
          }
        }}
        onOpenCanvas={handleToggleHeaderCanvas}
      />
    </div>
  );
}
