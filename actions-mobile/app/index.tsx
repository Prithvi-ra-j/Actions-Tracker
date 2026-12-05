import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import { appMetaRepository } from '../src/db/launchRepositories';

export default function Index() {
  const [ready, setReady] = useState(false);
  const [onboarded, setOnboarded] = useState(false);

  useEffect(() => {
    appMetaRepository.getById('onboarded').then(record => {
      setOnboarded(record?.value === true);
      setReady(true);
    }).catch(() => setReady(true));
  }, []);

  if (!ready) return null;
  return <Redirect href={onboarded ? '/(tabs)/today' : '/onboarding'} />;
}
