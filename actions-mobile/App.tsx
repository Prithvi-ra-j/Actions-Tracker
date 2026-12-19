import { StatusBar } from 'expo-status-bar';
import { StyleSheet, View } from 'react-native';
import { COLORS } from './src/theme/colors';
import { TYPOGRAPHY } from './src/theme/typography';
import { AppText as Text } from './src/ui/AppText';

export default function App() {
  return (
    <View style={styles.container}>
      <Text style={[TYPOGRAPHY.title, styles.title]}>Actions Tracker</Text>
      <Text style={[TYPOGRAPHY.body, styles.subtitle]}>Native foundation ready</Text>
      <StatusBar style="light" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    color: COLORS.text,
  },
  subtitle: {
    color: COLORS.muted,
    marginTop: 8,
  },
});
