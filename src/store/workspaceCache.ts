import type { AgentProfile, AppSettings, Conversation, McpServerConfig, ModelConfig, ProjectProfile, SavedPrompt } from '../types';
import { normalizeModelId } from '../config/models';
import { pruneExpiredAlwaysAllowRules } from '../services/llm/agentLoop';
import { GITHUB_TOOLS, YOUTUBE_TOOLS } from '../services/mcp/virtualConnectors';
import { listWorkspaceProjects, migrateLegacyWorkspaceProjects } from '../utils/projects';
import { resolveA2uiMode } from '../utils/a2ui';
import type { SavedStudyNote } from '../utils/studyTools';
import { BUILT_IN_AGENTS, DEFAULT_SAVED_PROMPTS, DEFAULT_SERVERS, DEFAULT_SETTINGS, DEFAULT_STUDY_INSTRUCTIONS } from './defaults';

const LEGACY_STATE_KEY = 'mcphub_app_state_v1';
const LEGACY_SAVED_NOTES_KEY = 'mcphub_saved_study_notes_v1';
const STATE_KEY_PREFIX = 'mcphub_app_state_v2::';
const SAVED_NOTES_KEY_PREFIX = 'mcphub_saved_study_notes_v2::';

export function readSavedStudyNotes(scope = 'guest'): SavedStudyNote[] {
  try {
    let raw = globalThis.localStorage?.getItem(`${SAVED_NOTES_KEY_PREFIX}${scope}`);
    if (!raw && scope === 'guest') {
      raw = globalThis.localStorage?.getItem(LEGACY_SAVED_NOTES_KEY) ?? null;
    }
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SavedStudyNote[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function writeSavedStudyNotes(notes: SavedStudyNote[], scope = 'guest'): void {
  try {
    globalThis.localStorage?.setItem(`${SAVED_NOTES_KEY_PREFIX}${scope}`, JSON.stringify(notes));
  } catch {
    // ignore storage quota errors
  }
}

interface PersistedMeta {
  servers: McpServerConfig[];
  agents: AgentProfile[];
  settings: AppSettings;
  dynamicModels: ModelConfig[];
  dismissedDefaultServerIds: string[];
  savedPrompts?: SavedPrompt[];
  projects?: ProjectProfile[];
  updatedAt?: number;
}

export function mergeDefaultServers(saved: McpServerConfig[], dismissedIds: string[]): McpServerConfig[] {
  const refreshed = saved.map((srv) => {
    if (srv.url === 'virtual://github-api') {
      return { ...srv, tools: GITHUB_TOOLS };
    }
    if (srv.url === 'virtual://youtube-data-api') {
      return { ...srv, tools: YOUTUBE_TOOLS };
    }
    return srv;
  });
  const existingIds = new Set(refreshed.map((s) => s.id));
  const missing = DEFAULT_SERVERS.filter(
    (def) => !existingIds.has(def.id) && !dismissedIds.includes(def.id)
  );
  return [...refreshed, ...missing];
}

export function mergeBuiltInAgents(saved: AgentProfile[]): AgentProfile[] {
  const migrated = saved.map((a) => {
    const builtInMatch = BUILT_IN_AGENTS.find((b) => b.id === a.id);
    return {
      ...a,
      defaultModelId: normalizeModelId(a.defaultModelId),
      defaultChatMode: a.defaultChatMode ?? builtInMatch?.defaultChatMode ?? 'professional',
      studyInstructions: a.studyInstructions ?? builtInMatch?.studyInstructions ?? '',
      allowedToolNames: a.allowedToolNames ?? null,
    };
  });
  const existingIds = new Set(migrated.map((a) => a.id));
  const missingBuiltIns = BUILT_IN_AGENTS.filter((b) => !existingIds.has(b.id));
  return [...migrated, ...missingBuiltIns];
}

export function migrateConversation(c: Conversation): Conversation {
  const nextId = normalizeModelId(c.modelId);
  return {
    ...c,
    modelId: nextId,
    chatMode: c.chatMode ?? 'professional',
    knowledgeSource: c.knowledgeSource ?? 'auto',
    studyInstructions: c.studyInstructions ?? DEFAULT_STUDY_INSTRUCTIONS,
  };
}

export function migrateScopedConversations(conversations: Conversation[], scope: string, projects: ProjectProfile[]): Conversation[] {
  const valid = new Set(projects.filter(project => project.updatedAt === 0).map(project => project.id));
  const legacy = listWorkspaceProjects(scope).filter(project => valid.has(project.id));
  return conversations.map(conversation => {
    const migrated = migrateConversation(conversation);
    if (migrated.projectId !== undefined) return migrated;
    const project = legacy.find(item => Array.isArray(item.conversationIds) && item.conversationIds.includes(migrated.id));
    return project ? { ...migrated, projectId: project.id } : migrated;
  });
}

export function readPersistedMeta(scope = 'guest'): PersistedMeta {
  try {
    let raw = globalThis.localStorage?.getItem(`${STATE_KEY_PREFIX}${scope}`);
    if (!raw && scope === 'guest') {
      raw = globalThis.localStorage?.getItem(LEGACY_STATE_KEY) ?? null;
    }
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedMeta>;
      const dismissed = parsed.dismissedDefaultServerIds ?? [];
      const savedServers = parsed.servers && parsed.servers.length > 0 ? parsed.servers : [];
      const mergedServers =
        savedServers.length > 0 ? mergeDefaultServers(savedServers, dismissed) : DEFAULT_SERVERS;
      const migratedAgents =
        parsed.agents && parsed.agents.length > 0
          ? mergeBuiltInAgents(parsed.agents)
          : BUILT_IN_AGENTS;
      const mergedSettings: AppSettings = { ...DEFAULT_SETTINGS, ...(parsed.settings ?? {}) };
      const migratedA2uiMode = resolveA2uiMode(parsed.settings);
      const rawRules = mergedSettings.alwaysAllowedRules ?? [];
      const prunedRules = pruneExpiredAlwaysAllowRules(rawRules);
      const expiredKeys = new Set(
        rawRules
          .filter((r) => !prunedRules.some((p) => p.qualifiedKey === r.qualifiedKey))
          .map((r) => r.qualifiedKey)
      );
      return {
        servers: mergedServers,
        agents: migratedAgents,
        settings: {
          ...mergedSettings,
          a2uiMode: migratedA2uiMode,
          a2uiEnabled: migratedA2uiMode !== 'off',
          alwaysAllowedRules: prunedRules,
          alwaysAllowedTools: mergedSettings.alwaysAllowedTools.filter((k) => !expiredKeys.has(k)),
          codeOrchestration: {
            mode: mergedSettings.codeOrchestration?.mode === 'single' ? 'single' : 'custom',
            roles: {
              architect: mergedSettings.codeOrchestration?.roles?.architect ?? null,
              coder: mergedSettings.codeOrchestration?.roles?.coder ?? null,
              reviewer: mergedSettings.codeOrchestration?.roles?.reviewer ?? null,
            },
            autoRun: Boolean(mergedSettings.codeOrchestration?.autoRun),
            executionStyle:
              mergedSettings.codeOrchestration?.executionStyle === 'fast' ||
              mergedSettings.codeOrchestration?.executionStyle === 'plan'
                ? mergedSettings.codeOrchestration.executionStyle
                : 'auto',
          },
          preferredRoutes: mergedSettings.preferredRoutes ?? {},
        },
        dynamicModels: parsed.dynamicModels ?? [],
        dismissedDefaultServerIds: dismissed,
        savedPrompts:
          parsed.savedPrompts && parsed.savedPrompts.length > 0
            ? parsed.savedPrompts
            : DEFAULT_SAVED_PROMPTS,
        projects: Array.isArray(parsed.projects) ? parsed.projects : migrateLegacyWorkspaceProjects(scope),
        updatedAt: Number(parsed.updatedAt) || 0,
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    servers: DEFAULT_SERVERS,
    agents: BUILT_IN_AGENTS,
    settings: DEFAULT_SETTINGS,
    dynamicModels: [],
    dismissedDefaultServerIds: [],
    savedPrompts: DEFAULT_SAVED_PROMPTS,
    projects: migrateLegacyWorkspaceProjects(scope),
    updatedAt: 0,
  };
}

export function writePersistedMeta(meta: PersistedMeta, scope = 'guest'): void {
  try {
    globalThis.localStorage?.setItem(
      `${STATE_KEY_PREFIX}${scope}`,
      JSON.stringify({ ...meta, updatedAt: meta.updatedAt ?? Date.now() })
    );
  } catch {
    // ignore storage errors
  }
}
