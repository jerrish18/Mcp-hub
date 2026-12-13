import MobileServersScreen from "./servers";
import { WorkspaceCard, WorkspaceHeading, useWorkspaceAppearance, useWorkspaceTheme, workspaceLayout } from '../../ui/workspace';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { fetch as expoFetch } from 'expo/fetch';
import { PROVIDER_INFO } from '@core/config/models';
import { syncLiveProviderModels, validateAllConfiguredProviderKeys } from '@core/services/llm/provider';
import { loadProviderKeys, saveProviderKeys } from '@core/services/storage/secureStorage';
import type { CloudProvider, ProviderKeys, ProviderValidationResult } from '@core/types';
import { loadMobilePrefs, saveMobilePrefs } from '../../services/storage/mobilePrefs';

export default function MobileSettingsScreen() {
  const appearance = useWorkspaceAppearance();
  const { section } = useLocalSearchParams<{ section?: string }>();
  const router = useRouter();
  const scrollRef = useRef<ScrollView>(null);
  const [providerOffset, setProviderOffset] = useState<number>();
  const [appearanceBusy, setAppearanceBusy] = useState(false);
  const [gemini, setGemini] = useState('');
  const [groq, setGroq] = useState('');
  const [openrouter, setOpenrouter] = useState('');
  const [modelscope, setModelscope] = useState('');
  const [amd, setAmd] = useState('');
  const [nvidia, setNvidia] = useState('');
  const [cloudflare, setCloudflare] = useState('');
  const [cloudflareAccountId, setCloudflareAccountId] = useState('');
  const [oledBlack, setOledBlack] = useState(false);
  const [biometricLockEnabled, setBiometricLockEnabled] = useState(false);
  const [confirmBeforeWrite, setConfirmBeforeWrite] = useState(true);
  const [localModelToolsEnabled, setLocalModelToolsEnabled] = useState(false);
  const [providerValidation, setProviderValidation] = useState<Partial<Record<CloudProvider, ProviderValidationResult>>>({});
  const [saved, setSaved] = useState(false);
  const [syncNotice, setSyncNotice] = useState('');

  useEffect(() => {
    void loadProviderKeys().then((keys) => {
      setGemini(keys.gemini ?? '');
      setGroq(keys.groq ?? '');
      setOpenrouter(keys.openrouter ?? '');
      setNvidia(keys.nvidia ?? '');
      setModelscope(keys.modelscope ?? '');
      setAmd(keys.amd ?? '');
      setCloudflare(keys.cloudflare ?? '');
      setCloudflareAccountId(keys.cloudflareAccountId ?? '');
      void validateAllConfiguredProviderKeys(keys, expoFetch as unknown as typeof fetch)
        .then(({ validation }) => setProviderValidation(validation))
        .catch(() => {});
    });
    void loadMobilePrefs().then((prefs) => {
      setOledBlack(Boolean(prefs.settings.oledDark));
      setBiometricLockEnabled(Boolean(prefs.settings.biometricLockEnabled));
      setConfirmBeforeWrite(Boolean(prefs.settings.confirmBeforeWrite));
      setLocalModelToolsEnabled(Boolean(prefs.settings.localModelToolsEnabled));
    });
  }, []);

  const theme = useWorkspaceTheme(oledBlack);
  const isDark = theme.dark;

  useEffect(() => {
    if (section === 'providers' && providerOffset !== undefined) {
      scrollRef.current?.scrollTo({ y: providerOffset, animated: false });
      router.setParams({ section: undefined });
    }
  }, [section, providerOffset, router]);

  const saveAppearance = async (save: () => Promise<void>) => {
    setAppearanceBusy(true);
    try {
      await save();
    } catch {
      Alert.alert('Appearance could not be saved', 'Try changing the setting again.');
    } finally {
      setAppearanceBusy(false);
    }
  };

  const currentKeysFromInputs = (): ProviderKeys => ({
    gemini: gemini.trim() || undefined,
    groq: groq.trim() || undefined,
    openrouter: openrouter.trim() || undefined,
    nvidia: nvidia.trim() || undefined,
    modelscope: modelscope.trim() || undefined,
    amd: amd.trim() || undefined,
    cloudflare: cloudflare.trim() || undefined,
    cloudflareAccountId: cloudflareAccountId.trim() || undefined,
  });

  const handleSave = async () => {
    const nextKeys = currentKeysFromInputs();
    await saveProviderKeys(nextKeys);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
    const { validation } = await validateAllConfiguredProviderKeys(
      nextKeys,
      expoFetch as unknown as typeof fetch
    );
    setProviderValidation(validation);
  };

  const handleSync = async () => {
    const keys = await loadProviderKeys();
    const [res, keyRes] = await Promise.all([
      syncLiveProviderModels(keys, expoFetch as unknown as typeof fetch),
      validateAllConfiguredProviderKeys(keys, expoFetch as unknown as typeof fetch),
    ]);
    setProviderValidation(keyRes.validation);
    setSyncNotice(`${res.models.length} verified models available. ${res.pending.length} free routes awaiting live verification.`);
  };

  const toggleSetting = async (
    key: 'oledDark' | 'biometricLockEnabled' | 'confirmBeforeWrite' | 'localModelToolsEnabled',
    next: boolean
  ) => {
    if (key === 'oledDark') setOledBlack(next);
    if (key === 'biometricLockEnabled') setBiometricLockEnabled(next);
    if (key === 'confirmBeforeWrite') setConfirmBeforeWrite(next);
    if (key === 'localModelToolsEnabled') setLocalModelToolsEnabled(next);
    const current = await loadMobilePrefs();
    await saveMobilePrefs({
      settings: { ...current.settings, [key]: next },
    });
  };

  if (section === 'connections') return <View style={{flex:1,backgroundColor:theme.background}}>
    <SafeAreaView edges={['top']}><Pressable onPress={()=>router.setParams({section:undefined,addUrl:undefined})}>
      <Text style={{padding:14,color:theme.accent}}>‹ Settings</Text>
    </Pressable></SafeAreaView>
    <MobileServersScreen/>
  </View>;

  const configuredStatuses = (['gemini', 'groq', 'openrouter', 'nvidia', 'modelscope', 'amd', 'cloudflare'] as CloudProvider[])
    .map((p) => providerValidation[p])
    .filter((v): v is ProviderValidationResult => Boolean(v && v.status !== 'unconfigured'));

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: theme.background }}>
      <ScrollView ref={scrollRef} contentContainerStyle={workspaceLayout.page} keyboardShouldPersistTaps="handled">
        <WorkspaceHeading title="Settings" subtitle="Manage security, appearance, and provider keys." />
        <Pressable onPress={()=>router.setParams({section:'connections'})}>
          <Text style={{padding:16,color:theme.accent,fontWeight:'600'}}>Connections ›</Text>
        </Pressable>

        <WorkspaceCard oledDark={oledBlack}>
          <Text style={{ fontSize: 15, fontWeight: '600', color: theme.text }}>
            Appearance
          </Text>
          <View style={workspaceLayout.row} accessibilityLabel="Theme">
            {(['system', 'light', 'dark'] as const).map(mode => {
              const selected = appearance.mode === mode;
              return (
                <Pressable key={mode} accessibilityRole="button" accessibilityState={{ selected, disabled: appearanceBusy }}
                  disabled={appearanceBusy} onPress={() => void saveAppearance(() => appearance.setMode(mode))}
                  style={({ pressed }) => [workspaceLayout.target, {
                    flexGrow: 1, paddingHorizontal: 12, opacity: pressed ? .75 : 1,
                    backgroundColor: selected ? theme.accentSurface : theme.mutedPanel,
                  }]}>
                  <Text style={{ color: selected ? theme.onAccentSurface : theme.text, textTransform: 'capitalize', fontWeight: '600' }}>{mode}</Text>
                </Pressable>
              );
            })}
          </View>
          <View style={workspaceLayout.row}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: theme.text, fontWeight: '600' }}>Reduce transparency</Text>
              <Text style={{ color: theme.muted, fontSize: 12 }}>
                {appearance.systemReduceTransparency ? 'Enabled by your device settings.' : 'Use opaque navigation and toolbars.'}
              </Text>
            </View>
            <Switch accessibilityLabel="Reduce transparency"
              disabled={appearanceBusy || appearance.systemReduceTransparency}
              value={appearance.reduceTransparency || appearance.systemReduceTransparency}
              onValueChange={value => void saveAppearance(() => appearance.setReduceTransparency(value))} />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 14, fontWeight: '500', color: theme.text }}>
                OLED Pure Black Dark Mode
              </Text>
              <Text style={{ fontSize: 12, color: theme.muted }}>
                True #000000 surface for OLED displays
              </Text>
            </View>
            <Switch accessibilityLabel="OLED black in dark mode" value={oledBlack} onValueChange={(v) => void toggleSetting('oledDark', v)} />
          </View>
        </WorkspaceCard>
        <WorkspaceCard>
          <Text accessibilityRole="header" style={{ fontSize: 15, fontWeight: '700', color: theme.text }}>Security and tool permissions</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 14, fontWeight: '500', color: theme.text }}>
                Biometric App Lock
              </Text>
              <Text style={{ fontSize: 12, color: theme.muted }}>
                Require biometrics on cold start and after 15s in background
              </Text>
            </View>
            <Switch
              accessibilityLabel="Biometric app lock"
              value={biometricLockEnabled}
              onValueChange={(v) => void toggleSetting('biometricLockEnabled', v)}
            />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 14, fontWeight: '500', color: theme.text }}>
                Confirm before write actions
              </Text>
              <Text style={{ fontSize: 12, color: theme.muted }}>
                Prompt before running non-read-only MCP tools
              </Text>
            </View>
            <Switch
              accessibilityLabel="Confirm before write actions"
              value={confirmBeforeWrite}
              onValueChange={(v) => void toggleSetting('confirmBeforeWrite', v)}
            />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 14, fontWeight: '500', color: theme.text }}>
                Enable MCP tools for local models
              </Text>
              <Text style={{ fontSize: 12, color: theme.muted }}>
                Allow local models on 127.0.0.1:11434 to invoke enabled MCP tools
              </Text>
            </View>
            <Switch
              accessibilityLabel="Enable MCP tools for local models"
              value={localModelToolsEnabled}
              onValueChange={(v) => void toggleSetting('localModelToolsEnabled', v)}
            />
          </View>
        </WorkspaceCard>

        <View onLayout={event => setProviderOffset(event.nativeEvent.layout.y)}>
          <WorkspaceCard oledDark={oledBlack}>
            <Text accessibilityRole="header" style={{ fontSize: 15, fontWeight: '700', color: theme.text }}>
              Provider API keys
            </Text>
            <Text style={{ fontSize: 12, color: theme.muted }}>
              Kilo Gateway uses verified free anonymous routes with no key required. Other provider keys are stored in device Keychain / Keystore (expo-secure-store) and remain subject to each provider&apos;s free-tier limits.
            </Text>
            <TextInput
              value={gemini}
              onChangeText={setGemini}
              secureTextEntry
              placeholder="Google Gemini API key"
              accessibilityLabel="Google Gemini API key"
              placeholderTextColor={theme.muted}
              style={{
                minHeight: 44,
                paddingHorizontal: 12,
                borderRadius: 12,
                backgroundColor: theme.panel,
                color: theme.text,
                borderWidth: 1,
                borderColor: theme.border,
              }}
            />
            <TextInput
              value={groq}
              onChangeText={setGroq}
              secureTextEntry
              placeholder="Groq API key"
              accessibilityLabel="Groq API key"
              placeholderTextColor={theme.muted}
              style={{
                minHeight: 44,
                paddingHorizontal: 12,
                borderRadius: 12,
                backgroundColor: theme.panel,
                color: theme.text,
                borderWidth: 1,
                borderColor: theme.border,
              }}
            />
            <TextInput
              value={openrouter}
              onChangeText={setOpenrouter}
              secureTextEntry
              placeholder="OpenRouter API key"
              accessibilityLabel="OpenRouter API key"
              placeholderTextColor={theme.muted}
              style={{
                minHeight: 44,
                paddingHorizontal: 12,
                borderRadius: 12,
                backgroundColor: theme.panel,
                color: theme.text,
                borderWidth: 1,
                borderColor: theme.border,
              }}
            />
            {([
              ['NVIDIA Build API key', nvidia, setNvidia],
              ['ModelScope access token', modelscope, setModelscope],
              ['AMD Token Factory key', amd, setAmd],
              ['Cloudflare Workers AI token', cloudflare, setCloudflare],
              ['Cloudflare account ID', cloudflareAccountId, setCloudflareAccountId],
            ] as const).map(([label, value, onChangeText]) => (
              <TextInput key={label} value={value} onChangeText={onChangeText} secureTextEntry
                autoCapitalize="none" placeholder={label} accessibilityLabel={label}
                placeholderTextColor={theme.muted}
                style={{ minHeight: 44, paddingHorizontal: 12, borderRadius: 12, backgroundColor: theme.panel,
                  color: theme.text, borderWidth: 1, borderColor: theme.border }} />
            ))}
            {configuredStatuses.length > 0 && (
              <View style={{ gap: 4 }}>
                {configuredStatuses.map((status) => (
                  <Text
                    key={status.provider}
                    style={{
                      fontSize: 12,
                      color: status.status === 'valid' ? theme.success : status.status === 'invalid_key' ? theme.danger : theme.warning,
                    }}
                  >
                    {PROVIDER_INFO[status.provider].name}: {status.badge}
                  </Text>
                ))}
              </View>
            )}
            <Text style={{ fontSize: 12, color: theme.muted }}>
              Saving keys checks each provider directly via /models. Non-free or blocked routes can still be enabled individually in the chat Model Picker.
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => void handleSave()}
              style={{ minHeight: 46, justifyContent: 'center', backgroundColor: theme.accent, borderRadius: 12, alignItems: 'center' }}
            >
              <Text style={{ color: theme.onAccent, fontWeight: '600' }}>
                {saved ? 'Saved to Keychain / Keystore' : 'Save & Verify Encrypted Keys'}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => void handleSync()}
              style={{
                minHeight: 44,
                justifyContent: 'center',
                borderColor: theme.border,
                borderWidth: 1,
                borderRadius: 12,
                alignItems: 'center',
                backgroundColor: theme.panel,
              }}
            >
              <Text style={{ color: isDark ? '#E2E8F0' : '#0F172A', fontWeight: '600' }}>
                Sync &amp; Verify Models
              </Text>
            </Pressable>
            {syncNotice ? (
              <Text accessibilityLiveRegion="polite" style={{ fontSize: 12, color: isDark ? '#CBD5E1' : '#334155' }}>{syncNotice}</Text>
            ) : null}
          </WorkspaceCard>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

