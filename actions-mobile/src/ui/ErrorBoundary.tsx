import { Component, ErrorInfo, ReactNode } from 'react';
import { Platform, Share, View } from 'react-native';
import Constants from 'expo-constants';
import { recordFlightEvent } from '../core/flightRecorder';
import { settingsRepository } from '../db/launchRepositories';
import { COLORS } from '../theme/colors';
import { RADII } from '../theme/radii';
import { TYPOGRAPHY } from '../theme/typography';
import { AppText as Text } from './AppText';
import { Button } from './Button';

export const LAST_CRASH_KEY = 'lastCrashReport';

type Props = { children: ReactNode };
type State = { hasError: boolean; errorMessage: string; componentStack: string };

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, errorMessage: '', componentStack: '' };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unexpected error',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    const version = Constants.expoConfig?.version ?? 'unknown';
    const build = Constants.expoConfig?.android?.versionCode ?? Constants.expoConfig?.ios?.buildNumber ?? 'dev';
    const message = error?.message || 'Unexpected error';
    const stack = info?.componentStack ?? '';
    this.setState({ errorMessage: message, componentStack: stack });
    recordFlightEvent('error', 'error_boundary', { ok: false, meta: message });
    void settingsRepository.create({
      id: LAST_CRASH_KEY,
      key: LAST_CRASH_KEY,
      value: {
        at: new Date().toISOString(),
        version: `${version} (${build})`,
        platform: `${Platform.OS} ${String(Platform.Version)}`,
        message,
        stack: stack.trim().slice(0, 600),
      },
    }).catch(() => undefined);
  }

  private handleReset = () => {
    this.setState({ hasError: false, errorMessage: '', componentStack: '' });
  };

  private handleShare = () => {
    const version = Constants.expoConfig?.version ?? 'unknown';
    const build = Constants.expoConfig?.android?.versionCode ?? Constants.expoConfig?.ios?.buildNumber ?? 'dev';
    const details = [
      `Actions crash report`,
      `Version: ${version} (${build})`,
      `Platform: ${Platform.OS} ${String(Platform.Version)}`,
      `Error: ${this.state.errorMessage}`,
      this.state.componentStack.trim().slice(0, 600),
    ].filter(Boolean).join('\n');
    void Share.share({ message: details }).catch(() => undefined);
  };

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: COLORS.bg,
          justifyContent: 'center',
          paddingHorizontal: 24,
        }}
      >
        <View
          style={{
            borderRadius: RADII.hero,
            backgroundColor: COLORS.surface,
            borderWidth: 1,
            borderColor: COLORS.border,
            padding: 24,
            gap: 12,
          }}
        >
          <Text style={{ ...TYPOGRAPHY.label, color: COLORS.accent }}>Something went wrong</Text>
          <Text style={{ ...TYPOGRAPHY.title, color: COLORS.text }}>
            Your data is safe.
          </Text>
          <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', fontSize: 15, lineHeight: 22 }}>
            Actions hit an unexpected display error. Local records in SQLite were not removed.
          </Text>
          <View style={{ marginTop: 8, gap: 10 }}>
            <Button label="Try again" onPress={this.handleReset} />
            <Button label="Share error details" secondary onPress={this.handleShare} />
          </View>
        </View>
      </View>
    );
  }
}
