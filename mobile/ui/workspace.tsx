import { createContext, type ReactNode, useContext, useEffect, useState } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, Text, View, useColorScheme } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { PIXEL_PALETTES } from '@core/utils/theme';
import type { AppSettings } from '@core/types';
import { loadMobilePrefs, saveMobilePrefs, subscribeMobilePrefs } from '../services/storage/mobilePrefs';
import { sqliteHistoryDb } from '../services/storage/sqliteHistory';

type ThemeMode = AppSettings['theme'];

const transparencyKey = 'reduce_transparency';
const AppearanceContext = createContext<{
  mode: ThemeMode;
  oled: boolean;
  reduceMotion: boolean;
  reduceTransparency: boolean;
  systemReduceTransparency: boolean;
  setMode: (mode: ThemeMode) => Promise<void>;
  setReduceTransparency: (value: boolean) => Promise<void>;
} | null>(null);

export function WorkspaceAppearance({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<ThemeMode>('dark');
  const [oled, setOled] = useState(false);
  const [reduceTransparency, setReduced] = useState(false);
  const [systemReduceTransparency, setSystemReduced] = useState(false);
  const [reduceMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    let mounted = true;
    const unsubscribe = subscribeMobilePrefs(({ settings }) => {
      setMode(settings.theme);
      setOled(Boolean(settings.oledDark));
    });
    void loadMobilePrefs().then(({ settings }) => {
      if (mounted) {
        setMode(settings.theme);
        setOled(Boolean(settings.oledDark));
      }
    }).catch(() => {});
    void sqliteHistoryDb.getKv<boolean>(transparencyKey).then(value => {
      if (mounted) setReduced(value === true);
    }).catch(() => {});
    void AccessibilityInfo.isReduceMotionEnabled().then(value => {
      if (mounted) setReducedMotion(value);
    }).catch(() => {});
    const motionListener = AccessibilityInfo.addEventListener('reduceMotionChanged', setReducedMotion);
    const transparencyListener = Platform.OS === 'ios'
      ? AccessibilityInfo.addEventListener('reduceTransparencyChanged', setSystemReduced)
      : undefined;
    if (Platform.OS === 'ios') {
      void AccessibilityInfo.isReduceTransparencyEnabled().then(value => {
        if (mounted) setSystemReduced(value);
      }).catch(() => {});
    }
    return () => {
      mounted = false;
      unsubscribe();
      motionListener.remove();
      transparencyListener?.remove();
    };
  }, []);

  return (
    <AppearanceContext.Provider value={{
      mode, oled, reduceMotion, reduceTransparency, systemReduceTransparency,
      setMode: async value => {
        const { settings } = await loadMobilePrefs();
        await saveMobilePrefs({ settings: { ...settings, theme: value } });
      },
      setReduceTransparency: async value => {
        await sqliteHistoryDb.setKv(transparencyKey, value);
        setReduced(value);
      },
    }}>
      {children}
    </AppearanceContext.Provider>
  );
}

export function useWorkspaceAppearance() {
  const settings = useContext(AppearanceContext);
  if (!settings) throw new Error('WorkspaceAppearance is required');
  return settings;
}

export function useWorkspaceTheme(oledDark?: boolean) {
  const systemDark = useColorScheme() === 'dark';
  const appearance = useWorkspaceAppearance();
  const dark = appearance.mode === 'system' ? systemDark : appearance.mode === 'dark';
  const tokens = dark ? PIXEL_PALETTES.pixel_blue.dark : PIXEL_PALETTES.pixel_blue.light;
  const oled = dark && (oledDark ?? appearance.oled);
  const panel = oled ? '#0E1117' : tokens.surfaceContainer;
  return {
    dark,
    background: oled ? '#000000' : tokens.surface,
    panel,
    chrome: panel,
    mutedPanel: oled ? '#181C24' : tokens.surfaceContainerHigh,
    codeBg: oled ? '#05070B' : dark ? '#0B0E14' : '#F8FAFC',
    border: tokens.outline,
    controlBorder: dark ? '#3B475C' : '#94A3B8',
    text: dark ? '#F1F5F9' : '#0F172A',
    muted: dark ? '#94A3B8' : '#475569',
    accent: tokens.primary,
    secondaryAccent: tokens.secondary,
    onAccent: tokens.onPrimary,
    accentSurface: tokens.primaryContainer,
    onAccentSurface: tokens.onPrimaryContainer,
    success: dark ? '#34D399' : '#047857',
    warning: dark ? '#FBBF24' : '#B45309',
    danger: dark ? '#FB7185' : '#BE123C',
    reduceMotion: appearance.reduceMotion,
  };
}

export const workspaceLayout = StyleSheet.create({
  page: { width: '100%', maxWidth: 760, alignSelf: 'center', paddingHorizontal: 20, paddingVertical: 24, gap: 14 },
  thread: { width: '100%', maxWidth: 760, alignSelf: 'center', padding: 16, gap: 12, flexGrow: 1 },
  composer: { width: '100%', maxWidth: 760, alignSelf: 'center', flexDirection: 'row', padding: 12, gap: 8 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  target: { minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'center', borderRadius: 12 },
});

export function WorkspaceMark({ size = 36 }: { size?: number }) {
  return (
    <View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      style={{ width: size, height: size, borderRadius: size / 3, backgroundColor: '#514ac3', alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size * .68} height={size * .68} viewBox="0 0 24 24">
        <Path d="M6 17V7l6 5 6-5v10M6 17l6-5 6 5" stroke="white" strokeWidth="1.4" strokeLinejoin="round" fill="none" />
        {[[6, 7], [18, 7], [12, 12], [6, 17], [18, 17]].map(([x, y]) => (
          <Circle key={`${x}-${y}`} cx={x} cy={y} r={1.8} fill="white" />
        ))}
      </Svg>
    </View>
  );
}

export function WorkspaceHeading({ title, subtitle }: { title: string; subtitle?: string }) {
  const theme = useWorkspaceTheme();
  return (
    <View style={styles.heading}>
      <Text accessibilityRole="header" style={[styles.title, { color: theme.text }]}>{title}</Text>
      {subtitle ? <Text style={[styles.subtitle, { color: theme.muted }]}>{subtitle}</Text> : null}
    </View>
  );
}

export function WorkspaceCard({ children, oledDark }: { children: ReactNode; oledDark?: boolean }) {
  const theme = useWorkspaceTheme(oledDark);
  return (
    <View style={[styles.card, { backgroundColor: theme.panel, borderColor: theme.border }]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  heading: { gap: 5, marginBottom: 5 },
  title: { fontSize: 32, fontWeight: '700', letterSpacing: -1.2 },
  subtitle: { fontSize: 14, lineHeight: 21 },
  card: { borderWidth: 1, borderRadius: 20, padding: 16, gap: 12 },
});
