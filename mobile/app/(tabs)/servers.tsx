import { WorkspaceCard, WorkspaceHeading, useWorkspaceTheme, workspaceLayout } from '../../ui/workspace';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useEffect, useState } from 'react';
import {
  Pressable,
  ScrollView,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { PRO_WORK_MCP_TEMPLATES } from '@core/config/connectors';
import {
  connectAndInspectServer,
  disconnectMcpServer,
  pingMcpServer,
} from '@core/services/mcp/client';
import { loadServerSecrets, saveServerSecrets } from '@core/services/storage/secureStorage';
import type { AuthType, McpServerConfig, ServerStatus } from '@core/types';
import { runExpoOAuthPkceFlow } from '../../services/auth/expoOAuth';
import { loadMobilePrefs, saveMobilePrefs } from '../../services/storage/mobilePrefs';

const STATUS_LABELS: Record<ServerStatus, string> = {
  connected: 'Connected',
  connecting: 'Connecting',
  disconnected: 'Disconnected',
  auth_expired: 'Credentials expired',
  error: 'Connection failed',
};

export default function MobileServersScreen() {
  const theme = useWorkspaceTheme();
  const params = useLocalSearchParams<{ addUrl?: string; addName?: string; addAuthType?: string }>();
  const [servers, setServers] = useState<McpServerConfig[]>([]);
  const [expandedToolsFor, setExpandedToolsFor] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState('');
  const [githubToken, setGithubToken] = useState('');
  const [connecting, setConnecting] = useState(false);
  const github = servers.find(s => s.id === 'srv_github' && s.url === 'virtual://github-api');
  const [newName, setNewName] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [newBearer, setNewBearer] = useState('');
  const [newAuthType, setNewAuthType] = useState<AuthType>('bearer');

  useEffect(() => {
    void loadMobilePrefs().then((prefs) => {
      setServers(prefs.servers);
      if (prefs.servers[0]) setExpandedToolsFor(prefs.servers[0].id);
    });
  }, []);

  useEffect(() => {
    if (params.addUrl) {
      setNewUrl(String(params.addUrl));
      setNewName(String(params.addName ?? 'Imported MCP Server'));
      const at = String(params.addAuthType ?? 'bearer');
      setNewAuthType(
        at === 'none' || at === 'bearer' || at === 'oauth_pkce' ? at : 'bearer'
      );
      setStatusMsg(`Prefilled deep-link server: ${params.addName ?? params.addUrl}`);
    }
  }, [params.addUrl, params.addName, params.addAuthType]);

  const persistServers = async (next: McpServerConfig[]) => {
    setServers(next);
    await saveMobilePrefs({ servers: next });
  };

  const handleTest = async (srv: McpServerConfig, token?: string) => {
    try {
      if (token && srv !== github) return;
      setConnecting(true);
      const secrets = token ? {bearerToken:token} : await loadServerSecrets(srv.id);
      const res = await connectAndInspectServer({ server: srv, secrets });
      if (token) {
        await saveServerSecrets(srv.id, secrets);
        setGithubToken('');
      }
      const now = Date.now();
      const next = servers.map((s) =>
        s.id === srv.id
          ? {
              ...s,
              status: 'connected' as const,
              enabled: true,
              tools: res.tools,
              resources: res.resources,
              prompts: res.prompts,
              protocolVersion: res.protocolVersion,
              latencyMs: res.latencyMs,
              lastPingAt: now,
              lastConnectedAt: now,
              lastError: undefined,
            }
          : s
      );
      await persistServers(next);
      setExpandedToolsFor(srv.id);
      setStatusMsg(`Connected to ${srv.name}: ${res.tools.length} tools (${res.latencyMs}ms)`);
    } catch (err) {
      if (token) {
        setStatusMsg('Could not connect GitHub. Check your token and network connection.');
        return;
      }
      const msg = err instanceof Error ? err.message : 'Connection failed';
      const next = servers.map((s) =>
        s.id === srv.id ? { ...s, status: 'error' as const, lastError: msg } : s
      );
      await persistServers(next);
      setStatusMsg(`${msg} Check HTTPS URL and token/OAuth credentials.`);
    } finally {
      setConnecting(false);
    }
  };

  const handlePing = async (srv: McpServerConfig) => {
    const secrets = await loadServerSecrets(srv.id);
    const outcome = await pingMcpServer({ server: srv, secrets });
    const now = Date.now();
    const next = servers.map((s) =>
      s.id === srv.id
        ? {
            ...s,
            status: (outcome.ok ? 'connected' : 'error') as McpServerConfig['status'],
            latencyMs: outcome.latencyMs,
            lastPingAt: now,
            lastError: outcome.ok ? undefined : outcome.error,
          }
        : s
    );
    await persistServers(next);
    setStatusMsg(outcome.ok ? `${srv.name} ping: ${outcome.latencyMs}ms` : outcome.error ?? 'Ping failed');
  };

  const handleDisconnect = async (srv: McpServerConfig) => {
    await disconnectMcpServer(srv.id);
    const next = servers.map((s) =>
      s.id === srv.id ? { ...s, status: 'disconnected' as const } : s
    );
    await persistServers(next);
    setStatusMsg(`Disconnected ${srv.name}`);
  };

  const handleToggleEnabled = async (srv: McpServerConfig, enabled: boolean) => {
    const next = servers.map((s) => (s.id === srv.id ? { ...s, enabled } : s));
    await persistServers(next);
  };

  const handleToggleTool = async (srvId: string, toolName: string) => {
    const next = servers.map((s) => {
      if (s.id !== srvId) return s;
      const disabled = s.disabledTools.includes(toolName)
        ? s.disabledTools.filter((t) => t !== toolName)
        : [...s.disabledTools, toolName];
      return { ...s, disabledTools: disabled };
    });
    await persistServers(next);
  };

  const handleAddServer = async () => {
    const name = newName.trim();
    const url = newUrl.trim();
    if (!name || !url) return;
    if (!url.startsWith('https://') && !url.startsWith('http://localhost') && !url.startsWith('http://127.0.0.1')) {
      setStatusMsg('Remote MCP servers must use HTTPS.');
      return;
    }
    const id = `srv_${Date.now()}`;
    const hasBearer = Boolean(newBearer.trim());
    const created: McpServerConfig = {
      id,
      name,
      url,
      authType: hasBearer ? 'bearer' : newAuthType,
      enabled: true,
      transportPreference: 'auto',
      status: 'disconnected',
      tools: [],
      resources: [],
      prompts: [],
      disabledTools: [],
    };
    if (hasBearer) {
      await saveServerSecrets(id, { bearerToken: newBearer.trim() });
    }
    await persistServers([...servers, created]);
    setNewName('');
    setNewUrl('');
    setNewBearer('');
    setStatusMsg(`Added ${name}. Tap Test Connection to inspect tools.`);
  };

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: theme.background }}>
      <ScrollView contentContainerStyle={workspaceLayout.page} keyboardShouldPersistTaps="handled">
        <WorkspaceHeading title="Connections" subtitle="Connect MCP servers and choose which tools your workspace can use." />
        {statusMsg ? (
          <Text accessibilityLiveRegion="polite" style={{ color: theme.accent, fontSize: 13 }}>{statusMsg}</Text>
        ) : null}

        {github && <WorkspaceCard>
          <Text style={{color:theme.text,fontWeight:'600'}}>GitHub pull requests</Text>
          <Text style={{color:theme.muted}}>Use a token with read access to pull requests. Check results are optional.</Text>
          <TextInput secureTextEntry autoCapitalize="none" autoCorrect={false}
            accessibilityLabel="GitHub token" value={githubToken} onChangeText={setGithubToken}
            placeholder="Personal access token" placeholderTextColor={theme.muted}
            style={{color:theme.text,padding:12,borderWidth:1,borderRadius:12,borderColor:theme.border}} />
          <Pressable accessibilityRole="button" disabled={!githubToken.trim() || connecting}
            onPress={()=>void handleTest(github, githubToken.trim())}>
            <Text style={{color:theme.accent,paddingVertical:12}}>{connecting ? 'Checking…' : 'Verify and connect GitHub'}</Text>
          </Pressable>
        </WorkspaceCard>}
        <WorkspaceCard>
          <Text style={{ fontSize: 14, fontWeight: '600', color: theme.text }}>
            Starter Templates
          </Text>
          <Text style={{ fontSize: 12, color: theme.muted }}>
            Tap a preset to prefill official HTTPS MCP settings. Workspace Sandbox is already active below.
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {PRO_WORK_MCP_TEMPLATES.map((tpl) => (
              <Pressable
                accessibilityRole="button"
                key={tpl.presetId}
                onPress={() => {
                  setNewName(tpl.name);
                  setNewUrl(tpl.defaultUrl);
                  setNewAuthType(tpl.defaultAuthType);
                  setStatusMsg(`Prefilled ${tpl.name} template. Add token if needed and tap Add Server.`);
                }}
                style={{
                  minHeight: 44,
                  justifyContent: 'center',
                  paddingHorizontal: 12,
                  borderRadius: 10,
                  borderWidth: 1,
                  borderColor: theme.border,
                  backgroundColor: theme.background,
                }}
              >
                <Text style={{ color: theme.text, fontSize: 12, fontWeight: '600' }}>{tpl.name}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </WorkspaceCard>

        <WorkspaceCard>
          <Text style={{ fontSize: 14, fontWeight: '600', color: theme.text }}>
            Add Remote MCP Server
          </Text>
          <TextInput
            value={newName}
            onChangeText={setNewName}
            placeholder="Server name"
            accessibilityLabel="Server name"
            placeholderTextColor={theme.muted}
            style={{
              minHeight: 44,
              paddingHorizontal: 12,
              borderRadius: 10,
              backgroundColor: theme.background,
              color: theme.text,
              borderWidth: 1,
              borderColor: theme.border,
            }}
          />
          <TextInput
            value={newUrl}
            onChangeText={setNewUrl}
            autoCapitalize="none"
            placeholder="https://mcp.example.com/mcp"
            accessibilityLabel="Server URL"
            placeholderTextColor={theme.muted}
            style={{
              minHeight: 44,
              paddingHorizontal: 12,
              borderRadius: 10,
              backgroundColor: theme.background,
              color: theme.text,
              borderWidth: 1,
              borderColor: theme.border,
            }}
          />
          <TextInput
            value={newBearer}
            onChangeText={setNewBearer}
            secureTextEntry
            placeholder="Optional bearer token"
            accessibilityLabel="Bearer token"
            placeholderTextColor={theme.muted}
            style={{
              minHeight: 44,
              paddingHorizontal: 12,
              borderRadius: 10,
              backgroundColor: theme.background,
              color: theme.text,
              borderWidth: 1,
              borderColor: theme.border,
            }}
          />
          <Pressable
            accessibilityRole="button"
            onPress={() => void handleAddServer()}
            style={{ minHeight: 44, justifyContent: 'center', backgroundColor: theme.accent, borderRadius: 10, alignItems: 'center' }}
          >
            <Text style={{ color: theme.onAccent, fontWeight: '600' }}>Add Server</Text>
          </Pressable>
        </WorkspaceCard>

        {servers.map((srv) => {
          const expanded = expandedToolsFor === srv.id;
          return (
            <View
              key={srv.id}
              style={{
                padding: 16,
                borderRadius: 16,
                backgroundColor: theme.panel,
                borderWidth: 1,
                borderColor: theme.border,
                gap: 8,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <Text style={{ fontSize: 16, fontWeight: '600', color: theme.text, flex: 1 }}>
                  {srv.name}
                </Text>
                <Switch
                  accessibilityLabel={`Enable ${srv.name}`}
                  value={srv.enabled}
                  onValueChange={(v) => void handleToggleEnabled(srv, v)}
                />
              </View>
              <Text style={{ fontSize: 13, color: theme.muted }}>{srv.url}</Text>
              <Text style={{ fontSize: 12, fontWeight: '600', color: srv.lastError ? theme.danger : theme.muted }}>
                {STATUS_LABELS[srv.status]} · {srv.tools.length - srv.disabledTools.length}/{srv.tools.length} tools
                {srv.protocolVersion ? ` · ${srv.protocolVersion}` : ''}
                {typeof srv.latencyMs === 'number' && srv.status === 'connected' ? ` · ${srv.latencyMs}ms` : ''}
              </Text>
              {srv.lastError ? (
                <Text style={{ fontSize: 12, color: theme.danger }}>
                  {srv.lastError} — Verify HTTPS URL and credentials, then tap Test Connection.
                </Text>
              ) : null}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => void handleTest(srv)}
                  style={{ minHeight: 44, justifyContent: 'center', backgroundColor: theme.accent, paddingHorizontal: 14, borderRadius: 10 }}
                >
                  <Text style={{ color: theme.onAccent, fontWeight: '600' }}>Test Connection</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setExpandedToolsFor(expanded ? null : srv.id)}
                  style={{ minHeight: 44, justifyContent: 'center', backgroundColor: theme.mutedPanel, paddingHorizontal: 14, borderRadius: 10 }}
                >
                  <Text style={{ color: theme.text, fontWeight: '600' }}>
                    {expanded ? 'Hide Tools' : `Tools (${srv.tools.length})`}
                  </Text>
                </Pressable>
                {srv.status === 'connected' && (
                  <>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => void handlePing(srv)}
                      style={{ minHeight: 44, justifyContent: 'center', backgroundColor: theme.mutedPanel, paddingHorizontal: 14, borderRadius: 10 }}
                    >
                      <Text style={{ color: theme.text, fontWeight: '600' }}>Ping</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => void handleDisconnect(srv)}
                      style={{ minHeight: 44, justifyContent: 'center', backgroundColor: theme.mutedPanel, paddingHorizontal: 14, borderRadius: 10 }}
                    >
                      <Text style={{ color: theme.text, fontWeight: '600' }}>Disconnect</Text>
                    </Pressable>
                  </>
                )}
                {srv.authType === 'oauth_pkce' && (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => void runExpoOAuthPkceFlow({ serverUrl: srv.url })}
                    style={{ minHeight: 44, justifyContent: 'center', backgroundColor: '#0F172A', paddingHorizontal: 14, borderRadius: 10 }}
                  >
                    <Text style={{ color: theme.onAccent, fontWeight: '600' }}>OAuth Sign-In</Text>
                  </Pressable>
                )}
              </View>

              {expanded && (
                <View style={{ paddingTop: 8, borderTopWidth: 1, borderTopColor: theme.border, gap: 6 }}>
                  <Text style={{ fontSize: 11, color: theme.muted }}>
                    Read-only tools run automatically · Write actions pause for approval
                  </Text>
                  {srv.tools.length === 0 ? (
                    <Text style={{ fontSize: 12, color: theme.muted }}>
                      Tap Test Connection to preview discovered tools.
                    </Text>
                  ) : (
                    srv.tools.map((tool) => {
                      const enabled = !srv.disabledTools.includes(tool.name);
                      const readOnly = tool.annotations?.readOnlyHint === true;
                      return (
                        <View
                          key={tool.name}
                          style={{
                            padding: 10,
                            borderRadius: 10,
                            backgroundColor: theme.background,
                            borderWidth: 1,
                            borderColor: theme.border,
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 8,
                          }}
                        >
                          <View style={{ flex: 1 }}>
                            <Text style={{ fontSize: 13, fontWeight: '600', color: theme.text }}>{tool.name}</Text>
                            <Text style={{ fontSize: 11, color: readOnly ? '#10B981' : '#F59E0B' }}>
                              {readOnly ? 'Read-only (auto-runs)' : 'Write approval required'}
                            </Text>
                          </View>
                          <Switch
                            accessibilityLabel={`Toggle tool ${tool.name}`}
                            value={enabled}
                            onValueChange={() => void handleToggleTool(srv.id, tool.name)}
                          />
                        </View>
                      );
                    })
                  )}
                </View>
              )}
            </View>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}
