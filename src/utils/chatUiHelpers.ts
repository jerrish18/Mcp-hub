import type { ChatMessage, ChatMode, PendingApproval } from '../types';

export interface ChatModeVisualMeta {
  id: ChatMode;
  label: string;
  shortLabel: string;
  tagline: string;
  description: string;
  accentHex: string;
  accentTintBg: string;
  badgeText: string;
  suggestedPrompts: Array<{ label: string; prompt: string }>;
}

export const CHAT_MODES_META: Record<ChatMode, ChatModeVisualMeta> = {
  general: {
    id: 'general',
    label: 'General',
    shortLabel: 'General',
    tagline: 'Calm everyday AI',
    description: 'Clear conversation, writing, planning, and fast synthesis without tool noise.',
    accentHex: 'var(--m3-primary)',
    accentTintBg: 'var(--m3-primary-container)',
    badgeText: 'Direct',
    suggestedPrompts: [
      {
        label: 'Plan my week clearly',
        prompt: 'Help me organize a calm, realistic weekly routine for deep work and rest.',
      },
      {
        label: 'Draft a crisp follow-up',
        prompt: 'Write a polite, clear email following up on a project timeline update.',
      },
      {
        label: 'Compare tradeoffs',
        prompt: 'Summarize the key pros, cons, and decision criteria for choosing between REST and GraphQL.',
      },
    ],
  },
  professional: {
    id: 'professional',
    label: 'Pro',
    shortLabel: 'Pro',
    tagline: 'MCP tools & Canvas',
    description: 'Run connected MCP servers, enforce write approvals, and build Decks, Sheets & Web Canvas.',
    accentHex: 'var(--m3-primary)',
    accentTintBg: 'var(--m3-primary-container)',
    badgeText: 'Tools + Canvas',
    suggestedPrompts: [
      {
        label: 'Sprint Taskboard App',
        prompt: 'Build a multi-file web app Sprint Taskboard (index.html, styles.css, app.js) ready for Pro Canvas IDE and GitHub sync.',
      },
      {
        label: 'Executive Deck (.PPTX)',
        prompt: 'Build a 4-slide Q3 executive presentation deck (.pptx) with KPI metrics and rollout milestones.',
      },
      {
        label: 'Financial Forecast (.XLSX)',
        prompt: 'Generate a multi-sheet Q3 financial Excel workbook (.xlsx) with P&L and department budgets.',
      },
      {
        label: 'Sprint Note (Write Tool)',
        prompt: 'Create a note titled "Sprint Checklist" with my MCP testing priorities.',
      },
    ],
  },
  study: {
    id: 'study',
    label: 'Study',
    shortLabel: 'Study',
    tagline: 'Mastery & active recall',
    description: 'Structured explanations, Mermaid diagrams, flashcards, quizzes, Focus Reader & Pomodoro timer.',
    accentHex: 'var(--hub-secondary)',
    accentTintBg: 'var(--hub-secondary-container)',
    badgeText: 'Study Suite',
    suggestedPrompts: [
      {
        label: 'Transformer self-attention',
        prompt: 'Teach me how Transformer self-attention works with a visual flowchart diagram and formulas.',
      },
      {
        label: 'Heart anatomy guide',
        prompt: 'Show me real web images and a flowchart explaining human heart anatomy.',
      },
      {
        label: 'Gradient descent quiz',
        prompt: 'Create a quick quiz to test my intuition on gradient descent and backpropagation.',
      },
      {
        label: 'TCP vs UDP flashcards',
        prompt: 'Create flashcards comparing TCP and UDP with memory hooks.',
      },
    ],
  },
  coding: {
    id: 'coding',
    label: 'Code',
    shortLabel: 'Code',
    tagline: 'Inspect · Plan · Build · Verify',
    description: 'Multi-model Architect, Coder & Reviewer orchestration with sandbox file diffs and verification.',
    accentHex: 'var(--m3-primary)',
    accentTintBg: 'var(--m3-primary-container)',
    badgeText: 'Orchestrator',
    suggestedPrompts: [
      {
        label: 'Build interactive dashboard',
        prompt: 'Build a responsive project dashboard with a runnable HTML, CSS, and JavaScript preview.',
      },
      {
        label: 'Audit codebase & tests',
        prompt: 'Inspect the repository and existing tests. Identify the highest-impact correctness issue and suggest a focused fix.',
      },
      {
        label: 'Refactor with verification',
        prompt: 'Design and implement a modular TypeScript state store with unit tests and walkthrough review.',
      },
    ],
  },
};

export const CHAT_MODE_ORDER: ChatMode[] = ['general', 'professional', 'study', 'coding'];

export type NewChatShortcutId = 'chat' | 'code' | 'tools';

export const NEW_CHAT_SHORTCUTS: Array<{
  id: NewChatShortcutId;
  label: string;
  mode: ChatMode;
  hint: string;
}> = [
  { id: 'chat', label: 'Chat', mode: 'general', hint: 'Direct conversation' },
  { id: 'code', label: 'Code', mode: 'coding', hint: 'Plan, edit & verify' },
  { id: 'tools', label: 'Tools', mode: 'professional', hint: 'Connected MCP tools' },
];

export function getSelectedNewChatShortcut(chatMode: ChatMode): NewChatShortcutId | null {
  switch (chatMode) {
    case 'general':
      return 'chat';
    case 'coding':
      return 'code';
    case 'professional':
      return 'tools';
    case 'study':
      return null;
  }
}

export interface LiveRunStepSummary {
  id: string;
  stage: 'Plan' | 'Tool' | 'Approval' | 'Result';
  label: string;
  detail?: string;
  status: 'active' | 'done' | 'waiting' | 'error';
}

export interface LiveRunProgressSummary {
  headline: string;
  isLive: boolean;
  steps: LiveRunStepSummary[];
}

/**
 * Derives actual run progress strictly from observed conversation state.
 * Returns null when there are no real run steps, plans, tool calls, or approvals—never faking activity.
 */
export function deriveLiveRunProgress(params: {
  isRunning: boolean;
  messages: ChatMessage[];
  pendingApproval: Omit<PendingApproval, 'resolve'> | PendingApproval | null;
}): LiveRunProgressSummary | null {
  const { isRunning, messages, pendingApproval } = params;
  if (messages.length === 0 && !pendingApproval) return null;

  const latestAssistant = [...messages].reverse().find((m) => m.role === 'assistant');
  if (!latestAssistant && !pendingApproval && !isRunning) return null;

  const steps: LiveRunStepSummary[] = [];

  if (latestAssistant?.codingPlan) {
    const plan = latestAssistant.codingPlan;
    const completed = plan.tasks.filter((t) => t.status === 'completed').length;
    steps.push({
      id: `plan-${plan.id}`,
      stage: 'Plan',
      label: plan.summary || 'Coding Plan',
      detail: `${completed}/${plan.tasks.length} tasks · ${plan.phase.replace('_', ' ')}`,
      status:
        plan.phase === 'failed'
          ? 'error'
          : plan.phase === 'completed'
            ? 'done'
            : plan.phase === 'awaiting_approval' || plan.phase === 'paused'
              ? 'waiting'
              : 'active',
    });
  }

  if (latestAssistant?.toolCalls?.length) {
    for (const tc of latestAssistant.toolCalls.slice(-5)) {
      steps.push({
        id: `tool-${tc.id}`,
        stage: 'Tool',
        label: tc.toolName,
        detail: `${tc.serverName} · ${tc.status === 'pending_approval' ? 'awaiting approval' : tc.status}`,
        status:
          tc.status === 'success'
            ? 'done'
            : tc.status === 'error' || tc.status === 'denied' || tc.status === 'cancelled'
              ? 'error'
              : tc.status === 'pending_approval'
                ? 'waiting'
                : 'active',
      });
    }
  }

  if (pendingApproval) {
    steps.push({
      id: `approval-${pendingApproval.toolCallId}`,
      stage: 'Approval',
      label: pendingApproval.toolName,
      detail: `${pendingApproval.serverName} · Waiting for confirmation`,
      status: 'waiting',
    });
  }

  if (latestAssistant) {
    if (latestAssistant.error) {
      steps.push({
        id: `result-${latestAssistant.id}`,
        stage: 'Result',
        label: 'Run interrupted',
        detail: latestAssistant.error,
        status: 'error',
      });
    } else if (!latestAssistant.isStreaming && latestAssistant.content.trim()) {
      steps.push({
        id: `result-${latestAssistant.id}`,
        stage: 'Result',
        label: 'Response completed',
        detail: latestAssistant.runTrace
          ? `${latestAssistant.runTrace.durationMs}ms`
          : undefined,
        status: 'done',
      });
    } else if (isRunning || latestAssistant.isStreaming) {
      steps.push({
        id: `result-live-${latestAssistant.id}`,
        stage: 'Result',
        label: pendingApproval ? 'Paused for approval' : 'Streaming response…',
        status: pendingApproval ? 'waiting' : 'active',
      });
    }
  } else if (isRunning) {
    steps.push({
      id: 'run-starting',
      stage: 'Result',
      label: 'Starting model turn…',
      status: 'active',
    });
  }

  if (steps.length === 0) return null;

  // Only show the side progress panel when actual tool/plan/approval/active work occurred
  const hasRichRunActivity =
    isRunning ||
    Boolean(pendingApproval) ||
    Boolean(latestAssistant?.codingPlan) ||
    Boolean(latestAssistant?.toolCalls?.length) ||
    Boolean(latestAssistant?.runTrace?.steps?.length);

  if (!hasRichRunActivity) return null;

  const headline = pendingApproval
    ? 'Awaiting write approval'
    : isRunning
      ? 'Run in progress'
      : latestAssistant?.error
        ? 'Run stopped with issue'
        : 'Latest run summary';

  return {
    headline,
    isLive: isRunning || Boolean(pendingApproval),
    steps,
  };
}

export interface ShouldShowModePickerParams {
  messageCount: number;
  pickedConversationIds: Record<string, boolean>;
  activeConversationId: string | null;
  compareResultsCount: number;
  hasPendingPlanDraft: boolean;
}

/**
 * Determines whether the pre-chat 4-mode picker should appear for the current conversation.
 * Existing conversations with messages, active compare sessions, or pending plan drafts skip straight to chat.
 */
export function shouldShowChatModePicker(params: ShouldShowModePickerParams): boolean {
  if (params.messageCount > 0) return false;
  if (params.compareResultsCount > 0) return false;
  if (params.hasPendingPlanDraft) return false;
  const key = params.activeConversationId ?? '__new__';
  return !params.pickedConversationIds[key];
}
