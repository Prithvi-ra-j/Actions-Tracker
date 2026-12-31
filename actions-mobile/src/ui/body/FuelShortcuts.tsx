import { useRef, useState } from 'react';
import { View } from 'react-native';
import { subtractDays } from '../../core/dateHelpers';
import {
  changeMealBundle, formatBodyDate, mealItems, repeatMealItems,
  type MealBundle, type MealCopyItem, type MealName,
} from '../../db/bodyTracking';
import type { DocumentRecord } from '../../db/repositories';
import { COLORS } from '../../theme/colors';
import { SPACE } from '../../theme/spacing';
import { AppText } from '../AppText';
import { Button } from '../Button';
import { PlanningField } from '../PlanningForm';

const MEALS: readonly MealName[] = ['Breakfast', 'Lunch', 'Dinner', 'Snack'];
const actions = { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: SPACE.xs } as const;

export function FuelShortcuts({ date, logs, bundles, onBundlesChange, onNotice }: {
  date: string;
  logs: readonly DocumentRecord[];
  bundles: readonly MealBundle[];
  onBundlesChange: (bundles: MealBundle[]) => void;
  onNotice: (message: string) => void;
}) {
  const [portion, setPortion] = useState(1);
  const [editing, setEditing] = useState<MealName | null>(null);
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const writing = useRef(false);
  const yesterday = subtractDays(date, 1);
  const previous = MEALS.map(meal => ({ meal, items: mealItems(logs, yesterday, meal) })).filter(group => group.items.length);
  const current = MEALS.map(meal => ({ meal, items: mealItems(logs, date, meal) })).filter(group => group.items.length);

  async function perform(work: () => Promise<void>) {
    if (writing.current) return;
    writing.current = true;
    setBusy(true);
    setError('');
    try {
      await work();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not save your change. Try again.');
    } finally {
      writing.current = false;
      setBusy(false);
    }
  }

  function copy(items: readonly MealCopyItem[], name: string) {
    return perform(async () => {
      await repeatMealItems(date, items, portion);
      onNotice(`${name} added to ${formatBodyDate(date)}.`);
    });
  }

  if (!previous.length && !current.length && !bundles.length) return null;
  return (
    <View style={{ gap: SPACE.sm, marginBottom: SPACE.md }}>
      <AppText variant="sectionTitle">Meal shortcuts</AppText>
      {previous.length || bundles.length ? (
        <View style={actions}>
          <AppText variant="fieldLabel">Portion</AppText>
          <Button label="−" accessibilityLabel="Decrease portion" secondary disabled={busy || portion <= 0.5}
            onPress={() => setPortion(value => Math.max(0.5, value - 0.25))} />
          <AppText accessibilityLiveRegion="polite" variant="dataLabel">{portion === 0.5 ? '½' : portion}×</AppText>
          <Button label="+" accessibilityLabel="Increase portion" secondary disabled={busy || portion >= 2}
            onPress={() => setPortion(value => Math.min(2, value + 0.25))} />
        </View>
      ) : null}
      {error ? <AppText accessibilityRole="alert" style={{ color: COLORS.muted }}>{error}</AppText> : null}
      {previous.length ? (
        <View style={{ gap: SPACE.xs }}>
          <AppText variant="fieldLabel">Copy from {formatBodyDate(yesterday)}</AppText>
          <View style={actions}>
            {previous.map(({ meal, items }) => <Button key={meal} label={`Copy ${meal.toLowerCase()}`} secondary disabled={busy}
              accessibilityLabel={`Copy ${meal.toLowerCase()} from ${formatBodyDate(yesterday)}`}
              onPress={() => void copy(items, meal)} />)}
          </View>
        </View>
      ) : null}
      {current.length ? (
        <View style={{ gap: SPACE.xs }}>
          <AppText variant="fieldLabel">Save a bundle from this day</AppText>
          <View style={actions}>
            {current.map(({ meal }) => <Button key={meal} label={meal} secondary disabled={busy}
              accessibilityLabel={`Name a bundle for ${meal.toLowerCase()}`}
              onPress={() => { setTitle(meal); setEditing(meal); }} />)}
          </View>
          {editing ? (
            <View style={{ gap: SPACE.xs }}>
              <PlanningField label="Bundle name" value={title} maxLength={60} onChangeText={setTitle} />
              <View style={actions}>
                <Button label="Save bundle" busy={busy} disabled={!title.trim() || !current.some(group => group.meal === editing)}
                  onPress={() => void perform(async () => {
                    const group = current.find(item => item.meal === editing);
                    if (!group) return;
                    onBundlesChange(await changeMealBundle({ title: title.trim(), items: group.items }));
                    setEditing(null);
                    onNotice('Meal bundle saved.');
                  })} />
                <Button label="Cancel" secondary disabled={busy} onPress={() => setEditing(null)} />
              </View>
            </View>
          ) : null}
        </View>
      ) : null}
      {bundles.length ? (
        <View>
          <AppText variant="fieldLabel">Saved bundles</AppText>
          {bundles.map(bundle => (
            <View key={bundle.id} style={{ ...actions, paddingVertical: SPACE.xs, borderBottomWidth: 1, borderBottomColor: COLORS.border }}>
              <View style={{ flex: 1, minWidth: 100 }}>
                <AppText variant="itemTitle">{bundle.title}</AppText>
                <AppText variant="caption" style={{ color: COLORS.muted }}>{bundle.items.map(item => item.title).join(' · ')}</AppText>
              </View>
              <Button label="Add" accessibilityLabel={`Add ${bundle.title}`} secondary disabled={busy} onPress={() => void copy(bundle.items, bundle.title)} />
              <Button label="Remove" accessibilityLabel={`Remove saved bundle ${bundle.title}`} secondary disabled={busy}
                onPress={() => void perform(async () => {
                  onBundlesChange(await changeMealBundle({ removeId: bundle.id }));
                  onNotice('Meal bundle removed.');
                })} />
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}
