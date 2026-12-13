import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { ChatMessage } from '@core/types';
import { useWorkspaceTheme } from './workspace';

export function RunDetails({ message }: { message: ChatMessage }) {
  const [open, setOpen] = useState(false);
  const theme = useWorkspaceTheme();
  const trace = message.runTrace;
  const tools = message.toolCalls ?? [];
  if (!trace && !tools.length) return null;
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
      >
        <Text style={{ paddingVertical: 10, color: theme.muted }}>Run details {open ? '▴' : '▾'}</Text>
      </Pressable>
      {open && (
        <Text style={{ fontSize: 12, lineHeight: 18, color: theme.muted }}>
          {[
            trace?.usedModelId,
            ...(trace?.fallbacks ?? []).map((f) => f.from + ' → ' + f.to),
            ...tools.map((t) => t.toolName + ' · ' + t.status),
          ]
            .filter(Boolean)
            .join('\n')}
        </Text>
      )}
    </View>
  );
}
