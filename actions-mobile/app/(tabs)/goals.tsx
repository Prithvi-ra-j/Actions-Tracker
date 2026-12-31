import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { router, useFocusEffect } from 'expo-router';
import { GoalRecord, goalsRepository } from '../../src/db/launchRepositories';
import { Button } from '../../src/ui/Button';
import { AppText as Text } from '../../src/ui/AppText';
import { Pressable } from '../../src/ui/Pressable';
import { PrototypeIcon } from '../../src/ui/PrototypeIcon';
import { Screen } from '../../src/ui/Screen';
import { Skeleton } from '../../src/ui/Skeleton';
import { COLORS } from '../../src/theme/colors';
import { RADII } from '../../src/theme/radii';
import { SPACE } from '../../src/theme/spacing';
import { TYPOGRAPHY } from '../../src/theme/typography';

function GoalRow({ item }: { item: GoalRecord }) {
  const milestones = item.targets ?? [];
  const completed = milestones.filter(target => target.completed).length;
  const milestoneText = milestones.length ? `${completed} of ${milestones.length} milestones` : undefined;
  const statusLabel = item.status === 'paused' ? 'Paused' : item.status === 'archived' ? 'Archived' : undefined;
  const meta = [statusLabel, milestoneText].filter(Boolean).join(' · ');
  return (
    <Pressable
      accessibilityLabel={[item.title, meta].filter(Boolean).join(', ')}
      haptic="selection"
      pressSize="control"
      onPress={() => router.push({ pathname: '/goal/[id]', params: { id: item.id } })}
      style={{
        minHeight: 64,
        paddingHorizontal: SPACE.md,
        paddingVertical: SPACE.sm + 2,
        marginBottom: SPACE.xs,
        backgroundColor: COLORS.surface,
        borderColor: COLORS.border,
        borderWidth: 1,
        borderRadius: RADII.row,
        flexDirection: 'row',
        alignItems: 'center',
        gap: SPACE.sm,
      }}
    >
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <Text
          numberOfLines={2}
          style={{
            fontFamily: 'Geist_600SemiBold',
            fontSize: 16,
            lineHeight: 22,
            letterSpacing: -0.1,
            color: COLORS.text,
          }}
        >
          {item.title}
        </Text>
        {meta ? (
          <Text
            numberOfLines={1}
            style={{
              fontFamily: 'Geist_400Regular',
              fontSize: 13,
              lineHeight: 18,
              color: COLORS.muted,
            }}
          >
            {meta}
          </Text>
        ) : null}
      </View>
      <View style={{ opacity: 0.5 }}>
        <PrototypeIcon name="forward" size={16} color={COLORS.muted} />
      </View>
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
          <Button label={showArchived ? 'Show active goals' : 'Show archived goals'} secondary onPress={() => setShowArchived(current => !current)} />
        ) : null}
        {error ? <Button label="Couldn't load goals. Retry" secondary onPress={() => void load()} /> :
          !visibleGoals ? <Skeleton height={80} /> : (
            <FlashList
              data={visibleGoals}
              renderItem={renderGoal}
              keyExtractor={goal => goal.id}
              showsVerticalScrollIndicator={false}
              ListEmptyComponent={
                <Text style={{ fontFamily: 'Geist_400Regular', fontSize: 14, lineHeight: 20, color: COLORS.muted }}>
                  {showArchived ? 'No archived goals yet.' : 'Start with one goal you want to build toward.'}
                </Text>
              }
            />
          )}
        <Button label="New goal" onPress={() => router.push({ pathname: '/goal/[id]', params: { id: 'new' } })} />
      </View>
    </Screen>
  );
}
