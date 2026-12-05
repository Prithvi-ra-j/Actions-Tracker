import { StatusBar } from 'expo-status-bar';
import { StyleSheet, Text, View } from 'react-native';

export default function App() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Actions Tracker</Text>
      <Text style={styles.subtitle}>Native foundation ready</Text>
      <StatusBar style="light" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0c0d0f',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    color: '#e9e9e4',
    fontSize: 28,
    fontWeight: '700',
  },
  subtitle: {
    color: '#8a8d93',
    marginTop: 8,
  },
});
