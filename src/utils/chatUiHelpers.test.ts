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
