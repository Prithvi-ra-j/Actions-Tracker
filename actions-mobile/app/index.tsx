import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import { appMetaRepository } from '../src/db/launchRepositories';
import { getDatabase } from '../src/db/sqlite';
import { restoreSnapshotIfEmpty } from '../src/db/snapshots';

export default function Index() {
  const [ready, setReady] = useState(false);
  const [onboarded, setOnboarded] = useState(false);

  useEffect(() => {
    void (async () => {
      try {
        await restoreSnapshotIfEmpty(await getDatabase());
        const record = await appMetaRepository.getById('onboarded');
        setOnboarded(record?.value === true);
      } catch {
        setOnboarded(false);
      } finally {
        setReady(true);
      }
    })();
  }, []);

  if (!ready) return null;
  return <Redirect href={onboarded ? '/(tabs)/today' : '/onboarding'} />;
}
