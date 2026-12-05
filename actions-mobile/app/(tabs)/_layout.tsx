import { Tabs } from 'expo-router';
import { CheckCircle, ChartLine, Books, Target } from 'phosphor-react-native';
import { COLORS } from '../../src/theme/colors';

const tabConfig = [
  { name: 'today', title: 'Today', Icon: CheckCircle },
  { name: 'stats', title: 'Stats', Icon: ChartLine },
  { name: 'learn', title: 'Learn', Icon: Books },
  { name: 'goals', title: 'Goals', Icon: Target },
] as const;

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          height: 72,
          paddingTop: 8,
          backgroundColor: COLORS.surface,
          borderTopColor: COLORS.surface2,
        },
        tabBarActiveTintColor: COLORS.accent,
        tabBarInactiveTintColor: COLORS.muted,
      }}
    >
      {tabConfig.map(({ name, title, Icon }) => (
        <Tabs.Screen
          key={name}
          name={name}
          options={{
            title,
            tabBarAccessibilityLabel: title,
            tabBarIcon: ({ color, size }) => (
              <Icon size={size} color={String(color ?? COLORS.muted)} weight="regular" />
            ),
          }}
        />
      ))}
    </Tabs>
  );
}
