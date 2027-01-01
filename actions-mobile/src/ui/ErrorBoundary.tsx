import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Platform, Share, View } from 'react-native';
import Constants from 'expo-constants';
import { recordFlightEvent } from '../core/flightRecorder';
import { settingsRepository } from '../db/launchRepositories';
import { COLORS } from '../theme/colors';
import { RADII } from '../theme/radii';
import { AppText as Text } from './AppText';
import { Button } from './Button';

export const LAST_CRASH_KEY = 'lastCrashReport';

type Props = { children: ReactNode };
type State = { hasError: boolean; errorCode?: string };

function displayFailureCode(error: Error, componentStack: string | null | undefined) {
  const category = ['Error', 'RangeError', 'ReferenceError', 'SyntaxError', 'TypeError'].includes(error?.name)
    ? error.name : 'Error';
  let signature = 2166136261;
  for (const character of `${category}\n${componentStack ?? ''}`) {
    signature = Math.imul(signature ^ character.charCodeAt(0), 16777619);
  }
  return `UI-${(signature >>> 0).toString(16).padStart(8, '0')}`;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    const version = Constants.expoConfig?.version ?? 'unknown';
    const build = Constants.expoConfig?.android?.versionCode ?? Constants.expoConfig?.ios?.buildNumber ?? 'dev';
    const errorCode = displayFailureCode(error, info.componentStack);
    this.setState({ errorCode });
    recordFlightEvent('error', 'error_boundary', { ok: false });
    void settingsRepository.create({
      id: LAST_CRASH_KEY,
      key: LAST_CRASH_KEY,
      value: {
        at: new Date().toISOString(),
        version: `${version} (${build})`,
        platform: `${Platform.OS} ${String(Platform.Version)}`,
        errorCode,
      },
    }).catch(() => undefined);
  }

  private handleReset = () => {
    this.setState({ hasError: false, errorCode: undefined });
  };

  private handleShare = () => {
    const version = Constants.expoConfig?.version ?? 'unknown';
    const build = Constants.expoConfig?.android?.versionCode ?? Constants.expoConfig?.ios?.buildNumber ?? 'dev';
    const details = [
      `Actions crash report`,
      `Version: ${version} (${build})`,
      `Platform: ${Platform.OS} ${String(Platform.Version)}`,
      'Error: Unexpected display error',
      this.state.errorCode ? `Reference: ${this.state.errorCode}` : '',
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
          <Text variant="title" accessibilityRole="header">
            Couldn’t open this screen
          </Text>
          <Text variant="body" style={{ color: COLORS.muted }}>
            Try opening it again. If the error returns, you can share the error details.
          </Text>
          {this.state.errorCode ? (
            <Text variant="caption" style={{ color: COLORS.muted }}>
              Reference: {this.state.errorCode}
            </Text>
          ) : null}
          <View style={{ marginTop: 8, gap: 10 }}>
            <Button label="Try again" onPress={this.handleReset} />
            <Button label="Share error details" secondary onPress={this.handleShare} />
          </View>
        </View>
      </View>
    );
  }
}
