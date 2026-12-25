import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { router, useFocusEffect } from 'expo-router';
import { GoalRecord, goalsRepository } from '../../src/db/launchRepositories';
import { Button } from '../../src/ui/Button';
import { AppText as Text } from '../../src/ui/AppText';
import { Pressable } from '../../src/ui/Pressable';
import { Screen } from '../../src/ui/Screen';
import { Skeleton } from '../../src/ui/Skeleton';
import { COLORS } from '../../src/theme/colors';
import { RADII } from '../../src/theme/radii';
import { SPACE } from '../../src/theme/spacing';
import { TYPOGRAPHY } from '../../src/theme/typography';

function GoalRow({ item }: { item: GoalRecord }) {
  return (
    <Pressable
      accessibilityLabel={item.title + ', ' + item.status}
      onPress={() => router.push({ pathname: '/goal/[id]', params: { id: item.id } })}
      style={{
        minHeight: 72,
        padding: SPACE.md,
        marginBottom: SPACE.xs,
        backgroundColor: COLORS.surface,
        borderColor: COLORS.border,
        borderWidth: 1,
        borderRadius: RADII.row,
        justifyContent: 'center',
      }}
    >
      <Text style={{ ...TYPOGRAPHY.title, color: COLORS.text }}>{item.title}</Text>
      <Text style={{ ...TYPOGRAPHY.label, color: COLORS.muted }}>{item.status}</Text>
    </Pressable>
  );
}

const renderGoal = ({ item }: { item: GoalRecord }) => <GoalRow item={item} />;

export default function GoalsScreen() {
  const [goals, setGoals] = useState<GoalRecord[] | null>(null);
  const [error, setError] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const load = useCallback(async () => {
    setError(false);
    try {
      setGoals(await goalsRepository.getAll());
    } catch {
      setError(true);
    }
  }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));
  const visibleGoals = goals?.filter(goal => showArchived ? goal.status === 'archived' : goal.status !== 'archived');

  return (
    <Screen scroll={false}>
      <View style={{ flex: 1, gap: SPACE.md, paddingBottom: SPACE.contentBottom }}>
        <Text accessibilityRole="header" style={{ ...TYPOGRAPHY.display, color: COLORS.text }}>Goals.</Text>
        {goals?.some(goal => goal.status === 'archived') ? (
          <Button label={showArchived ? 'Show current goals' : 'Show archived goals'} secondary onPress={() => setShowArchived(current => !current)} />
        ) : null}
        {error ? <Button label="Could not load goals. Retry" secondary onPress={() => void load()} /> :
          !visibleGoals ? <Skeleton height={80} /> : (
            <FlashList
              data={visibleGoals}
              renderItem={renderGoal}
              keyExtractor={goal => goal.id}
              showsVerticalScrollIndicator={false}
              ListEmptyComponent={<Text style={{ color: COLORS.muted }}>{showArchived ? 'No archived goals.' : 'What would you like to make progress on?'}</Text>}
            />
          )}
        <Button label="New goal" onPress={() => router.push({ pathname: '/goal/[id]', params: { id: 'new' } })} />
      </View>
    </Screen>
  );
}
