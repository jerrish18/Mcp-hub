import { z } from 'zod';

export const AuthTypeSchema = z.enum([
  'none',
  'bearer',
  'custom_headers',
  'basic',
  'oauth_pkce',
  'oauth_client_credentials',
]);

export type AuthType = z.infer<typeof AuthTypeSchema>;

export const EffortLevelSchema = z.enum(['low', 'medium', 'high']);
export type EffortLevel = z.infer<typeof EffortLevelSchema>;

export const ProviderIdSchema = z.enum(['gemini', 'groq', 'openrouter', 'cloudflare', 'nvidia', 'kilo', 'modelscope', 'amd', 'local', 'demo']);
export type ProviderId = z.infer<typeof ProviderIdSchema>;

export const ChatModeSchema = z.enum(['general', 'professional', 'study', 'coding']);
export type ChatMode = z.infer<typeof ChatModeSchema>;

export const KnowledgeSourceModeSchema = z.enum(['auto', 'uploaded', 'web', 'general']);
export type KnowledgeSourceMode = z.infer<typeof KnowledgeSourceModeSchema>;

export interface ChatAttachment {
  id: string;
  name: string;
  mimeType: string;
  kind: 'image' | 'file';
  size: number;
  dataBase64?: string;
  textContent?: string;
  previewUrl?: string;
}

export interface GroundingCitation {
  title: string;
  url: string;
}

export type CloudProvider = Exclude<ProviderId, 'local' | 'demo'>;

export interface ModelRoute {
  provider: CloudProvider;
  modelId: string;
  contextWindow: number;
  maxOutput?: number;
  tools: boolean;
  images: boolean;
  reasoning: boolean;
  dataTerms?: string;
  checkedAt: number;
  expiresAt: number;
}

export type ModelCostTier = 'zero_cost' | 'free_tier_key' | 'paid_override';

export interface ModelConfig {
  id: string;
  upstreamModelId?: string;
  provider: ProviderId;
  label: string;
  description: string;
  contextWindow: number;
  supportsThinkingLevel?: boolean;
  supportsReasoningEffort?: boolean;
  isFreeTier: boolean;
  costTier?: ModelCostTier;
  routes?: ModelRoute[];
}

export interface McpToolAnnotations {
  title?: string;
  readOnlyHint?: boolean;
  destructiveHint?: boolean;
  idempotentHint?: boolean;
  openWorldHint?: boolean;
}

export interface McpTool {
  name: string;
  description?: string;
  inputSchema: Record<string, unknown>;
  annotations?: McpToolAnnotations;
}

export interface McpResource {
  uri: string;
  name: string;
  description?: string;
  mimeType?: string;
}

export interface McpPrompt {
  name: string;
  description?: string;
  arguments?: Array<{
    name: string;
    description?: string;
    required?: boolean;
  }>;
}

export type ServerStatus = 'connected' | 'disconnected' | 'auth_expired' | 'error' | 'connecting';

export interface OAuthMetadata {
  issuer?: string;
  authorizationEndpoint: string;
  tokenEndpoint: string;
  registrationEndpoint?: string;
  scopesSupported?: string[];
}

export interface OAuthTokenSet {
  accessToken: string;
  refreshToken?: string;
  tokenType: string;
  expiresAt?: number; // epoch ms
  scope?: string;
}

export interface ServerSecretPayload {
  bearerToken?: string;
  customHeaders?: Record<string, string>;
  basicUsername?: string;
  basicPassword?: string;
  oauthClientId?: string;
  oauthClientSecret?: string;
  oauthScopes?: string;
  oauthTokens?: OAuthTokenSet;
  oauthMetadata?: OAuthMetadata;
}

export const McpServerConfigSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1, 'Server name is required').max(80),
  url: z
    .string()
    .trim()
    .min(1, 'Server URL is required')
    .refine(
      (val) => {
        if (
          !(
            val.startsWith('https://') ||
            val.startsWith('virtual://') ||
            val.startsWith('http://localhost') ||
            val.startsWith('http://127.0.0.1')
          )
        ) {
          return false;
        }
        try {
          const parsed = new URL(val);
          return Boolean(parsed.hostname);
        } catch {
          return false;
        }
      },
      { message: 'Enter a valid HTTPS URL (or virtual:// / localhost for testing)' }
    ),
  authType: AuthTypeSchema,
  enabled: z.boolean().default(true),
  transportPreference: z.enum(['auto', 'streamable_http', 'sse']).default('auto'),
  status: z.enum(['connected', 'disconnected', 'auth_expired', 'error', 'connecting']).default('disconnected'),
  lastError: z.string().optional(),
  lastConnectedAt: z.number().optional(),
  protocolVersion: z.string().optional(),
  latencyMs: z.number().optional(),
  lastPingAt: z.number().optional(),
  tools: z.array(z.custom<McpTool>()).default([]),
  resources: z.array(z.custom<McpResource>()).default([]),
  prompts: z.array(z.custom<McpPrompt>()).default([]),
  disabledTools: z.array(z.string()).default([]),
  presetId: z
    .enum([
      'sandbox',
      'youtube',
      'github',
      'canva',
      'notion',
      'slack',
      'gdrive',
      'linear',
      'postgres',
      'custom',
    ])
    .optional(),
  docsUrl: z.string().optional(),
});

export type McpServerConfig = z.infer<typeof McpServerConfigSchema>;

export const ToolPermissionPolicySchema = z.enum(['allow', 'ask', 'deny']);
export type ToolPermissionPolicy = z.infer<typeof ToolPermissionPolicySchema>;

export type AlwaysAllowDuration = '1h' | '24h' | '7d' | 'never';

export interface AlwaysAllowRule {
  qualifiedKey: string;
  expiresAt?: number | null; // epoch ms, null/undefined = never expires
  argPattern?: string;
}

export interface ToolPolicyRule {
  qualifiedKey: string;
  policy: ToolPermissionPolicy;
  argPattern?: string;
}

export const AgentProfileSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1, 'Agent name is required').max(60),
  icon: z.string().min(1).default('bot'),
  description: z.string().max(240).default(''),
  systemPrompt: z.string().min(1, 'System prompt is required'),
  defaultModelId: z.string().min(1),
  defaultEffort: EffortLevelSchema.default('medium'),
  defaultChatMode: ChatModeSchema.default('professional'),
  studyInstructions: z.string().max(4000).default(''),
  allowedServerIds: z.array(z.string()).nullable(), // null = all connected servers
  allowedToolNames: z.array(z.string()).nullable(), // null = all enabled tools on allowed servers
  toolPolicies: z.record(z.string(), ToolPermissionPolicySchema).optional(),
  isBuiltIn: z.boolean().default(false),
  createdAt: z.number(),
  updatedAt: z.number(),
});

export type AgentProfile = z.infer<typeof AgentProfileSchema>;

export type ToolCallStatus =
  | 'pending_approval'
  | 'running'
  | 'success'
  | 'error'
  | 'denied'
  | 'cancelled';

export interface ToolMediaBlock {
  type: 'image' | 'audio';
  data?: string;
  uri?: string;
  mimeType: string;
}

export interface ToolCallRecord {
  id: string;
  toolName: string;
  serverId: string;
  serverName: string;
  arguments: Record<string, unknown>;
  result?: string;
  mediaBlocks?: ToolMediaBlock[];
  structuredContent?: unknown;
  truncated?: boolean;
  progress?: number;
  progressTotal?: number;
  progressMessage?: string;
  isError?: boolean;
  durationMs?: number;
  status: ToolCallStatus;
  isReadOnly: boolean;
  startedAt: number;
}

export interface RunTraceFallback {
  from: string;
  to: string;
  reason: string;
  at: number;
}

export interface RunTraceToolCall {
  id: string;
  toolName: string;
  serverName: string;
  status: ToolCallStatus;
  durationMs: number;
  truncated?: boolean;
}

export type RunTraceStep =
  | {
      kind: 'model_call';
      id: string;
      startedAt: number;
      durationMs: number;
      modelId: string;
      provider?: ProviderId;
      status: 'running' | 'ok' | 'error';
      estimatedTokens?: number;
      error?: string;
    }
  | {
      kind: 'tool_call';
      id: string;
      startedAt: number;
      durationMs: number;
      serverId?: string;
      serverName: string;
      toolName: string;
      isReadOnly?: boolean;
      status: ToolCallStatus;
      truncated?: boolean;
      argsPreview?: string;
      fullArgsJson?: string;
      resultPreview?: string;
      error?: string;
    }
  | {
      kind: 'approval_wait';
      id: string;
      startedAt: number;
      durationMs: number;
      serverId?: string;
      serverName: string;
      toolName: string;
      decision: ApprovalDecision | 'pending';
      reason?: string;
    }
  | {
      kind: 'rag';
      id: string;
      startedAt: number;
      durationMs: number;
      chunksCount: number;
      sourceChars: number;
    }
  | {
      kind: 'fallback';
      id: string;
      startedAt: number;
      durationMs: number;
      from: string;
      to: string;
      reason: string;
    }
  | {
      kind: 'injection_warning';
      id: string;
      startedAt: number;
      durationMs: number;
      serverName: string;
      toolName: string;
      signals: string[];
    };

export interface RunTrace {
  startedAt: number;
  finishedAt: number;
  durationMs: number;
  primaryModelId: string;
  usedModelId: string;
  fallbacks: RunTraceFallback[];
  toolCalls: RunTraceToolCall[];
  steps?: RunTraceStep[];
  isLive?: boolean;
  estimatedPromptTokens: number;
  stepsExecuted: number;
  ragUsed?: boolean;
  ragChunksCount?: number;
  stoppedByUser: boolean;
  error?: string;
}

export interface SavedPrompt {
  id: string;
  title: string;
  template: string;
  category?: string;
  updatedAt: number;
}

export type A2uiMode = 'off' | 'smart' | 'always';

export interface A2uiWidgetState {
  hidden?: boolean;
  checklist?: Record<string, boolean>;
  formValues?: Record<string, string | number | boolean>;
  usedActions?: string[];
}

export interface ProjectPinnedFile {
  id: string;
  name: string;
  size: number;
  textContent: string;
}

export interface ProjectProfile {
  repo?: string;
  branch?: string;
  lastDecision?: string;
  nextStep?: string;
  id: string;
  name: string;
  description: string;
  instructions: string;
  pinnedFiles: ProjectPinnedFile[];
  defaultAgentId?: string;
  allowedServerIds?: string[] | null;
  updatedAt: number;
}

export interface MessageVerification {
  modelId: string;
  verdict: 'verified' | 'caution' | 'issues';
  summary: string;
  checkedAt: number;
}

export type CodingRole = 'architect' | 'coder' | 'reviewer';

export type CodeOrchestrationMode = 'custom' | 'single';

export type CodeRoleAssignments = Record<CodingRole, string | null>;

export type CodingExecutionStyle = 'auto' | 'fast' | 'plan';

export interface CodeOrchestrationSettings {
  mode: CodeOrchestrationMode;
  roles: CodeRoleAssignments;
  autoRun: boolean;
  executionStyle?: CodingExecutionStyle;
}

export type CodingPhase =
  | 'idle'
  | 'planning'
  | 'awaiting_approval'
  | 'executing'
  | 'verifying'
  | 'reviewing'
  | 'paused'
  | 'completed'
  | 'failed';

export interface CodingPlanRequirement {
  id: string;
  text: string;
  checked: boolean;
}

export type CodingPlanFileAction = 'create' | 'modify' | 'delete';

export interface CodingPlanFileItem {
  path: string;
  action: CodingPlanFileAction;
  purpose: string;
}

export type CodingPlanTaskStatus =
  | 'pending'
  | 'in_progress'
  | 'verifying'
  | 'completed'
  | 'failed';

export interface CodingPlanTask {
  id: string;
  title: string;
  targetFiles: string[];
  dependsOn?: string[];
  verificationCheck: string;
  status: CodingPlanTaskStatus;
  modelId?: string;
  provider?: ProviderId;
  tokens?: number;
  durationMs?: number;
  fallbackNote?: string;
  error?: string;
}

export interface CodingSubagentTrace {
  id: string;
  phase: 'planning' | 'executing' | 'verifying' | 'reviewing';
  role: CodingRole;
  taskId?: string;
  modelId: string;
  provider: ProviderId;
  tokens: number;
  durationMs: number;
  fallbackFrom?: string;
  status: 'ok' | 'error' | 'fallback';
}

export interface CodingWalkthroughCheck {
  name: string;
  status: 'passed' | 'failed' | 'skipped';
  detail: string;
}

export interface CodingWalkthroughFallback {
  role: CodingRole;
  fromModelId: string;
  toModelId: string;
  reason: string;
}

export interface CodingWalkthrough {
  summary: string;
  filesChanged: Array<{
    path: string;
    action: CodingPlanFileAction;
    summary: string;
  }>;
  checksRun: CodingWalkthroughCheck[];
  fallbacks: CodingWalkthroughFallback[];
  reviewerNotes?: string;
  unresolvedIssues: string[];
  completedAt: number;
}

export interface CodingPlan {
  id: string;
  prompt: string;
  summary: string;
  phase: CodingPhase;
  autoRun: boolean;
  executionStyle?: CodingExecutionStyle;
  requirements: CodingPlanRequirement[];
  fileManifest: CodingPlanFileItem[];
  tasks: CodingPlanTask[];
  repairAttempts: number;
  maxRepairAttempts: number;
  verificationErrors: string[];
  subagentTraces: CodingSubagentTrace[];
  revisionHistory?: string[];
  walkthrough?: CodingWalkthrough;
  createdAt: number;
  updatedAt: number;
}

export type WorkspaceFileStatus = 'unmodified' | 'created' | 'modified' | 'deleted';

export interface WorkspaceFileEntry {
  path: string;
  content: string;
  language: string;
  status: WorkspaceFileStatus;
  updatedAt: number;
}

export type WorkspaceDiffStatus = 'pending' | 'accepted' | 'rejected';

export interface WorkspaceDiffEntry {
  path: string;
  before: string;
  after: string;
  action: CodingPlanFileAction;
  status: WorkspaceDiffStatus;
  taskId?: string;
  checkpointId?: string;
  updatedAt: number;
}

export interface CodeCheckpoint {
  id: string;
  label: string;
  taskId?: string;
  createdAt: number;
  files: Record<string, string>;
}

export type ToolHarnessValidationStatus =
  | 'valid'
  | 'coerced'
  | 'repaired'
  | 'rejected'
  | 'blocked';

export interface ToolTraceEntry {
  id: string;
  toolName: string;
  resolvedToolName?: string;
  args: Record<string, unknown>;
  validationStatus: ToolHarnessValidationStatus;
  repairAttempts: number;
  durationMs: number;
  outputPreview: string;
  isError: boolean;
  isReadOnly: boolean;
  timestamp: number;
  role?: CodingRole;
  modelId?: string;
}

export interface CodingContextStats {
  estimatedTokens: number;
  contextWindow: number;
  ratio: number;
  compacted: boolean;
}

export interface CodingSessionState {
  activePlan: CodingPlan | null;
  files: Record<string, WorkspaceFileEntry>;
  diffs: Record<string, WorkspaceDiffEntry>;
  checkpoints: CodeCheckpoint[];
  toolTrace: ToolTraceEntry[];
  contextStats: CodingContextStats;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system_notice';
  content: string;
  displayContent?: string;
  reasoning?: string;
  thinkingDurationMs?: number;
  toolCalls?: ToolCallRecord[];
  attachments?: ChatAttachment[];
  citations?: GroundingCitation[];
  chatMode?: ChatMode;
  knowledgeSource?: KnowledgeSourceMode;
  modelId?: string;
  agentId?: string;
  effort?: EffortLevel;
  runTrace?: RunTrace;
  a2uiWidgetState?: A2uiWidgetState;
  verification?: MessageVerification;
  codingPlan?: CodingPlan;
  canvasEdit?: { artifactId: string; kind: string };
  createdAt: number;
  isStreaming?: boolean;
  error?: string;
}

export interface Conversation {
  id: string;
  title: string;
  agentId: string;
  modelId: string;
  effort: EffortLevel;
  chatMode: ChatMode;
  knowledgeSource: KnowledgeSourceMode;
  studyInstructions: string;
  projectId?: string | null;
  forkedFrom?: { conversationId: string; messageId?: string };
  codingSession?: CodingSessionState;
  messages: ChatMessage[];
  createdAt: number;
  updatedAt: number;
}

export interface ProviderKeys {
  gemini?: string;
  groq?: string;
  openrouter?: string;
  cloudflare?: string;
  cloudflareAccountId?: string;
  nvidia?: string;
  modelscope?: string;
  amd?: string;
}

export type ApprovalDecision = 'approve' | 'always_allow' | 'deny';

export interface ApprovalResolution {
  decision: ApprovalDecision;
  editedArguments?: Record<string, unknown>;
  denyReason?: string;
  alwaysAllowDuration?: AlwaysAllowDuration;
  argPattern?: string;
}

export interface PendingApproval {
  toolCallId: string;
  serverId: string;
  serverName: string;
  toolName: string;
  qualifiedKey: string; // `${serverId}:${toolName}`
  arguments: Record<string, unknown>;
  description?: string;
  isDestructive?: boolean;
  injectionWarning?: string;
  resolve: (result: ApprovalDecision | ApprovalResolution) => void;
}

export type PixelAccentTheme = 'pixel_blue' | 'sage' | 'clay' | 'lavender' | 'monochrome';

export type ProviderKeyStatus =
  | 'unconfigured'
  | 'valid'
  | 'invalid_key'
  | 'unsupported_param'
  | 'rate_limited'
  | 'cors_blocked'
  | 'paid_route'
  | 'network_error';

export interface ProviderValidationResult {
  provider: CloudProvider;
  status: ProviderKeyStatus;
  httpStatus?: number;
  badge: string;
  detail: string;
  checkedAt: number;
  modelsFound: number;
  viaProxy?: boolean;
}

export interface AppSettings {
  theme: 'system' | 'light' | 'dark';
  accentTheme: PixelAccentTheme;
  chatLayout?: 'standard' | 'focus';
  oledDark: boolean;
  a2uiEnabled: boolean;
  a2uiMode?: A2uiMode;
  confirmBeforeWrite: boolean;
  maxAgentSteps: number;
  toolOutputBudgetChars?: number;
  alwaysAllowedTools: string[]; // `${serverId}:${toolName}` (legacy & active key cache)
  alwaysAllowedRules?: AlwaysAllowRule[];
  toolPolicies?: ToolPolicyRule[];
  biometricLockEnabled: boolean;
  hapticsEnabled: boolean;
  onboardingCompleted: boolean;
  localModelToolsEnabled?: boolean;
  manualModelOverrides?: string[];
  preferredRoutes?: Record<string, CloudProvider>;
  codeOrchestration?: CodeOrchestrationSettings;
}
