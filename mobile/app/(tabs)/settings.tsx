import { WorkspaceCard, WorkspaceHeading, useWorkspaceTheme, workspaceBlue } from '../../ui/workspace';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useEffect, useState } from 'react';
import {
  Linking,
  Pressable,
  ScrollView,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { fetch as expoFetch } from 'expo/fetch';
import { PROVIDER_INFO } from '@core/config/models';
import { syncLiveProviderModels, validateAllConfiguredProviderKeys } from '@core/services/llm/provider';
import { loadProviderKeys, saveProviderKeys } from '@core/services/storage/secureStorage';
import type { CloudProvider, ProviderKeys, ProviderValidationResult } from '@core/types';
import { loadMobilePrefs, saveMobilePrefs } from '../../services/storage/mobilePrefs';

export default function MobileSettingsScreen() {
  const [gemini, setGemini] = useState('');
  const [geminiFreeProjectConfirmed, setGeminiFreeProjectConfirmed] = useState(false);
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
      setGeminiFreeProjectConfirmed(keys.geminiFreeProjectConfirmed === true);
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

  const handleSave = async () => {
    const currentKeys: ProviderKeys = await loadProviderKeys();
    const nextKeys: ProviderKeys = {
      ...currentKeys,
      gemini: gemini.trim() || undefined,
      geminiFreeProjectConfirmed: Boolean(gemini.trim() && geminiFreeProjectConfirmed),
    };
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
    const { models, validation } = await syncLiveProviderModels(keys, expoFetch as unknown as typeof fetch);
    setProviderValidation(validation);
    setSyncNotice(`${models.length} shortlist models available.`);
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

  const configuredStatuses = (['gemini'] as const)
    .map((p) => providerValidation[p])
    .filter((v): v is ProviderValidationResult => Boolean(v && v.status !== 'unconfigured'));

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: theme.background }}>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 14 }}>
        <WorkspaceHeading title="Settings" subtitle="Manage security, appearance, and provider keys." />

        <WorkspaceCard oledDark={oledBlack}>
          <Text style={{ fontSize: 15, fontWeight: '600', color: theme.text }}>
            Appearance & Security
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 14, fontWeight: '500', color: theme.text }}>
                OLED Pure Black Dark Mode
              </Text>
              <Text style={{ fontSize: 12, color: theme.muted }}>
                True #000000 surface for OLED displays
              </Text>
            </View>
            <Switch value={oledBlack} onValueChange={(v) => void toggleSetting('oledDark', v)} />
          </View>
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
              value={localModelToolsEnabled}
              onValueChange={(v) => void toggleSetting('localModelToolsEnabled', v)}
            />
          </View>
        </WorkspaceCard>

        <WorkspaceCard oledDark={oledBlack}>
          <Text style={{ fontSize: 15, fontWeight: '600', color: theme.text }}>
            Provider API keys
          </Text>
          <TextInput
            value={gemini}
            onChangeText={(value) => {
              setGemini(value);
              setGeminiFreeProjectConfirmed(false);
            }}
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
          <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(PROVIDER_INFO.gemini.signupUrl)}
            style={{ minHeight: 44, justifyContent: 'center' }}>
            <Text style={{ color: workspaceBlue }}>Open Google AI Studio</Text>
          </Pressable>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={{ color: theme.text, flex: 1 }}>This key is from an AI Studio project with billing disabled.</Text>
            <Switch accessibilityLabel="Gemini project has billing disabled" disabled={!gemini.trim()}
              value={geminiFreeProjectConfirmed} onValueChange={setGeminiFreeProjectConfirmed} />
          </View>
          {configuredStatuses.length > 0 && (
            <View style={{ gap: 4 }}>
              {configuredStatuses.map((status) => (
                <Text
                  key={status.provider}
                  style={{
                    fontSize: 12,
                    color: status.status === 'valid' ? '#10B981' : status.status === 'invalid_key' ? '#EF4444' : '#F59E0B',
                  }}
                >
                  {PROVIDER_INFO[status.provider].name}: {status.badge}
                </Text>
              ))}
            </View>
          )}
          <Text style={{ fontSize: 12, color: theme.muted }}>
            Check your project in AI Studio and disconnect this key before enabling billing. Kilo is available without a key.
          </Text>
          <Pressable
            onPress={() => void handleSave()}
            style={{ minHeight: 46, justifyContent: 'center', backgroundColor: workspaceBlue, borderRadius: 12, alignItems: 'center' }}
          >
            <Text style={{ color: '#FFFFFF', fontWeight: '600' }}>
              {saved ? 'Saved to Keychain / Keystore' : 'Save & Verify Encrypted Keys'}
            </Text>
          </Pressable>
          <Pressable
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
            <Text style={{ fontSize: 12, color: isDark ? '#CBD5E1' : '#334155' }}>{syncNotice}</Text>
          ) : null}
        </WorkspaceCard>
      </ScrollView>
    </SafeAreaView>
  );
}

