import type { ChatMode } from '../types';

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
