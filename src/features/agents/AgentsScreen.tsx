import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  BookOpen,
  Bot,
  Briefcase,
  ChevronDown,
  ChevronRight,
  Compass,
  Copy,
  Download,
  MessageCircle,
  MessageSquare,
  Pencil,
  Plus,
  Search,
  Terminal,
  Trash2,
  Upload,
  Wrench,
} from 'lucide-react';
import { getAvailableModels } from '../../services/llm/provider';
import { STUDY_INSTRUCTION_PRESETS } from '../../store/defaults';
import { useHubStore } from '../../store/useHubStore';
import {
  type AgentProfile,
  AgentProfileSchema,
  type ChatMode,
  type EffortLevel,
  type ToolPermissionPolicy,
} from '../../types';
import { BottomSheet } from '../../ui/BottomSheet';
import { M3Switch } from '../../ui/M3Switch';
import { OverflowMenu } from '../../ui/OverflowMenu';
import { triggerHaptic } from '../../utils/haptics';
import { cardStaggerContainer, cardStaggerItem } from '../../utils/motion';

const AGENT_ICONS: Record<string, typeof Bot> = {
  bot: Bot,
  compass: Compass,
  terminal: Terminal,
  'book-open': BookOpen,
};

const MODE_LABELS: Record<ChatMode, { label: string; Icon: typeof Briefcase }> = {
  coding: { label: 'Code', Icon: Terminal },
  general: { label: 'General', Icon: MessageCircle },
  professional: { label: 'Pro', Icon: Briefcase },
  study: { label: 'Study', Icon: BookOpen },
};

interface AgentsScreenProps {
  onOpenChat: () => void;
}

export function AgentsScreen({ onOpenChat }: AgentsScreenProps) {
  const {
    agents,
    servers,
    dynamicModels,
    settings,
    saveAgent,
    duplicateAgent,
    deleteAgent,
    startNewConversation,
  } = useHubStore();

  const providerKeys = useHubStore((state) => state.providerKeys);
  const allModels = getAvailableModels(
    providerKeys,
    dynamicModels,
    settings.manualModelOverrides ?? []
  );

  const [searchQuery, setSearchQuery] = useState('');
  const [modeFilter, setModeFilter] = useState<'all' | ChatMode>('all');

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [icon, setIcon] = useState('bot');
  const [description, setDescription] = useState('');
  const [systemPrompt, setSystemPrompt] = useState('');
  const [defaultModelId, setDefaultModelId] = useState(
    allModels[0]?.id ?? 'gemini-4-hydrogen'
  );
  const [defaultEffort, setDefaultEffort] = useState<EffortLevel>('medium');
  const [defaultChatMode, setDefaultChatMode] = useState<ChatMode>('professional');
  const [studyInstructions, setStudyInstructions] = useState('');
  const [allServersAllowed, setAllServersAllowed] = useState(true);
  const [selectedServerIds, setSelectedServerIds] = useState<string[]>([]);
  const [allToolsAllowed, setAllToolsAllowed] = useState(true);
  const [selectedToolNames, setSelectedToolNames] = useState<string[]>([]);
  const [toolPolicies, setToolPolicies] = useState<Record<string, ToolPermissionPolicy>>({});
  const [expandedServerId, setExpandedServerId] = useState<string | null>(null);
  const [formError, setFormError] = useState('');
  const [importOpen, setImportOpen] = useState(false);
  const [importJsonText, setImportJsonText] = useState('');
  const [importError, setImportError] = useState('');

  const filteredAgents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return agents.filter((a) => {
      const mode = a.defaultChatMode ?? 'professional';
      if (modeFilter !== 'all' && mode !== modeFilter) return false;
      if (!q) return true;
      return (
        a.name.toLowerCase().includes(q) ||
        a.description.toLowerCase().includes(q) ||
        a.systemPrompt.toLowerCase().includes(q)
      );
    });
  }, [agents, searchQuery, modeFilter]);

  const openCreate = () => {
    setEditingId(null);
    setName('');
    setIcon('bot');
    setDescription('');
    setSystemPrompt('You are a helpful AI assistant inside MCP Hub.');
    setDefaultModelId(allModels[0]?.id ?? 'gemini-4-hydrogen');
    setDefaultEffort('medium');
    setDefaultChatMode('professional');
    setStudyInstructions('');
    setAllServersAllowed(true);
    setSelectedServerIds(servers.map((s) => s.id));
    setAllToolsAllowed(true);
    setSelectedToolNames([]);
    setToolPolicies({});
    setExpandedServerId(null);
    setFormError('');
    setEditorOpen(true);
  };

  const openEdit = (agent: AgentProfile) => {
    setEditingId(agent.id);
    setName(agent.name);
    setIcon(agent.icon);
    setDescription(agent.description);
    setSystemPrompt(agent.systemPrompt);
    setDefaultModelId(agent.defaultModelId);
    setDefaultEffort(agent.defaultEffort);
    setDefaultChatMode(agent.defaultChatMode ?? 'professional');
    setStudyInstructions(agent.studyInstructions ?? '');
    setAllServersAllowed(agent.allowedServerIds === null);
    setSelectedServerIds(agent.allowedServerIds ?? servers.map((s) => s.id));
    setAllToolsAllowed(agent.allowedToolNames === null);
    setSelectedToolNames(agent.allowedToolNames ?? []);
    setToolPolicies(agent.toolPolicies ?? {});
    setExpandedServerId(null);
    setFormError('');
    setEditorOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const existing = editingId ? agents.find((a) => a.id === editingId) : undefined;
    const now = Date.now();
    const candidate: AgentProfile = {
      id: existing?.id ?? `agent_${now}`,
      name: name.trim(),
      icon,
      description: description.trim(),
      systemPrompt: systemPrompt.trim(),
      defaultModelId,
      defaultEffort,
      defaultChatMode,
      studyInstructions: studyInstructions.trim(),
      allowedServerIds: allServersAllowed ? null : selectedServerIds,
      allowedToolNames: allToolsAllowed ? null : selectedToolNames,
      toolPolicies: Object.keys(toolPolicies).length > 0 ? toolPolicies : undefined,
      isBuiltIn: existing?.isBuiltIn ?? false,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };

    const parsed = AgentProfileSchema.safeParse(candidate);
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Invalid agent profile.');
      return;
    }

    saveAgent(parsed.data);
    triggerHaptic(settings.hapticsEnabled, 'success');
    setEditorOpen(false);
  };

  const toggleToolName = (toolName: string) => {
    setSelectedToolNames((prev) =>
      prev.includes(toolName) ? prev.filter((t) => t !== toolName) : [...prev, toolName]
    );
  };

  const handleExportAgentJson = (agent: AgentProfile) => {
    const payload = {
      ...agent,
      isBuiltIn: false,
      exportedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safeName = agent.name.toLowerCase().replace(/[^a-z0-9_-]+/g, '-') || 'agent';
    a.download = `${safeName}.mcphub-agent.json`;
    a.click();
    URL.revokeObjectURL(url);
    triggerHaptic(settings.hapticsEnabled, 'light');
  };

  const handleImportAgentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setImportError('');
    try {
      const parsedRaw = JSON.parse(importJsonText.trim()) as Record<string, unknown>;
      const now = Date.now();
      const candidate = {
        ...parsedRaw,
        id: `agent_${now}_${Math.random().toString(36).slice(2, 6)}`,
        isBuiltIn: false,
        createdAt: typeof parsedRaw.createdAt === 'number' ? parsedRaw.createdAt : now,
        updatedAt: now,
      };
      const result = AgentProfileSchema.safeParse(candidate);
      if (!result.success) {
        setImportError(result.error.issues[0]?.message ?? 'Invalid Agent JSON schema.');
        return;
      }
      saveAgent(result.data);
      triggerHaptic(settings.hapticsEnabled, 'success');
      setImportJsonText('');
      setImportOpen(false);
    } catch {
      setImportError('Please provide valid JSON for an Agent profile.');
    }
  };

  return (
    <div className="workspace-scroll">
      <div className="workspace-content agents-content">
        <div className="workspace-page-heading">
          <div>
            <h1>Agents</h1>
            <p className="text-sm">
              Assistants with tailored system instructions, workspace modes, and MCP scopes.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              data-testid="import-agent-json-btn"
              onClick={() => {
                setImportError('');
                setImportOpen(true);
              }}
              className="workspace-secondary inline-flex items-center justify-center gap-1.5"
            >
              <Upload className="w-4 h-4" />
              <span>Import JSON</span>
            </button>
            <button type="button" onClick={openCreate} className="hub-btn-primary">
              <Plus className="w-4 h-4" />
              <span>New Agent</span>
            </button>
          </div>
        </div>

        {/* Search + Calm Mode Filter */}
        <div className="flex flex-col sm:flex-row gap-2.5 sm:items-center justify-between">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-[var(--hub-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search agents..."
              aria-label="Search agents"
              className="w-full min-h-[42px] pl-10 pr-3.5 rounded-full border border-[var(--m3-outline)] bg-[var(--m3-surface-container)] text-sm text-[var(--hub-ink)] placeholder:text-[var(--hub-muted)]"
            />
          </div>

          <div
            role="group"
            aria-label="Filter agents by mode"
            className="flex items-center gap-1.5 overflow-x-auto no-scrollbar"
          >
            {(
              [
                { id: 'all', label: `All (${agents.length})` },
                { id: 'professional', label: 'Pro' },
                { id: 'study', label: 'Study' },
                { id: 'general', label: 'General' },
                { id: 'coding', label: 'Code' },
              ] as const
            ).map(({ id, label }) => {
              const active = modeFilter === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setModeFilter(id)}
                  style={
                    active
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
                  className="min-h-[38px] px-3.5 rounded-full border text-xs font-semibold whitespace-nowrap text-[var(--hub-ink)] transition-colors"
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        {filteredAgents.length === 0 ? (
          <div className="hub-glass-card p-8 text-center text-sm text-[var(--hub-muted)]">
            No agents match your search or filter.
          </div>
        ) : (
          <motion.div
            variants={cardStaggerContainer}
            initial="initial"
            animate="animate"
            className="grid grid-cols-1 xl:grid-cols-2 gap-4"
          >
            {filteredAgents.map((agent) => {
              const Icon = AGENT_ICONS[agent.icon] ?? Bot;
              const modelLabel =
                allModels.find((m) => m.id === agent.defaultModelId)?.label ?? agent.defaultModelId;
              const modeMeta = MODE_LABELS[agent.defaultChatMode ?? 'professional'];
              const ModeIcon = modeMeta.Icon;

              const scopeLabel =
                agent.defaultChatMode === 'study' || agent.defaultChatMode === 'general'
                  ? 'Direct mode (no MCP calls)'
                  : agent.allowedToolNames !== null
                    ? `${agent.allowedToolNames.length} selected tool(s)`
                    : agent.allowedServerIds === null
                      ? 'All connected servers & tools'
                      : `${agent.allowedServerIds.length} server(s)`;

              return (
                <motion.div
                  key={agent.id}
                  variants={cardStaggerItem}
                  data-testid="agent-card"
                  className="hub-glass-card p-4 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="hub-medallion">
                          <Icon className="w-4 h-4" />
                        </span>
                        <div className="min-w-0">
                          <h2 className="font-display text-base font-semibold text-[var(--hub-ink)] truncate">
                            {agent.name}
                          </h2>
                          <div className="text-xs text-[var(--hub-muted)] truncate">
                            {agent.isBuiltIn ? 'Built-in' : 'Custom'}
                            <span aria-hidden="true"> · </span>
                            <span className="capitalize">{agent.defaultEffort} effort</span>
                          </div>
                        </div>
                      </div>

                      <span className="px-2.5 py-1 rounded-full border border-[var(--m3-outline)] bg-[var(--m3-surface)] text-[11px] font-semibold text-[var(--hub-ink)] inline-flex items-center gap-1 shrink-0">
                        <ModeIcon className="w-3 h-3 text-[var(--m3-primary)]" />
                        <span>{modeMeta.label}</span>
                      </span>
                    </div>

                    <p className="text-sm text-[var(--hub-muted)] line-clamp-2">
                      {agent.description || agent.systemPrompt}
                    </p>

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--hub-muted)]">
                      <span className="truncate max-w-[200px] font-medium text-[var(--hub-ink)]">
                        {modelLabel}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 truncate">
                        <Wrench className="w-3 h-3 shrink-0" />
                        {scopeLabel}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-[var(--m3-outline)]/65">
                    <button
                      type="button"
                      onClick={() => {
                        startNewConversation(agent.id);
                        onOpenChat();
                      }}
                      style={{
                        backgroundColor: 'var(--m3-primary-container)',
                        color: 'var(--m3-on-primary-container)',
                      }}
                      className="min-h-[42px] px-4 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition-opacity hover:opacity-90"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>Start Chat</span>
                    </button>

                    <OverflowMenu label={`Actions for ${agent.name}`}>
                      {(close) => (
                        <div className="space-y-0.5">
                          <button
                            type="button"
                            role="menuitem"
                            data-testid={`export-agent-${agent.id}`}
                            onClick={() => {
                              close();
                              handleExportAgentJson(agent);
                            }}
                            className="w-full min-h-[40px] px-3 rounded-xl text-left text-xs font-medium text-[var(--hub-ink)] hover:bg-[var(--m3-surface-container)] flex items-center gap-2.5"
                          >
                            <Download className="w-4 h-4 text-[var(--hub-muted)]" />
                            <span>Export JSON</span>
                          </button>

                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              close();
                              duplicateAgent(agent.id);
                              triggerHaptic(settings.hapticsEnabled, 'light');
                            }}
                            className="w-full min-h-[40px] px-3 rounded-xl text-left text-xs font-medium text-[var(--hub-ink)] hover:bg-[var(--m3-surface-container)] flex items-center gap-2.5"
                          >
                            <Copy className="w-4 h-4 text-[var(--hub-muted)]" />
                            <span>Duplicate</span>
                          </button>

                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              close();
                              openEdit(agent);
                            }}
                            className="w-full min-h-[40px] px-3 rounded-xl text-left text-xs font-medium text-[var(--hub-ink)] hover:bg-[var(--m3-surface-container)] flex items-center gap-2.5"
                          >
                            <Pencil className="w-4 h-4 text-[var(--hub-muted)]" />
                            <span>Edit Agent</span>
                          </button>

                          {!agent.isBuiltIn && (
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                close();
                                if (window.confirm(`Delete the agent “${agent.name}”?`)) {
                                  deleteAgent(agent.id);
                                }
                              }}
                              className="w-full min-h-[40px] px-3 rounded-xl text-left text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 flex items-center gap-2.5"
                            >
                              <Trash2 className="w-4 h-4" />
                              <span>Delete Agent</span>
                            </button>
                          )}
                        </div>
                      )}
                    </OverflowMenu>
                  </div>
                </motion.div>
              );
            })}
          </motion.div>
        )}
      </div>

      <BottomSheet
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={editingId ? 'Edit Agent' : 'Create Agent'}
        subtitle="Configure chat mode, system prompt, study structure, and per-tool permissions"
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && (
            <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label htmlFor="ag-name" className="block text-xs font-medium text-[var(--hub-muted)] mb-1">
                Name
              </label>
              <input
                id="ag-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                placeholder="e.g. Exam Coach or Repo Operator"
                className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface)] text-sm text-[var(--hub-ink)]"
              />
            </div>

            <div>
              <label htmlFor="ag-icon" className="block text-xs font-medium text-[var(--hub-muted)] mb-1">
                Icon
              </label>
              <select
                id="ag-icon"
                value={icon}
                onChange={(e) => setIcon(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface)] text-sm text-[var(--hub-ink)]"
              >
                <option value="bot">Bot</option>
                <option value="compass">Compass</option>
                <option value="terminal">Terminal</option>
                <option value="book-open">Study / Research</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="ag-desc" className="block text-xs font-medium text-[var(--hub-muted)] mb-1">
              Short Description
            </label>
            <input
              id="ag-desc"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What this agent specializes in"
              className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface)] text-sm text-[var(--hub-ink)]"
            />
          </div>

          {/* Default Chat Mode */}
          <div>
            <span className="block text-xs font-medium text-[var(--hub-muted)] mb-1.5">
              Default Chat Mode
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 rounded-2xl bg-[var(--m3-surface)] border border-[var(--m3-outline)]">
              {(['general', 'professional', 'study', 'coding'] as ChatMode[]).map((m) => {
                const active = defaultChatMode === m;
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setDefaultChatMode(m)}
                    style={
                      active
                        ? {
                            backgroundColor: 'var(--m3-primary-container)',
                            color: 'var(--m3-on-primary-container)',
                          }
                        : undefined
                    }
                    className={`min-h-[38px] rounded-xl text-xs font-semibold transition-colors ${
                      active ? 'shadow-xs' : 'text-[var(--hub-muted)]'
                    }`}
                  >
                    {m === 'professional'
                      ? 'Pro (MCP)'
                      : m === 'study'
                        ? 'Study'
                        : m === 'coding'
                          ? 'Code'
                          : 'General'}
                  </button>
                );
              })}
            </div>
          </div>

          {defaultChatMode === 'study' && (
            <div className="space-y-2 rounded-2xl border border-[var(--m3-outline)] p-3">
              <label
                htmlFor="ag-study-instr"
                className="text-xs font-semibold text-[var(--hub-ink)] block"
              >
                Default Study Response Instructions
              </label>
              <div className="flex flex-wrap gap-1.5">
                {STUDY_INSTRUCTION_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setStudyInstructions(p.instructions)}
                    className="px-2.5 py-1 rounded-full border border-[var(--m3-outline)] text-[11px] font-medium text-[var(--hub-muted)] hover:text-[var(--hub-ink)] hover:bg-[var(--m3-surface-container-high)]"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <textarea
                id="ag-study-instr"
                rows={3}
                value={studyInstructions}
                onChange={(e) => setStudyInstructions(e.target.value)}
                placeholder="Structure rules this Study agent follows automatically..."
                className="w-full p-2.5 rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface)] text-xs text-[var(--hub-ink)]"
              />
            </div>
          )}

          <div>
            <label htmlFor="ag-prompt" className="block text-xs font-medium text-[var(--hub-muted)] mb-1">
              System Prompt
            </label>
            <textarea
              id="ag-prompt"
              rows={3}
              value={systemPrompt}
              onChange={(e) => setSystemPrompt(e.target.value)}
              required
              className="w-full p-3 rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface)] text-sm text-[var(--hub-ink)]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="ag-model" className="block text-xs font-medium text-[var(--hub-muted)] mb-1">
                Default Model
              </label>
              <select
                id="ag-model"
                value={defaultModelId}
                onChange={(e) => setDefaultModelId(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface)] text-sm text-[var(--hub-ink)]"
              >
                {allModels.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="ag-effort" className="block text-xs font-medium text-[var(--hub-muted)] mb-1">
                Default Effort
              </label>
              <select
                id="ag-effort"
                value={defaultEffort}
                onChange={(e) => setDefaultEffort(e.target.value as EffortLevel)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface)] text-sm text-[var(--hub-ink)]"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </div>
          </div>

          {/* Granular MCP Server & Tool Permissions */}
          <div className="space-y-3 rounded-2xl border border-[var(--m3-outline)] p-3.5">
            <div className="flex items-center justify-between gap-2 text-sm font-medium text-[var(--hub-ink)]">
              <span>Allow all connected MCP servers</span>
              <M3Switch
                checked={allServersAllowed}
                ariaLabel="Allow all connected MCP servers"
                onChange={() => setAllServersAllowed((v) => !v)}
              />
            </div>

            <div className="flex items-center justify-between gap-2 text-sm font-medium text-[var(--hub-ink)] pt-2 border-t border-[var(--m3-outline)]/65">
              <span>Allow all tools on allowed servers</span>
              <M3Switch
                checked={allToolsAllowed}
                ariaLabel="Allow all tools on allowed servers"
                onChange={() => setAllToolsAllowed((v) => !v)}
              />
            </div>

            {(!allServersAllowed || !allToolsAllowed) && (
              <div className="pt-2 space-y-2 border-t border-[var(--m3-outline)]/65">
                {servers.map((srv) => {
                  const serverChecked = allServersAllowed || selectedServerIds.includes(srv.id);
                  const isExpanded = expandedServerId === srv.id;
                  return (
                    <div
                      key={srv.id}
                      className="rounded-xl border border-[var(--m3-outline)] p-2.5 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <label className="flex items-center gap-2 text-xs font-medium text-[var(--hub-ink)]">
                          {!allServersAllowed && (
                            <input
                              type="checkbox"
                              checked={serverChecked}
                              onChange={(e) => {
                                setSelectedServerIds((prev) =>
                                  e.target.checked
                                    ? [...prev, srv.id]
                                    : prev.filter((id) => id !== srv.id)
                                );
                              }}
                              className="w-4 h-4 accent-[var(--m3-primary)]"
                            />
                          )}
                          <span>{srv.name}</span>
                          <span className="text-[11px] text-[var(--hub-muted)]">
                            ({srv.tools.length} tools)
                          </span>
                        </label>

                        {!allToolsAllowed && srv.tools.length > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedServerId((prev) => (prev === srv.id ? null : srv.id))
                            }
                            aria-expanded={isExpanded}
                            className="text-[11px] font-semibold text-[var(--m3-primary)] inline-flex items-center gap-0.5"
                          >
                            {isExpanded ? (
                              <ChevronDown className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronRight className="w-3.5 h-3.5" />
                            )}
                            <span>Tools</span>
                          </button>
                        )}
                      </div>

                      {!allToolsAllowed && isExpanded && srv.tools.length > 0 && (
                        <div className="pl-2 pt-1.5 border-t border-[var(--m3-outline)]/65 space-y-1.5">
                          <div className="flex items-center gap-2 text-[11px]">
                            <button
                              type="button"
                              onClick={() => {
                                const names = srv.tools.map((t) => t.name);
                                setSelectedToolNames((prev) =>
                                  Array.from(new Set([...prev, ...names]))
                                );
                              }}
                              className="text-[var(--m3-primary)] hover:underline"
                            >
                              Select all
                            </button>
                            <span className="text-[var(--hub-muted)]">·</span>
                            <button
                              type="button"
                              onClick={() => {
                                const names = new Set(srv.tools.map((t) => t.name));
                                setSelectedToolNames((prev) => prev.filter((n) => !names.has(n)));
                              }}
                              className="text-[var(--hub-muted)] hover:underline"
                            >
                              Clear
                            </button>
                          </div>
                          <div className="grid grid-cols-1 gap-1.5">
                            {srv.tools.map((tool) => {
                              const qKey = `${srv.id}:${tool.name}`;
                              const currentPol = toolPolicies[qKey] ?? '';
                              return (
                                <div
                                  key={tool.name}
                                  className="flex items-center justify-between gap-2 text-xs text-[var(--hub-ink)]"
                                >
                                  <label className="flex items-center gap-2 min-w-0">
                                    <input
                                      type="checkbox"
                                      checked={selectedToolNames.includes(tool.name)}
                                      onChange={() => toggleToolName(tool.name)}
                                      className="w-3.5 h-3.5 accent-[var(--m3-primary)] shrink-0"
                                    />
                                    <span className="font-mono text-[11px] truncate">
                                      {tool.name}
                                    </span>
                                  </label>
                                  <select
                                    aria-label={`Policy for ${tool.name}`}
                                    value={currentPol}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      setToolPolicies((prev) => {
                                        const next = { ...prev };
                                        if (!val) delete next[qKey];
                                        else next[qKey] = val as ToolPermissionPolicy;
                                        return next;
                                      });
                                    }}
                                    className="px-2 py-0.5 rounded-lg border border-[var(--m3-outline)] bg-[var(--m3-surface)] text-[11px] text-[var(--hub-ink)] shrink-0"
                                  >
                                    <option value="">Default</option>
                                    <option value="allow">Allow</option>
                                    <option value="ask">Ask</option>
                                    <option value="deny">Deny</option>
                                  </select>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <button type="submit" className="hub-btn-primary w-full !min-h-[48px]">
            Save Agent
          </button>
        </form>
      </BottomSheet>

      <BottomSheet
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Import Agent JSON"
        subtitle="Upload an exported .json template or paste an AgentProfile JSON payload"
      >
        <form onSubmit={handleImportAgentSubmit} className="space-y-4">
          {importError && (
            <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
              {importError}
            </div>
          )}

          <div>
            <label
              htmlFor="agent-json-file"
              className="block text-xs font-medium text-[var(--hub-muted)] mb-1.5"
            >
              Load from .json file
            </label>
            <input
              id="agent-json-file"
              type="file"
              accept=".json,application/json"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                void file.text().then((txt) => {
                  setImportJsonText(txt);
                  setImportError('');
                });
              }}
              className="block w-full text-xs text-[var(--hub-muted)] file:mr-3 file:py-2 file:px-3 file:rounded-full file:border-0 file:text-xs file:font-semibold file:bg-[var(--m3-primary-container)] file:text-[var(--m3-on-primary-container)]"
            />
          </div>

          <div>
            <label
              htmlFor="agent-json-paste"
              className="block text-xs font-medium text-[var(--hub-muted)] mb-1"
            >
              Agent JSON Payload
            </label>
            <textarea
              id="agent-json-paste"
              data-testid="agent-import-textarea"
              rows={8}
              value={importJsonText}
              onChange={(e) => setImportJsonText(e.target.value)}
              placeholder='{"name":"SQL Reviewer","systemPrompt":"Review queries safely.","defaultModelId":"demo-sandbox","defaultChatMode":"professional"}'
              className="w-full p-3 rounded-xl border border-[var(--m3-outline)] bg-[var(--m3-surface)] font-mono text-xs text-[var(--hub-ink)]"
              required
            />
          </div>

          <button
            type="submit"
            data-testid="agent-import-submit-btn"
            className="hub-btn-primary w-full !min-h-[48px]"
          >
            Validate &amp; Import Agent
          </button>
        </form>
      </BottomSheet>
    </div>
  );
}
