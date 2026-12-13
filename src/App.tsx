import { lazy, Suspense, useEffect, useState } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import { useShallow } from 'zustand/react/shallow';
import {
  Bot,
  ChevronRight,
  Fingerprint,
  KeyRound,
  MessageSquare,
  Settings,
  UserRound,
} from 'lucide-react';
import { AuthScreen } from './features/auth/AuthScreen';
import { OnboardingModal } from './features/onboarding/OnboardingModal';
import { parseMcpAddDeepLink } from './config/connectors';
import { subscribeGoogleAuth } from './services/auth/appAuth';
import { startBrowserControlBridge } from './services/control/browserBridge';
import { useHubStore, type HubTabId } from './store/useHubStore';
import { CATALOG_TTL } from './services/llm/freeRegistry';
import { BrandMark } from './ui/BrandMark';
import { AppLoader } from './ui/Skeleton';
import { useReducedTransparency } from './ui/appearance';
import { ErrorBoundary } from './ui/ErrorBoundary';
import { M3_SPRING, screenTransitionVariants } from './utils/motion';
import { applyPixelThemeVars } from './utils/theme';

const AgentsScreen = lazy(() => import('./features/agents/AgentsScreen').then(module => ({ default: module.AgentsScreen })));
const ChatScreen = lazy(() => import('./features/chat/ChatScreen').then(module => ({ default: module.ChatScreen })));
const ServersScreen = lazy(() => import('./features/servers/ServersScreen').then(module => ({ default: module.ServersScreen })));
const SettingsScreen = lazy(() => import('./features/settings/SettingsScreen').then(module => ({ default: module.SettingsScreen })));

const NAV_TABS: Array<{ id: HubTabId; label: string; Icon: typeof MessageSquare }> = [
  { id: 'chat', label: 'Chat', Icon: MessageSquare },
  { id: 'agents', label: 'Agents', Icon: Bot },
  { id: 'settings', label: 'Settings', Icon: Settings },
];

export default function App() {
  const {
    initialized,
    isLocked,
    passphraseVaultEnabled,
    vaultLocked,
    authUser,
    authGuestMode,
    syncStatus,
    activeTab,
    settings,
    setActiveTab,
    setPendingDeepLinkServer,
    pendingDeepLinkServer,
    setAuthUser,
    continueAsGuest,
    initializeApp,
    unlockApp,
    unlockVault,
    disconnectAllForBackground,
  } = useHubStore(useShallow((state) => ({
    initialized: state.initialized,
    isLocked: state.isLocked,
    passphraseVaultEnabled: state.passphraseVaultEnabled,
    vaultLocked: state.vaultLocked,
    authUser: state.authUser,
    authGuestMode: state.authGuestMode,
    syncStatus: state.syncStatus,
    activeTab: state.activeTab,
    settings: state.settings,
    setActiveTab: state.setActiveTab,
    setPendingDeepLinkServer: state.setPendingDeepLinkServer,
    pendingDeepLinkServer: state.pendingDeepLinkServer,
    setAuthUser: state.setAuthUser,
    continueAsGuest: state.continueAsGuest,
    initializeApp: state.initializeApp,
    unlockApp: state.unlockApp,
    unlockVault: state.unlockVault,
    disconnectAllForBackground: state.disconnectAllForBackground,
  })));
  const [settingsSection, setSettingsSection] = useState<'providers' | undefined>();
  const reduceTransparency = useReducedTransparency();

  useEffect(() => {
    document.documentElement.toggleAttribute('data-reduce-transparency', reduceTransparency);
  }, [reduceTransparency]);

  const [vaultPassphrase, setVaultPassphrase] = useState('');
  const [vaultUnlockError, setVaultUnlockError] = useState('');
  const [unlockingVault, setUnlockingVault] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const autostart = params.get('autostart') === '1';
    const deepLink = parseMcpAddDeepLink(window.location.href);
    if (deepLink) {
      setPendingDeepLinkServer(deepLink);
      params.delete('mcphub_add');
      params.delete('add_server');
      params.delete('name');
      params.delete('authType');
      const nextSearch = params.toString();
      const cleanUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`;
      window.history.replaceState({}, '', cleanUrl);
    }
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.registerProtocolHandler === 'function') {
        navigator.registerProtocolHandler(
          'web+mcphub',
          `${window.location.origin}/?mcphub_add=%s`
        );
      }
    } catch {
      // ignore unsupported protocol handler environments
    }
    void initializeApp(autostart);
  }, [initializeApp, setPendingDeepLinkServer]);

  useEffect(() => {
    if (pendingDeepLinkServer && initialized && !isLocked && !vaultLocked &&
        (authUser || authGuestMode) && settings.onboardingCompleted) {
      setActiveTab('connections');
    }
  }, [
    pendingDeepLinkServer, initialized, isLocked, vaultLocked,
    authUser, authGuestMode, settings.onboardingCompleted, setActiveTab,
  ]);

  useEffect(() => {
    return subscribeGoogleAuth((googleUser) => {
      if (googleUser) {
        setAuthUser(googleUser);
      } else if (useHubStore.getState().authUser?.provider === 'google') {
        setAuthUser(null);
      }
    });
  }, [setAuthUser]);

  useEffect(() => {
    if (!initialized || (!authUser && !authGuestMode)) return;
    return startBrowserControlBridge();
  }, [initialized, authUser, authGuestMode]);

  useEffect(() => {
    if (!initialized || isLocked || vaultLocked || (!authUser && !authGuestMode)) return;
    let disposed = false;
    let refreshing = false;
    let timer: number | undefined;
    const refresh = async () => {
      window.clearTimeout(timer);
      if (document.visibilityState !== 'visible' || refreshing) return;
      refreshing = true;
      let retrySoon = true;
      try {
        retrySoon = (await useHubStore.getState().syncModels()).transient;
      } catch {
        retrySoon = true;
      } finally {
        refreshing = false;
        if (!disposed) timer = window.setTimeout(refresh, retrySoon ? 60_000 : CATALOG_TTL - 60_000);
      }
    };
    void refresh();
    document.addEventListener('visibilitychange', refresh);
    return () => {
      disposed = true;
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [initialized, isLocked, vaultLocked, authUser, authGuestMode]);

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const applyTheme = () => {
      const useDark =
        settings.theme === 'dark' || (settings.theme === 'system' && media.matches);
      document.documentElement.classList.toggle('dark', useDark);
      applyPixelThemeVars(settings.accentTheme ?? 'pixel_blue', useDark, Boolean(settings.oledDark));
    };
    applyTheme();
    media.addEventListener('change', applyTheme);
    return () => media.removeEventListener('change', applyTheme);
  }, [settings.theme, settings.accentTheme, settings.oledDark]);

  // Battery-friendly lifecycle: close active MCP SSE streams when backgrounded
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        disconnectAllForBackground();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [disconnectAllForBackground]);

  if (!initialized) {
    return (
      <div
        style={{ background: 'var(--hub-ambient-glow), var(--m3-surface)' }}
        className="h-dvh flex items-center justify-center"
      >
        <AppLoader label="Opening MCP Hub…" />
      </div>
    );
  }

  if (isLocked) {
    return (
      <ErrorBoundary>
        <div
          style={{ background: 'var(--hub-ambient-glow), var(--m3-surface)' }}
          className="h-dvh flex items-center justify-center p-6"
        >
          <div className="hub-glass-card w-full max-w-sm p-6 text-center space-y-5">
            <div className="hub-medallion w-14 h-14 mx-auto">
              <Fingerprint className="w-7 h-7" />
            </div>
            <div className="space-y-1.5">
              <h1 className="font-display text-xl font-bold text-[var(--hub-ink)]">
                MCP Hub Locked
              </h1>
              <p className="text-xs text-[var(--hub-muted)] leading-relaxed">
                Verify identity to unlock encrypted API keys and MCP servers.
              </p>
            </div>
            <button
              type="button"
              onClick={unlockApp}
              className="hub-btn-primary w-full min-h-[48px]"
            >
              Unlock MCP Hub
            </button>
          </div>
        </div>
      </ErrorBoundary>
    );
  }

  if (passphraseVaultEnabled && vaultLocked) {
    return (
      <ErrorBoundary>
        <div
          style={{ background: 'var(--hub-ambient-glow), var(--m3-surface)' }}
          className="h-dvh flex items-center justify-center p-6"
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!vaultPassphrase) return;
              setUnlockingVault(true);
              setVaultUnlockError('');
              try {
                const ok = await unlockVault(vaultPassphrase);
                if (!ok) {
                  setVaultUnlockError('Incorrect vault passphrase.');
                } else {
                  setVaultPassphrase('');
                }
              } finally {
                setUnlockingVault(false);
              }
            }}
            className="hub-glass-card w-full max-w-sm p-6 space-y-5"
          >
            <div className="text-center space-y-2">
              <div className="hub-medallion w-14 h-14 mx-auto">
                <KeyRound className="w-7 h-7" />
              </div>
              <h1 className="font-display text-xl font-bold text-[var(--hub-ink)]">
                Unlock Secret Vault
              </h1>
              <p className="text-xs text-[var(--hub-muted)] leading-relaxed">
                Enter your PBKDF2 vault passphrase to derive the in-memory AES-GCM key for API keys and MCP tokens.
              </p>
            </div>
            <div className="space-y-2">
              <label htmlFor="vault-unlock-passphrase" className="sr-only">
                Vault passphrase
              </label>
              <input
                id="vault-unlock-passphrase"
                type="password"
                autoFocus
                value={vaultPassphrase}
                onChange={(e) => setVaultPassphrase(e.target.value)}
                placeholder="Enter vault passphrase"
                style={{
                  backgroundColor: 'var(--m3-surface)',
                  borderColor: 'var(--m3-outline)',
                }}
                className="w-full min-h-[46px] px-4 rounded-2xl border text-sm text-[var(--hub-ink)]"
              />
              {vaultUnlockError && (
                <p className="text-xs text-[var(--hub-danger)]">{vaultUnlockError}</p>
              )}
            </div>
            <button
              type="submit"
              disabled={unlockingVault || !vaultPassphrase}
              className="hub-btn-primary w-full min-h-[48px]"
            >
              {unlockingVault ? 'Deriving Key…' : 'Unlock Vault'}
            </button>
          </form>
        </div>
      </ErrorBoundary>
    );
  }

  if (!authUser && !authGuestMode) {
    return (
      <ErrorBoundary>
        <MotionConfig reducedMotion="user">
          <AuthScreen onAuthenticated={setAuthUser} onContinueGuest={continueAsGuest} />
        </MotionConfig>
      </ErrorBoundary>
    );
  }

  const navTab = activeTab === 'connections' ? 'settings' : activeTab;
  const currentTabMeta = NAV_TABS.find(({ id }) => id === navTab);

  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <div className="workspace-shell">
          <a className="workspace-skip" href="#workspace-main">Skip to content</a>

          {/* Frosted Slim Desktop & Tablet Sidebar */}
          <aside className="workspace-sidebar">
            <button
              type="button"
              className="workspace-brand"
              onClick={() => setActiveTab('chat')}
              aria-label="MCP Hub Overview"
            >
              <BrandMark />
              <span>MCP Hub</span>
            </button>

            <nav aria-label="Primary navigation" className="workspace-nav">
              {NAV_TABS.map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  aria-label={label}
                  title={label}
                  aria-current={navTab === id ? 'page' : undefined}
                >
                  <Icon aria-hidden="true" />
                  <span>{label}</span>
                  {navTab === id && (
                    <ChevronRight aria-hidden="true" className="workspace-nav-chevron" />
                  )}
                </button>
              ))}
            </nav>

            <button
              type="button"
              className="workspace-account"
              onClick={() => setActiveTab('settings')}
              aria-label="Account settings"
            >
              {authUser?.photoURL ? (
                <img src={authUser.photoURL} alt="" className="workspace-avatar" />
              ) : (
                <span className="workspace-avatar">
                  <UserRound aria-hidden="true" />
                </span>
              )}
              <span className="min-w-0 text-left">
                <strong className="block truncate">
                  {authUser?.displayName || (authUser ? 'Your account' : 'Local workspace')}
                </strong>
                <small role="status">{authUser ? ({
                  idle: 'Signed in', pending: 'Changes pending', syncing: 'Syncing…',
                  synced: 'Synced', error: 'Sync failed',
                })[syncStatus] : 'Local session'}</small>
              </span>
            </button>
          </aside>

          {/* Main View Column */}
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            <header className="workspace-topbar">
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  className="workspace-brand md:hidden"
                  onClick={() => setActiveTab('chat')}
                  aria-label="MCP Hub Overview"
                >
                  <BrandMark />
                  <span>MCP Hub</span>
                </button>
                <span className="workspace-breadcrumb">MCP Hub</span>
                <ChevronRight aria-hidden="true" className="workspace-breadcrumb size-3.5 opacity-60" />
                <span className="workspace-location">{currentTabMeta?.label}</span>
              </div>

              {activeTab !== 'chat' && (
                <button
                  type="button"
                  onClick={() => setActiveTab('chat')}
                  className="hidden sm:inline-flex items-center gap-1.5 min-h-[36px] px-3.5 rounded-full border border-[var(--m3-outline)] bg-[var(--m3-surface-container)]/90 text-xs font-semibold text-[var(--hub-ink)] hover:border-[var(--m3-primary)]/50 transition-colors"
                >
                  <MessageSquare className="w-3.5 h-3.5 text-[var(--m3-primary)]" />
                  <span>Open Chat</span>
                </button>
              )}
            </header>

            <main id="workspace-main" tabIndex={-1} className="flex-1 min-w-0 min-h-0 overflow-hidden relative">
              <Suspense fallback={<AppLoader />}>
                <ErrorBoundary key={activeTab}>
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.div
                      key={activeTab}
                      variants={screenTransitionVariants}
                      initial="initial"
                      animate="animate"
                      exit="exit"
                      className="h-full min-h-0"
                    >
                      {activeTab === 'chat' && (
                        <ChatScreen
                          onOpenSettings={() => {
                            setSettingsSection('providers');
                            setActiveTab('settings');
                          }}
                        />
                      )}
                      {activeTab === 'connections' && <div className="flex h-full flex-col">
                        <button className="self-start px-6 py-3 text-sm font-semibold text-[var(--m3-primary)]" onClick={()=>setActiveTab('settings')}>‹ Settings</button>
                        <div className="min-h-0 flex-1"><ServersScreen /></div>
                      </div>}
                      {activeTab === 'agents' && <AgentsScreen onOpenChat={() => setActiveTab('chat')} />}
                      {activeTab === 'settings' && (
                        <SettingsScreen
                          onConnections={()=>setActiveTab('connections')}
                          initialSection={settingsSection}
                          onInitialSectionShown={() => setSettingsSection(undefined)}
                        />
                      )}
                    </motion.div>
                  </AnimatePresence>
                </ErrorBoundary>
              </Suspense>
            </main>
          </div>

          {/* Floating Mobile Frosted Bottom Dock */}
          <div className="workspace-mobile-dock-wrap">
            <nav aria-label="Mobile navigation" className="workspace-mobile-nav">
              {NAV_TABS.map(({ id, label, Icon }) => {
                const isActive = navTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setActiveTab(id)}
                    aria-label={label}
                    title={label}
                    aria-current={isActive ? 'page' : undefined}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="mobile-nav-indicator"
                        transition={M3_SPRING}
                        className="workspace-mobile-pill"
                        aria-hidden="true"
                      />
                    )}
                    <Icon aria-hidden="true" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          {!settings.onboardingCompleted && (
            <OnboardingModal
              onComplete={(tab) => {
                if (pendingDeepLinkServer) setActiveTab('connections');
                else if (tab) setActiveTab(tab);
              }}
            />
          )}
        </div>
      </MotionConfig>
    </ErrorBoundary>
  );
}
