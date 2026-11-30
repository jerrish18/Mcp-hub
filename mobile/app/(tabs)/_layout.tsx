import { Text, useWindowDimensions } from 'react-native';
import { Tabs } from 'expo-router';
import { useWorkspaceTheme } from '../../ui/workspace';
import { Bot, MessageSquare, Server, Settings } from 'lucide-react-native';

export default function TabLayout() {
  const theme = useWorkspaceTheme();
  const { width, fontScale } = useWindowDimensions();
  const rail = width >= 768;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarHideOnKeyboard: !rail,
        tabBarPosition: rail ? 'left' : 'bottom',
        tabBarVariant: rail ? 'material' : 'uikit',
        tabBarLabelPosition: 'below-icon',
        tabBarAllowFontScaling: true,
        tabBarActiveTintColor: theme.onAccentSurface,
        tabBarActiveBackgroundColor: theme.accentSurface,
        tabBarInactiveTintColor: theme.muted,
        tabBarLabel: ({ color, children }) => (
          <Text style={{ color, fontWeight: '600', fontSize: 11, textAlign: 'center' }}
            numberOfLines={2}>{children}</Text>
        ),
        tabBarItemStyle: { borderRadius: 12, marginHorizontal: 4, marginVertical: 4, minHeight: 48 + 12 * Math.max(0, fontScale - 1) },
        tabBarStyle: { backgroundColor: theme.chrome, borderColor: theme.border, ...(rail ? { width: Math.min(142, 94 * fontScale) } : {}) },

      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Workspace',
          tabBarIcon: ({ color, size }) => <MessageSquare color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="servers"
        options={{
          title: 'Servers',
          tabBarIcon: ({ color, size }) => <Server color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="agents"
        options={{
          title: 'Agents',
          tabBarIcon: ({ color, size }) => <Bot color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Settings',
          tabBarIcon: ({ color, size }) => <Settings color={color} size={size} />,
        }}
      />
    </Tabs>
  );
}
