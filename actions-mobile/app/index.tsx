import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { appMetaRepository } from '../src/db/launchRepositories';
import { getDatabase } from '../src/db/sqlite';
import { COLORS } from '../src/theme/colors';

export default function Index() {
  const [ready, setReady] = useState(false);
  const [onboarded, setOnboarded] = useState(false);

  useEffect(() => {
    void (async () => {
      try {
        await getDatabase();
        const record = await appMetaRepository.getById('onboarded');
        setOnboarded(record?.value === true);
      } catch {
        setOnboarded(false);
      } finally {
        setReady(true);
      }
    })();
  }, []);

  if (!ready) return <View style={{ flex: 1, backgroundColor: COLORS.bg }} />;
  return <Redirect href={onboarded ? '/(tabs)/today' : '/onboarding'} />;
}
