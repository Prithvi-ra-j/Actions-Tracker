import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import { appMetaRepository } from '../src/db/launchRepositories';
import { resetDemoToOnboarding } from '../src/db/qaPersonas';
import { Button } from '../src/ui/Button';
import { AppText as Text } from '../src/ui/AppText';
import { planningStyles } from '../src/ui/PlanningForm';
import { Screen } from '../src/ui/Screen';
import { Skeleton } from '../src/ui/Skeleton';

// In dev / Expo Go QA, always start on onboarding inside the isolated demo DB (once per JS boot).
// Set to false when you want cold launches to open your real database directly.
const DEV_SHOW_ONBOARDING_ON_BOOT = true;
let didBootDemoOnboarding = false;

export default function Index() {
  const [state, setState] = useState<'loading' | 'ready' | 'new' | 'error'>('loading');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    const boot = async () => {
      if (__DEV__ && DEV_SHOW_ONBOARDING_ON_BOOT && !didBootDemoOnboarding) {
        didBootDemoOnboarding = true;
        await resetDemoToOnboarding();
        return 'new' as const;
      }
      const record = await appMetaRepository.getById('onboarded');
      return record?.value === true ? 'ready' as const : 'new' as const;
    };
    void boot().then(next => {
      if (active) setState(next);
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
