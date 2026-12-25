import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import { appMetaRepository } from '../src/db/launchRepositories';
import { Button } from '../src/ui/Button';
import { AppText as Text } from '../src/ui/AppText';
import { planningStyles } from '../src/ui/PlanningForm';
import { Screen } from '../src/ui/Screen';
import { Skeleton } from '../src/ui/Skeleton';

export default function Index() {
  const [state, setState] = useState<'loading' | 'ready' | 'new' | 'error'>('loading');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    void appMetaRepository.getById('onboarded').then(record => {
      if (active) setState(record?.value === true ? 'ready' : 'new');
    }).catch(() => {
      if (active) setState('error');
    });
    return () => { active = false; };
  }, [attempt]);

  if (state === 'ready' || state === 'new') {
    return <Redirect href={state === 'ready' ? '/(tabs)/today' : '/onboarding'} />;
  }
  return <Screen>
    {state === 'error' ? <>
      <Text accessibilityRole="alert" style={planningStyles.text}>Could not open your local data.</Text>
      <Button label="Retry" onPress={() => { setState('loading'); setAttempt(current => current + 1); }} />
    </> : <Skeleton height={160} />}
  </Screen>;
}
