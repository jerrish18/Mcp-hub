import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHAT_MODE_ORDER,
  CHAT_MODES_META,
  shouldShowChatModePicker,
} from './chatUiHelpers';

test('CHAT_MODE_ORDER defines all four required modes in order', () => {
  assert.deepEqual(CHAT_MODE_ORDER, ['general', 'professional', 'study', 'coding']);
  for (const mode of CHAT_MODE_ORDER) {
    const meta = CHAT_MODES_META[mode];
    assert.ok(meta.label.length > 0);
    assert.ok(meta.description.length > 0);
    assert.ok(meta.suggestedPrompts.length >= 2);
  }
});

test('shouldShowChatModePicker shows on fresh empty conversation until mode is picked', () => {
  assert.equal(
    shouldShowChatModePicker({
      messageCount: 0,
      pickedConversationIds: {},
      activeConversationId: 'conv_1',
      compareResultsCount: 0,
      hasPendingPlanDraft: false,
    }),
    true
  );

  assert.equal(
    shouldShowChatModePicker({
      messageCount: 0,
      pickedConversationIds: { conv_1: true },
      activeConversationId: 'conv_1',
      compareResultsCount: 0,
      hasPendingPlanDraft: false,
    }),
    false
  );
});

test('shouldShowChatModePicker bypasses picker when messages or drafts already exist', () => {
  assert.equal(
    shouldShowChatModePicker({
      messageCount: 2,
      pickedConversationIds: {},
      activeConversationId: 'conv_1',
      compareResultsCount: 0,
      hasPendingPlanDraft: false,
    }),
    false
  );

  assert.equal(
    shouldShowChatModePicker({
      messageCount: 0,
      pickedConversationIds: {},
      activeConversationId: 'conv_1',
      compareResultsCount: 1,
      hasPendingPlanDraft: false,
    }),
    false
  );

  assert.equal(
    shouldShowChatModePicker({
      messageCount: 0,
      pickedConversationIds: {},
      activeConversationId: 'conv_1',
      compareResultsCount: 0,
      hasPendingPlanDraft: true,
    }),
    false
  );
});

import {
  deriveLiveRunProgress,
  getSelectedNewChatShortcut,
  NEW_CHAT_SHORTCUTS,
} from './chatUiHelpers';

test('NEW_CHAT_SHORTCUTS maps Chat, Code, Tools cleanly without hiding Study mode', () => {
  assert.deepEqual(
    NEW_CHAT_SHORTCUTS.map((s) => s.id),
    ['chat', 'code', 'tools']
  );
  assert.equal(getSelectedNewChatShortcut('general'), 'chat');
  assert.equal(getSelectedNewChatShortcut('coding'), 'code');
  assert.equal(getSelectedNewChatShortcut('professional'), 'tools');
  assert.equal(getSelectedNewChatShortcut('study'), null);
});

test('deriveLiveRunProgress returns null when idle or plain chat without run trace/tools, and reflects real state when present', () => {
  assert.equal(
    deriveLiveRunProgress({ isRunning: false, messages: [], pendingApproval: null }),
    null
  );

  assert.equal(
    deriveLiveRunProgress({
      isRunning: false,
      messages: [
        { id: 'u1', role: 'user', content: 'Hi', createdAt: 1 },
        { id: 'a1', role: 'assistant', content: 'Hello!', createdAt: 2 },
      ],
      pendingApproval: null,
    }),
    null
  );

  const liveProgress = deriveLiveRunProgress({
    isRunning: true,
    messages: [
      { id: 'u1', role: 'user', content: 'Create note', createdAt: 1 },
      {
        id: 'a1',
        role: 'assistant',
        content: '',
        isStreaming: true,
        toolCalls: [
          {
            id: 'tc1',
            serverId: 'srv_sandbox',
            serverName: 'Workspace Sandbox',
            toolName: 'workspace_create_note',
            arguments: { title: 'Test' },
            isReadOnly: false,
            startedAt: 1,
            status: 'pending_approval',
          },
        ],
        createdAt: 2,
      },
    ],
    pendingApproval: {
      toolCallId: 'tc1',
      serverId: 'srv_sandbox',
      serverName: 'Workspace Sandbox',
      toolName: 'workspace_create_note',
      qualifiedKey: 'srv_sandbox:workspace_create_note',
      arguments: { title: 'Test' },
    },
  });

  assert.ok(liveProgress);
  assert.equal(liveProgress.isLive, true);
  assert.equal(liveProgress.headline, 'Awaiting write approval');
  assert.ok(liveProgress.steps.some((s) => s.stage === 'Tool' && s.label === 'workspace_create_note'));
  assert.ok(liveProgress.steps.some((s) => s.stage === 'Approval' && s.status === 'waiting'));
});
