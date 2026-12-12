import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import * as Updates from 'expo-updates';
import { Toast } from './Toast';

const UPDATE_CHECK_INTERVAL_MS = 5 * 60 * 1000;

export function UpdateNotification() {
  const [updateReady, setUpdateReady] = useState(false);
  const checking = useRef(false);

  const checkForUpdate = useCallback(async () => {
    if (__DEV__ || !Updates.isEnabled || checking.current) return;
    checking.current = true;

    try {
      const update = await Updates.checkForUpdateAsync();
      if (!update.isAvailable) return;
      const fetched = await Updates.fetchUpdateAsync();
      setUpdateReady(fetched.isNew);
    } catch (error) {
      console.warn('Unable to check for an app update.', error);
    } finally {
      checking.current = false;
    }
  }, []);

  useEffect(() => {
    if (__DEV__ || !Updates.isEnabled) return;

    const initialCheck = setTimeout(() => {
      void checkForUpdate();
    }, 0);
    const interval = setInterval(() => {
      if (AppState.currentState === 'active') void checkForUpdate();
    }, UPDATE_CHECK_INTERVAL_MS);
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') void checkForUpdate();
    });

    return () => {
      clearTimeout(initialCheck);
      clearInterval(interval);
      subscription.remove();
    };
  }, [checkForUpdate]);

  if (!updateReady) return null;

  return (
    <Toast
      message="A new update is ready"
      action="Restart"
      onAction={() => {
        void Updates.reloadAsync().catch(error => {
          console.error('Unable to restart with the app update.', error);
        });
      }}
    />
  );
}
