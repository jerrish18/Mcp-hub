import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  ChevronRight,
  Code2,
  Cpu,
  Database,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  GitBranch,
  KeyRound,
  Layers,
  MessageSquare,
  MessageSquarePlus,
  Palette,
  PlaySquare,
  PlugZap,
  Presentation,
  RefreshCw,
  Server,
  ShieldAlert,
  Sparkles,
  Terminal,
  Wrench,
} from 'lucide-react';
import { CONNECTOR_PRESETS } from '../../config/connectors';
import { getModelById } from '../../config/models';
import { buildAgentToolCatalog } from '../../services/llm/agentLoop';
import { CLOUD_PROVIDERS } from '../../services/llm/freeRegistry';
import { hasConfiguredCloudKey } from '../../services/llm/provider';
import { useHubStore } from '../../store/useHubStore';
import type { McpServerConfig } from '../../types';
import { AccordionSection } from '../../ui/AccordionSection';
import { BottomSheet } from '../../ui/BottomSheet';
import { OverflowMenu } from '../../ui/OverflowMenu';
import { cardStaggerContainer, cardStaggerItem } from '../../utils/motion';
import { summarizeWorkspaceUsage } from '../../utils/workspaceInsights';
import { QuickConnectSheet } from '../servers/QuickConnectSheet';
import { AppApiKeySection } from '../settings/AppApiKeySection';

interface DashboardScreenProps {
  onNavigateTab: (tab: 'chat' | 'connections' | 'agents' | 'settings') => void;
}

function getServerIcon(srv: McpServerConfig) {
  if (srv.presetId === 'youtube') return PlaySquare;
  if (srv.presetId === 'github') return GitBranch;
  if (srv.presetId === 'canva') return Palette;
  if (srv.presetId === 'notion') return FileText;
  if (srv.presetId === 'linear') return Layers;
  if (srv.presetId === 'slack') return MessageSquare;
  if (srv.presetId === 'gdrive') return FolderOpen;
  if (srv.presetId === 'postgres') return Database;
  return Server;
}

export function DashboardScreen({ onNavigateTab }: DashboardScreenProps) {
  const {
    authUser,
    servers,
    agents,
    conversations,
    activeConversationId,
    providerKeys,
    dynamicModels,
    startNewConversation,
    selectConversation,
    sendMessage,
    syncModels,
    syncWorkspaceNow,
  } = useHubStore();

  const [quickPrompt, setQuickPrompt] = useState('');
  const [quickConnectPreset, setQuickConnectPreset] = useState<'youtube' | 'github' | 'canva' | null>(
    null
  );
  const [appApiSheetOpen, setAppApiSheetOpen] = useState(false);

  const activeAgent = agents[0];
  const connectedServers = servers.filter((s) => s.status === 'connected');
  const { tools: activeTools } = buildAgentToolCatalog(activeAgent, servers);
  const readyProviderCount = CLOUD_PROVIDERS.filter((provider) =>
    hasConfiguredCloudKey(provider, providerKeys)
  ).length;
  const keyedProviderCount = CLOUD_PROVIDERS.filter(
    (provider) => provider !== 'kilo' && hasConfiguredCloudKey(provider, providerKeys)
  ).length;

  const usage = summarizeWorkspaceUsage(conversations);
  const recentConversations = conversations.slice(0, 4);

  const handleQuickLaunch = (e: React.FormEvent) => {
    e.preventDefault();
    const prompt = quickPrompt.trim();
    startNewConversation(activeAgent?.id);
    onNavigateTab('chat');
    if (prompt) {
      setQuickPrompt('');
      void sendMessage(prompt);
    }
  };

  const handleAskServer = (srv: McpServerConfig) => {
    const preset =
      srv.presetId === 'youtube' || srv.presetId === 'github' || srv.presetId === 'canva'
        ? CONNECTOR_PRESETS[srv.presetId]
        : null;
    startNewConversation(activeAgent?.id);
    onNavigateTab('chat');
    if (preset) {
      void sendMessage(preset.samplePrompt);
    }
  };

  const handleLaunchProStudio = (prompt: string) => {
    const architect = agents.find((a) => a.id === 'agent_pro_architect') ?? activeAgent;
    startNewConversation(architect?.id);
    onNavigateTab('chat');
    void sendMessage(prompt);
  };

  const firstName = authUser?.displayName?.split(' ')[0];

  return (
    <div className="workspace-scroll">
      <motion.div
        variants={cardStaggerContainer}
        initial="initial"
        animate="animate"
        className="workspace-content dashboard-content"
      >
        {/* Atmospheric Dusk Orchid Hero */}
        <motion.section variants={cardStaggerItem} className="hub-hero-surface dashboard-hero">
          <div className="dashboard-hero-pattern" aria-hidden="true" />
          <div className="dashboard-hero-content">
            <div className="dashboard-hero-heading">
              <div className="space-y-1.5 max-w-xl">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--m3-primary)]">
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{firstName ? `Welcome back, ${firstName}` : 'MCP Hub Workspace'}</span>
                </div>
                <h1>Workspace overview</h1>
                <p>
                  Choose a workspace mode, connect live MCP endpoints, or launch a canvas project.
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    startNewConversation(activeAgent?.id);
                    onNavigateTab('chat');
                  }}
                  className="hub-btn-primary"
                >
                  <MessageSquarePlus aria-hidden="true" className="w-4 h-4" />
                  <span>Open Chat</span>
                </button>

                <OverflowMenu label="Workspace actions" testId="dashboard-overflow-menu">
                  {(close) => (
                    <div className="space-y-0.5">
                      <button
                        type="button"
                        role="menuitem"
                        data-testid="dashboard-app-api-btn"
                        onClick={() => {
                          close();
                          setAppApiSheetOpen(true);
                        }}
                        className="w-full min-h-[40px] px-3 rounded-xl text-left text-xs font-medium text-[var(--hub-ink)] hover:bg-[var(--m3-surface-container)] flex items-center gap-2.5"
                      >
                        <Terminal className="w-4 h-4 text-[var(--m3-primary)]" />
                        <span>App API &amp; External Control</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          close();
                          void syncModels();
                        }}
                        className="w-full min-h-[40px] px-3 rounded-xl text-left text-xs font-medium text-[var(--hub-ink)] hover:bg-[var(--m3-surface-container)] flex items-center gap-2.5"
                      >
                        <RefreshCw className="w-4 h-4 text-[var(--hub-muted)]" />
                        <span>Refresh Model Catalog</span>
                      </button>
                      {authUser && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            close();
                            void syncWorkspaceNow();
                          }}
                          className="w-full min-h-[40px] px-3 rounded-xl text-left text-xs font-medium text-[var(--hub-ink)] hover:bg-[var(--m3-surface-container)] flex items-center gap-2.5"
                        >
                          <CheckCircle2 className="w-4 h-4 text-[var(--hub-muted)]" />
                          <span>Sync Cloud Workspace</span>
                        </button>
                      )}
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          close();
                          onNavigateTab('settings');
                        }}
                        className="w-full min-h-[40px] px-3 rounded-xl text-left text-xs font-medium text-[var(--hub-ink)] hover:bg-[var(--m3-surface-container)] flex items-center gap-2.5"
                      >
                        <KeyRound className="w-4 h-4 text-[var(--hub-muted)]" />
                        <span>Provider API Keys</span>
                      </button>
                    </div>
                  )}
                </OverflowMenu>
              </div>
            </div>

            <form onSubmit={handleQuickLaunch} className="dashboard-quick-launch">
              <input
                type="text"
                value={quickPrompt}
                onChange={(event) => setQuickPrompt(event.target.value)}
                placeholder="Ask an agent to research, analyze, or build something..."
                aria-label="Quick launch prompt"
              />
              <button type="submit" aria-label="Run in Workspace" className="hub-btn-primary">
                <span className="hidden sm:inline">Run</span>
                <ArrowRight aria-hidden="true" className="w-4 h-4" />
              </button>
            </form>
          </div>
        </motion.section>

        {/* Quiet 4-Card KPI Strip */}
        <motion.section variants={cardStaggerItem} className="dashboard-card-grid">
          <button
            type="button"
            onClick={() => onNavigateTab('connections')}
            className="hub-glass-card hub-glass-interactive dashboard-stat p-4 text-left"
          >
            <div className="flex items-center justify-between text-xs text-[var(--hub-muted)]">
              <span>Connected Servers</span>
              <Server className="w-4 h-4" />
            </div>
            <div className="mt-2 font-display text-2xl font-bold tabular-nums text-[var(--hub-ink)]">
              {connectedServers.length} / {servers.length}
            </div>
            <div className="mt-0.5 text-xs text-[var(--hub-muted)]">Live MCP endpoints</div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('connections')}
            className="hub-glass-card hub-glass-interactive dashboard-stat p-4 text-left"
          >
            <div className="flex items-center justify-between text-xs text-[var(--hub-muted)]">
              <span>Active MCP Tools</span>
              <Wrench className="w-4 h-4" />
            </div>
            <div className="mt-2 font-display text-2xl font-bold tabular-nums text-[var(--hub-ink)]">
              {activeTools.length}
            </div>
            <div className="mt-0.5 text-xs text-[var(--hub-muted)]">Ready for tool calls</div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('settings')}
            className="hub-glass-card hub-glass-interactive dashboard-stat p-4 text-left"
          >
            <div className="flex items-center justify-between text-xs text-[var(--hub-muted)]">
              <span>Cloud Providers</span>
              <KeyRound className="w-4 h-4" />
            </div>
            <div className="mt-2 font-display text-2xl font-bold tabular-nums text-[var(--hub-ink)]">
              {readyProviderCount} / {CLOUD_PROVIDERS.length}
            </div>
            <div className="mt-0.5 text-xs text-[var(--hub-muted)]">
              {keyedProviderCount > 0
                ? `${keyedProviderCount} API key${keyedProviderCount === 1 ? '' : 's'} active`
                : 'Kilo ready · Add keys'}
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('chat')}
            className="hub-glass-card hub-glass-interactive dashboard-stat p-4 text-left"
          >
            <div className="flex items-center justify-between text-xs text-[var(--hub-muted)]">
              <span>Saved Chats</span>
              <MessageSquare className="w-4 h-4" />
            </div>
            <div className="mt-2 font-display text-2xl font-bold tabular-nums text-[var(--hub-ink)]">
              {conversations.length}
            </div>
            <div className="mt-0.5 text-xs text-[var(--hub-muted)]">Workspace history</div>
          </button>
        </motion.section>

        {/* Create in Canvas — 4 Tactile Studio Tiles */}
        <motion.section variants={cardStaggerItem} className="space-y-3">
          <div className="flex items-baseline justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-bold text-[var(--hub-ink)]">
                Create in Canvas
              </h2>
              <p className="text-xs text-[var(--hub-muted)]">
                Launch a structured deck, workbook, brief, or web project.
              </p>
            </div>
          </div>

          <div className="dashboard-card-grid">
            {[
              {
                id: 'pptx',
                title: 'Presentation',
                subtitle: 'Slides & speaker notes',
                Icon: Presentation,
                prompt:
                  'Build a 4-slide Q3 executive presentation deck (.pptx) with KPI metrics and rollout milestones.',
              },
              {
                id: 'xlsx',
                title: 'Excel workbook',
                subtitle: 'Multi-sheet budgets',
                Icon: FileSpreadsheet,
                prompt:
                  'Generate a multi-sheet Q3 financial Excel workbook (.xlsx) with P&L and department budgets.',
              },
              {
                id: 'pdf_docx',
                title: 'PDF or Word report',
                subtitle: 'Executive briefs',
                Icon: FileText,
                prompt:
                  'Write an Enterprise MCP Implementation Brief report as a downloadable PDF.',
              },
              {
                id: 'canvas',
                title: 'Website project',
                subtitle: 'Live HTML/CSS/JS preview',
                Icon: Code2,
                prompt:
                  'Build a multi-file web app Sprint Taskboard (index.html, styles.css, app.js) ready for Pro Canvas IDE and GitHub sync.',
              },
            ].map(({ id, title, subtitle, Icon, prompt }) => (
              <button
                key={id}
                type="button"
                data-testid={`dashboard-studio-${id}`}
                onClick={() => handleLaunchProStudio(prompt)}
                className="hub-glass-card hub-glass-interactive dashboard-studio-card p-4 text-left flex flex-col justify-between gap-3"
              >
                <div className="flex items-center justify-between">
                  <span className="hub-medallion">
                    <Icon className="w-4 h-4" />
                  </span>
                  <ChevronRight className="w-4 h-4 text-[var(--hub-muted)]" />
                </div>
                <div>
                  <div className="font-display text-sm font-semibold text-[var(--hub-ink)] truncate">
                    {title}
                  </div>
                  <div className="text-xs text-[var(--hub-muted)] truncate mt-0.5">
                    {subtitle}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </motion.section>

        {/* Recent Conversations (Editorial List Matching Reference Style) */}
        <motion.section variants={cardStaggerItem} className="hub-glass-card p-4 sm:p-5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-bold text-[var(--hub-ink)]">
                Recent Conversations
              </h2>
              <p className="text-xs text-[var(--hub-muted)]">
                Resume a thread or start fresh with the mode picker
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('chat')}
              className="min-h-[38px] px-3 rounded-full text-xs font-semibold text-[var(--m3-primary)] hover:bg-[var(--m3-primary-container)]/50 transition-colors"
            >
              Open Chat
            </button>
          </div>

          {recentConversations.length === 0 ? (
            <p className="text-xs text-[var(--hub-muted)] py-3">
              No conversations yet. Open Chat to choose General, Pro, Study, or Code.
            </p>
          ) : (
            <div className="divide-y divide-[var(--m3-outline)]/65">
              {recentConversations.map((conv) => {
                const model = getModelById(conv.modelId, dynamicModels);
                const isCurrent = conv.id === activeConversationId;
                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => {
                      selectConversation(conv.id);
                      onNavigateTab('chat');
                    }}
                    className="w-full min-h-[56px] py-2.5 flex items-center justify-between gap-3 text-left hover:opacity-85 transition-opacity"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="hub-medallion">
                        <MessageSquare className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[var(--hub-ink)] truncate">
                          {conv.title}
                        </div>
                        <div className="text-xs text-[var(--hub-muted)] truncate mt-0.5 tabular-nums">
                          {model.label} · {conv.messages.length} msgs
                          {isCurrent ? ' · Active' : ''}
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[var(--hub-muted)] shrink-0" />
                  </button>
                );
              })}
            </div>
          )}
        </motion.section>

        {/* Collapsed Accordion 1: Platform Integrations */}
        <motion.div variants={cardStaggerItem}>
          <AccordionSection
            title="Platform Integrations"
            subtitle="1-tap setup for YouTube, GitHub, Canva & custom MCP servers"
            icon={<PlugZap className="w-4 h-4" />}
            badge={
              <span className="text-xs font-medium text-[var(--hub-muted)] tabular-nums">
                {connectedServers.length}/{servers.length} active
              </span>
            }
            defaultOpen={false}
            headerRight={
              <button
                type="button"
                onClick={() => onNavigateTab('connections')}
                className="min-h-[36px] px-3 rounded-full text-xs font-semibold text-[var(--m3-primary)] hover:bg-[var(--m3-primary-container)]/50 whitespace-nowrap"
              >
                Manage
              </button>
            }
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {servers.map((srv) => {
                const Icon = getServerIcon(srv);
                const presetKey =
                  srv.presetId === 'youtube' ||
                  srv.presetId === 'github' ||
                  srv.presetId === 'canva'
                    ? srv.presetId
                    : null;
                const presetMeta = presetKey ? CONNECTOR_PRESETS[presetKey] : null;
                const isConnected = srv.status === 'connected';
                const enabledTools = srv.tools.length - srv.disabledTools.length;

                return (
                  <div
                    key={srv.id}
                    data-testid={`dashboard-connector-${srv.id}`}
                    className="rounded-2xl border border-[var(--m3-outline)]/80 bg-[var(--m3-surface-container)]/75 p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <span className="hub-medallion">
                          <Icon className="w-4 h-4" />
                        </span>
                        <div className="min-w-0">
                          <h3 className="font-display text-sm font-semibold text-[var(--hub-ink)] truncate">
                            {srv.name}
                          </h3>
                          <p className="text-xs text-[var(--hub-muted)] line-clamp-2 mt-0.5">
                            {presetMeta ? presetMeta.tagline : srv.url}
                          </p>
                        </div>
                      </div>

                      <div className="shrink-0">
                        {isConnected ? (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Connected
                          </span>
                        ) : srv.status === 'error' || srv.status === 'auth_expired' ? (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 dark:text-rose-400 whitespace-nowrap">
                            <ShieldAlert className="w-3.5 h-3.5" />
                            Needs auth
                          </span>
                        ) : (
                          <span className="text-xs text-[var(--hub-muted)] whitespace-nowrap">
                            Setup needed
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3 pt-2 border-t border-[var(--m3-outline)]/60">
                      <div className="text-xs text-[var(--hub-muted)] tabular-nums truncate">
                        {srv.tools.length > 0
                          ? `${enabledTools}/${srv.tools.length} tools`
                          : 'Discovers tools on connect'}
                      </div>
                      <div className="shrink-0">
                        {isConnected ? (
                          <button
                            type="button"
                            onClick={() => handleAskServer(srv)}
                            aria-label={`Ask ${srv.name}`}
                            style={{
                              backgroundColor: 'var(--m3-primary-container)',
                              color: 'var(--m3-on-primary-container)',
                            }}
                            className="min-h-[38px] px-3.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                            <span>Ask</span>
                          </button>
                        ) : presetKey ? (
                          <button
                            type="button"
                            onClick={() => setQuickConnectPreset(presetKey)}
                            aria-label={`Connect ${srv.name}`}
                            className="hub-btn-primary !min-h-[38px] !px-4 !text-xs"
                          >
                            Connect
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onNavigateTab('connections')}
                            aria-label={`Configure ${srv.name}`}
                            className="workspace-secondary !min-h-[38px]"
                          >
                            Configure
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </AccordionSection>
        </motion.div>

        {/* Collapsed Accordion 2: Quick-Start Agents & Usage */}
        <motion.div variants={cardStaggerItem}>
          <AccordionSection
            title="Quick-Start Agents & Usage"
            subtitle="Launch specialized agent profiles or inspect token & latency telemetry"
            icon={<Bot className="w-4 h-4" />}
            badge={
              <span className="text-xs font-medium text-[var(--hub-muted)] tabular-nums">
                {agents.length} agents · {usage.length} models
              </span>
            }
            defaultOpen={false}
            headerRight={
              <button
                type="button"
                onClick={() => onNavigateTab('agents')}
                className="min-h-[36px] px-3 rounded-full text-xs font-semibold text-[var(--m3-primary)] hover:bg-[var(--m3-primary-container)]/50 whitespace-nowrap"
              >
                All Agents
              </button>
            }
          >
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-[var(--hub-muted)] uppercase tracking-wider">
                  Agent Profiles
                </h3>
                <div className="divide-y divide-[var(--m3-outline)]/60">
                  {agents.slice(0, 4).map((agent) => {
                    const model = getModelById(agent.defaultModelId, dynamicModels);
                    return (
                      <button
                        key={agent.id}
                        type="button"
                        onClick={() => {
                          startNewConversation(agent.id);
                          onNavigateTab('chat');
                        }}
                        className="w-full min-h-[52px] py-2 flex items-center justify-between gap-3 text-left hover:opacity-80 transition-opacity"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="hub-medallion">
                            <Bot className="w-4 h-4" />
                          </span>
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-[var(--hub-ink)] truncate">
                              {agent.name}
                            </div>
                            <div className="text-xs text-[var(--hub-muted)] truncate flex items-center gap-1.5">
                              <Cpu className="w-3 h-3 shrink-0" />
                              <span className="truncate">{model.label}</span>
                              <span aria-hidden="true">·</span>
                              <span className="capitalize">{agent.defaultEffort}</span>
                            </div>
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-[var(--hub-muted)] shrink-0" />
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-[var(--hub-muted)] uppercase tracking-wider">
                  Model Usage
                </h3>
                {!usage.length ? (
                  <p className="text-xs text-[var(--hub-muted)] py-3">
                    Complete a chat run to see prompt tokens, average latency, and errors per model.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs text-[var(--hub-ink)]">
                      <thead className="text-[var(--hub-muted)]">
                        <tr>
                          <th className="py-1.5 pr-2 font-medium">Model</th>
                          <th className="py-1.5 pr-2 font-medium">Runs</th>
                          <th className="py-1.5 pr-2 font-medium">Tokens</th>
                          <th className="py-1.5 pr-2 font-medium">Latency</th>
                          <th className="py-1.5 font-medium">Err</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--m3-outline)]/50 tabular-nums">
                        {usage.map((row) => (
                          <tr key={row.modelId}>
                            <td className="py-2 pr-2 font-medium truncate max-w-[140px]">
                              {getModelById(row.modelId, dynamicModels)?.label ?? row.modelId}
                            </td>
                            <td className="py-2 pr-2">{row.runs}</td>
                            <td className="py-2 pr-2">{row.promptTokens.toLocaleString()}</td>
                            <td className="py-2 pr-2">{(row.averageMs / 1000).toFixed(2)}s</td>
                            <td className="py-2">{row.errors}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </AccordionSection>
        </motion.div>
      </motion.div>

      <QuickConnectSheet
        presetId={quickConnectPreset}
        server={
          quickConnectPreset
            ? servers.find(
                (s) =>
                  s.presetId === quickConnectPreset ||
                  s.id === CONNECTOR_PRESETS[quickConnectPreset].serverId
              )
            : undefined
        }
        onClose={() => setQuickConnectPreset(null)}
      />

      <BottomSheet
        open={appApiSheetOpen}
        onClose={() => setAppApiSheetOpen(false)}
        title="App API & External Control"
        subtitle="Generate API keys to control MCP Hub from external agents"
      >
        <AppApiKeySection compact />
      </BottomSheet>
    </div>
  );
}
