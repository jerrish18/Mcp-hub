import { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, Text, View } from 'react-native';
import Svg, { Defs, Line, LinearGradient, Path, Stop } from 'react-native-svg';
import { Briefcase, Cpu, MessageCircle, SlidersHorizontal, Sparkles, Terminal } from 'lucide-react-native';
import type { ChatMode } from '@core/types';
import {
  getSelectedNewChatShortcut,
  NEW_CHAT_SHORTCUTS,
  type NewChatShortcutId,
} from '@core/utils/chatUiHelpers';
import { useWorkspaceTheme } from './workspace';

const AnimatedPath = Animated.createAnimatedComponent(Path);

interface NewChatHeroMobileProps {
  arcKey: string;
  chatMode: ChatMode;
  modelLabel: string;
  modelProvider: string;
  activeToolsCount: number;
  connectedServerCount: number;
  onSelectShortcut: (id: NewChatShortcutId) => void;
  onOpenModelPicker: () => void;
  onOpenToolsSheet: () => void;
}

const ICONS: Record<NewChatShortcutId, typeof MessageCircle> = {
  chat: MessageCircle,
  code: Terminal,
  tools: Briefcase,
};

const ARC_LEN = 420;

export function NewChatHeroMobile({
  arcKey,
  chatMode,
  modelLabel,
  modelProvider,
  activeToolsCount,
  connectedServerCount,
  onSelectShortcut,
  onOpenModelPicker,
  onOpenToolsSheet,
}: NewChatHeroMobileProps) {
  const theme = useWorkspaceTheme();
  const selectedShortcut = getSelectedNewChatShortcut(chatMode);
  const dashOffset = useRef(new Animated.Value(theme.reduceMotion ? 0 : ARC_LEN)).current;
  const lastPlayedKey = useRef<string>('');

  useEffect(() => {
    if (theme.reduceMotion) {
      dashOffset.setValue(0);
      lastPlayedKey.current = arcKey;
      return;
    }
    if (lastPlayedKey.current === arcKey) return;
    lastPlayedKey.current = arcKey;
    dashOffset.setValue(ARC_LEN);
    Animated.timing(dashOffset, {
      toValue: 0,
      duration: 800,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [arcKey, dashOffset, theme.reduceMotion]);

  return (
    <View
      style={{
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 20,
        paddingHorizontal: 12,
        position: 'relative',
        overflow: 'hidden',
        gap: 14,
      }}
    >
      {/* Faint Architectural Grid */}
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: 0,
          right: 0,
          bottom: 0,
          left: 0,
          opacity: theme.dark ? 0.32 : 0.45,
        }}
      >
        <Svg width="100%" height="100%" viewBox="0 0 360 360" preserveAspectRatio="xMidYMid slice">
          {[36, 72, 108, 144, 180, 216, 252, 288, 324].map((pos) => (
            <Line
              key={`v-${pos}`}
              x1={pos}
              y1={0}
              x2={pos}
              y2={360}
              stroke={theme.border}
              strokeWidth={1}
            />
          ))}
          {[36, 72, 108, 144, 180, 216, 252, 288, 324].map((pos) => (
            <Line
              key={`h-${pos}`}
              x1={0}
              y1={pos}
              x2={360}
              y2={pos}
              stroke={theme.border}
              strokeWidth={1}
            />
          ))}
        </Svg>
      </View>

      {/* Single Indigo-to-Cyan Framing Arc + Focal Headline */}
      <View style={{ width: '100%', alignItems: 'center' }}>
        <Svg width={320} height={64} viewBox="0 0 360 72" style={{ marginBottom: -14 }}>
          <Defs>
            <LinearGradient id="mobileHeroArcGrad" x1="0%" y1="100%" x2="100%" y2="0%">
              <Stop offset="0%" stopColor="#6366F1" stopOpacity="0.95" />
              <Stop offset="55%" stopColor="#3B82F6" stopOpacity="0.95" />
              <Stop offset="100%" stopColor="#22D3EE" stopOpacity="0.95" />
            </LinearGradient>
          </Defs>
          <AnimatedPath
            d="M 18 62 Q 180 -14 342 62"
            stroke="url(#mobileHeroArcGrad)"
            strokeWidth={3.25}
            strokeLinecap="round"
            fill="none"
            strokeDasharray={`${ARC_LEN}`}
            strokeDashoffset={dashOffset}
          />
        </Svg>
        <Text
          accessibilityRole="header"
          style={{
            color: theme.text,
            fontSize: 24,
            fontWeight: '700',
            textAlign: 'center',
            letterSpacing: -0.6,
          }}
        >
          What are we building today?
        </Text>
      </View>

      {/* Compact Thumb-Friendly Mode Shortcuts + Tools Sheet Trigger */}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 }}>
        {NEW_CHAT_SHORTCUTS.map((shortcut) => {
          const Icon = ICONS[shortcut.id];
          const selected = selectedShortcut === shortcut.id;
          return (
            <Pressable
              key={shortcut.id}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => onSelectShortcut(shortcut.id)}
              style={{
                minHeight: 44,
                paddingHorizontal: 14,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: selected ? theme.accent : theme.border,
                backgroundColor: selected ? theme.accentSurface : theme.panel,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 7,
              }}
            >
              <Icon size={16} color={selected ? theme.accent : theme.text} />
              <Text
                style={{
                  color: selected ? theme.onAccentSurface : theme.text,
                  fontSize: 13,
                  fontWeight: '700',
                }}
              >
                {shortcut.label}
              </Text>
              {shortcut.id === 'tools' && activeToolsCount > 0 && (
                <Text style={{ color: theme.muted, fontSize: 11, fontWeight: '600' }}>
                  ({activeToolsCount})
                </Text>
              )}
            </Pressable>
          );
        })}

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open MCP tools sheet"
          onPress={onOpenToolsSheet}
          style={{
            minHeight: 44,
            paddingHorizontal: 13,
            borderRadius: 12,
            borderWidth: 1,
            borderColor: theme.border,
            backgroundColor: theme.panel,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
          }}
        >
          <SlidersHorizontal size={15} color={theme.muted} />
          <Text style={{ color: theme.muted, fontSize: 12, fontWeight: '700' }}>
            MCP ({connectedServerCount})
          </Text>
        </Pressable>
      </View>

      {/* Active Route & Mode Summary */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Switch active model (${modelLabel})`}
        onPress={onOpenModelPicker}
        style={{
          minHeight: 44,
          paddingHorizontal: 14,
          borderRadius: 12,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
        }}
      >
        {modelProvider === 'gemini' ? (
          <Sparkles size={14} color={theme.accent} />
        ) : (
          <Cpu size={14} color={theme.accent} />
        )}
        <Text style={{ color: theme.text, fontSize: 12, fontWeight: '600' }}>{modelLabel}</Text>
        <Text style={{ color: theme.muted, fontSize: 12 }}>
          ·{' '}
          {chatMode === 'coding'
            ? 'Spec → Build → Verify'
            : chatMode === 'professional'
              ? `${activeToolsCount} active MCP tools`
              : chatMode === 'study'
                ? 'Study mode'
                : 'Direct chat'}
        </Text>
      </Pressable>
    </View>
  );
}
