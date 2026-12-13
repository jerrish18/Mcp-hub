import test from 'node:test';
import assert from 'node:assert/strict';
import type { ModelConfig } from '../types';
import {
  getConversationDraft,
  getModelCapabilitySummary,
  setConversationDraft,
} from './modelCapabilities';

test('getModelCapabilitySummary exposes Web Search only on Gemini routes', () => {
  const geminiModel: ModelConfig = {
    id: 'gemini-4-hydrogen',
    provider: 'gemini',
    label: 'Gemini 4 Flash',
    description: 'Fast Gemini model',
    contextWindow: 1_000_000,
    supportsThinkingLevel: true,
    isFreeTier: true,
    costTier: 'free_tier_key',
  };

  const geminiSummary = getModelCapabilitySummary({
    model: geminiModel,
    providerValidation: {
      gemini: {
        provider: 'gemini',
        status: 'valid',
        badge: 'Valid Key',
        detail: 'OK',
        checkedAt: 1,
        modelsFound: 4,
      },
    },
  });

  assert.equal(geminiSummary.tools, true);
  assert.equal(geminiSummary.vision, true);
  assert.equal(geminiSummary.webSearch, true);
  assert.equal(geminiSummary.availabilityLabel, 'Valid Key');
  assert.equal(geminiSummary.availabilityTone, 'valid');

  const multiRouteModel: ModelConfig = {
    id: 'nvidia/nemotron-3.5-super-vl-120b-a12b',
    provider: 'nvidia',
    label: 'Nemotron VL',
    description: 'Vision-language model',
    contextWindow: 131_072,
    isFreeTier: true,
    routes: [
      {
        provider: 'nvidia',
        modelId: 'nvidia/nemotron-3.5-super-vl-120b-a12b',
        contextWindow: 131_072,
        tools: true,
        images: true,
        reasoning: true,
        checkedAt: 1,
        expiresAt: 9_999_999_999_999,
      },
      {
        provider: 'kilo',
        modelId: 'nvidia/nemotron-3.5-super-vl-120b-a12b',
        contextWindow: 131_072,
        tools: false,
        images: false,
        reasoning: true,
        checkedAt: 1,
        expiresAt: 9_999_999_999_999,
      },
    ],
  };

  const nvidiaSummary = getModelCapabilitySummary({ model: multiRouteModel });
  assert.equal(nvidiaSummary.tools, true);
  assert.equal(nvidiaSummary.vision, true);
  assert.equal(nvidiaSummary.webSearch, false);

  const kiloSummary = getModelCapabilitySummary({
    model: multiRouteModel,
    preferredRoutes: { [multiRouteModel.id]: 'kilo' },
  });
  assert.equal(kiloSummary.tools, false);
  assert.equal(kiloSummary.vision, false);
  assert.equal(kiloSummary.webSearch, false);
});

test('getModelCapabilitySummary reports invalid key and demo availability truthfully', () => {
  const groqModel: ModelConfig = {
    id: 'openai/gpt-oss-120b',
    provider: 'groq',
    label: 'GPT-OSS 120B',
    description: 'Groq model',
    contextWindow: 128_000,
    isFreeTier: true,
    costTier: 'free_tier_key',
  };

  const invalidSummary = getModelCapabilitySummary({
    model: groqModel,
    providerValidation: {
      groq: {
        provider: 'groq',
        status: 'invalid_key',
        badge: 'Invalid Key (401)',
        detail: 'Unauthorized',
        checkedAt: 1,
        modelsFound: 0,
      },
    },
  });

  assert.equal(invalidSummary.availabilityLabel, 'Invalid Key (401)');
  assert.equal(invalidSummary.availabilityTone, 'danger');
  assert.equal(invalidSummary.tools, true);
  assert.equal(invalidSummary.vision, false);
  assert.equal(invalidSummary.webSearch, false);

  const demoSummary = getModelCapabilitySummary({
    model: {
      id: 'demo-sandbox',
      provider: 'demo',
      label: 'Sandbox Demo',
      description: 'Offline demo',
      contextWindow: 32_000,
      isFreeTier: true,
      costTier: 'zero_cost',
    },
  });
  assert.equal(demoSummary.availabilityLabel, 'Built-in Demo');
  assert.equal(demoSummary.tools, true);
  assert.equal(demoSummary.vision, false);
  assert.equal(demoSummary.webSearch, false);
});

test('conversation draft map preserves unsent drafts per conversation id', () => {
  let drafts: Record<string, string> = {};
  drafts = setConversationDraft(drafts, 'conv_a', 'Build an app');
  drafts = setConversationDraft(drafts, 'conv_b', 'Explain MCP');

  assert.equal(getConversationDraft(drafts, 'conv_a'), 'Build an app');
  assert.equal(getConversationDraft(drafts, 'conv_b'), 'Explain MCP');
  assert.equal(getConversationDraft(drafts, 'conv_c'), '');

  drafts = setConversationDraft(drafts, 'conv_a', '');
  assert.equal(getConversationDraft(drafts, 'conv_a'), '');
  assert.equal(getConversationDraft(drafts, 'conv_b'), 'Explain MCP');
});
