import { Linking, ScrollView, Switch, View } from 'react-native';
import { COLORS } from '../../theme/colors';
import { AppText as Text } from '../AppText';
import { NutritionKey, NUTRITION_FIELDS, formatBodyDate } from '../../db/bodyTracking';
import { Button } from '../Button';
import { Pressable } from '../Pressable';
import { PrototypeIcon } from '../PrototypeIcon';
import { MotionItem } from '../MotionItem';
import { MotionProgress } from '../MotionProgress';
import { Skeleton } from '../Skeleton';
import { FuelShortcuts } from './FuelShortcuts';
import { Field, MEALS, cardStyle, display, fieldLabelStyle, labelStyle, numeric } from './shared';
import type { VitalityModel } from './useVitality';

export function FuelView({
  addingFood, applyOnlineFood, cancelOnlineFoodLookup, date, deleteFood, editingTargets, foodDraft, foodEntries,
  hideNutritionNumbers, logs, mealBundles, onlineFoods, onlineLookupBusy, onlineLookupError,
  onFoodFormLayout, openFoodForm, recentFoods, repeatFood, repeatSavedMeal, runOnlineFoodLookup, saveAsMeal,
  savedMeals, saving, searchableFoods, selectFoodSuggestion, selectedMealId, setAddingFood,
  setEditingTargets, setError, setFoodDraft, setFoodField, setFoodSearch, setMealBundles, setNotice,
  setSelectedMealId, setSleepDraft, setTargetDraft, setWaterDraft, sleepDraft, sleepTotal, sleepValid,
  submitFood, submitTargets, submitWellness, targetDraft, targets, toggleHideNutritionNumbers, totals,
  waterDraft, waterTotal, waterValid,
}: VitalityModel['fuel']) {
  return (
    <>
      <View style={{ ...cardStyle, marginBottom: 16 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <Text style={labelStyle}>Nutrition totals</Text>
          <Pressable accessibilityLabel={editingTargets ? 'Close nutrition targets' : 'Set personal nutrition targets'} hitSlop={2} onPress={() => {
            setTargetDraft(Object.fromEntries(NUTRITION_FIELDS.map(({ key }) => [key, targets[key] === undefined ? '' : String(targets[key])])) as Partial<Record<NutritionKey, string>>);
            setEditingTargets(value => !value);
            setError(null);
          }} style={{ minHeight: 40, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 20, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface2 }}>
            <Text variant="chip" style={{ color: COLORS.text }}>{editingTargets ? 'Close targets' : 'Set targets'}</Text>
          </Pressable>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44, marginBottom: 8 }}>
          <Text variant="bodySmall" style={{ color: COLORS.text }}>Hide nutrition numbers</Text>
          <Switch
            accessibilityLabel="Hide nutrition numbers"
            value={hideNutritionNumbers}
            onValueChange={() => void toggleHideNutritionNumbers()}
            trackColor={{ false: COLORS.border, true: COLORS.accent }}
            thumbColor={hideNutritionNumbers ? COLORS.cream : COLORS.disabledText}
          />
        </View>
        {foodEntries.length ? (
          <>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {NUTRITION_FIELDS.slice(0, 4).map(({ key, label, unit }) => {
                const target = targets[key];
                const known = foodEntries.some(entry => typeof entry[key] === 'number');
                const progress = known && target && target > 0 ? Math.min(100, Math.round(totals[key] / target * 100)) : null;
                return (
                  <View key={key} style={{ width: '48%', flexGrow: 1, backgroundColor: COLORS.surface2, borderRadius: 16, padding: 12 }}>
                    <Text style={fieldLabelStyle}>{label}</Text>
                    <Text variant="mono" style={{ color: COLORS.text, marginTop: 5, fontVariant: ['tabular-nums'] }}>{hideNutritionNumbers ? 'Hidden' : !known ? '—' : <>{(Math.round(totals[key] * 10) / 10).toLocaleString('en-US')}<Text variant="caption" style={{ color: COLORS.muted }}> {unit}</Text></>}</Text>
                    {!hideNutritionNumbers && known && target !== undefined && target > 0 ? <Text variant="caption" style={{ color: COLORS.muted, marginTop: 3 }}>of {target.toLocaleString('en-US')} {unit} · {progress}%</Text> : null}
                    {!hideNutritionNumbers && progress !== null ? <View accessibilityRole="progressbar" accessibilityLabel={`${label} progress`} accessibilityValue={{ min: 0, max: target ?? 0, now: Math.min(totals[key], target ?? 0) }}><MotionProgress progress={progress / 100} style={{ marginTop: 8 }} /></View> : null}
                  </View>
                );
              })}
            </View>
            {!hideNutritionNumbers ? <Text variant="caption" style={{ color: COLORS.muted, marginTop: 10 }}>
              {NUTRITION_FIELDS.slice(4).map(({ key, label, unit }) => label + ' ' +
                (foodEntries.some(entry => typeof entry[key] === 'number') ? (Math.round(totals[key] * 10) / 10).toLocaleString('en-US') + ' ' + unit : '—')).join(' · ')}
            </Text> : null}
            {!hideNutritionNumbers && foodEntries.some(entry => NUTRITION_FIELDS.some(({ key }) => typeof entry[key] !== 'number'))
              ? <Text variant="caption" style={{ color: COLORS.muted, marginTop: 6 }}>Totals include the nutrition values recorded for each food.</Text> : null}
          </>
        ) : <Text variant="body" style={{ color: COLORS.muted }}>Your totals will take shape as you add meals.</Text>}
        {editingTargets ? (
          <View style={{ marginTop: 12 }}>
            <Text style={{ color: COLORS.muted, marginBottom: 10 }}>Leave a field blank if you do not want to track that target.</Text>
            {NUTRITION_FIELDS.map(({ key, label, unit }) => (
              <Field key={key} label={`${label} target (${unit})`} value={targetDraft[key] ?? ''} onChange={value => setTargetDraft(current => ({ ...current, [key]: value }))} keyboardType="decimal-pad" />
            ))}
            <Button label={saving ? 'Saving…' : 'Save personal targets'} disabled={saving} onPress={() => void submitTargets()} />
          </View>
        ) : null}
      </View>

      <View style={cardStyle}>
        <Text style={{ ...labelStyle, marginBottom: 10 }}>Water and sleep (optional)</Text>
        <Text style={{ color: COLORS.text, marginBottom: 10, fontVariant: ['tabular-nums'] }}>
          Water: {waterTotal === null ? 'Not logged' : `${waterTotal.toLocaleString()} ml`} · Sleep: {sleepTotal === null ? 'Not logged' : `${sleepTotal.toLocaleString()} h`}
        </Text>
        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
          {[250, 500].map(preset => (
            <Pressable
              key={preset}
              accessibilityLabel={`Quick add ${preset} ml water`}
              hitSlop={2}
              onPress={() => void submitWellness('water', preset)}
              style={{
                minHeight: 44,
                paddingHorizontal: 14,
                borderRadius: 22,
                borderWidth: 1,
                borderColor: COLORS.border,
                backgroundColor: COLORS.surface2,
                justifyContent: 'center',
              }}
            >
              <Text variant="caption" style={{ color: COLORS.text }}>+{preset} ml</Text>
            </Pressable>
          ))}
        </View>
        <Text style={{ ...fieldLabelStyle, marginBottom: 6 }}>Sleep (sets today’s total)</Text>
        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
          {[6, 7, 8].map(hours => (
            <Pressable
              key={`sleep-${hours}`}
              accessibilityLabel={`Set sleep to ${hours} hours`}
              hitSlop={2}
              onPress={() => void submitWellness('sleep', hours)}
              style={{
                minHeight: 44,
                paddingHorizontal: 14,
                borderRadius: 22,
                borderWidth: 1,
                borderColor: COLORS.border,
                backgroundColor: COLORS.surface2,
                justifyContent: 'center',
              }}
            >
              <Text variant="caption" style={{ color: COLORS.text }}>{hours} h</Text>
            </Pressable>
          ))}
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Field label="Water (ml)" value={waterDraft} onChange={setWaterDraft} keyboardType="decimal-pad" placeholder="e.g. 250" />
            <Button label="Add water" disabled={!waterValid} onPress={() => void submitWellness('water')} />
          </View>
          <View style={{ flex: 1 }}>
            <Field label="Sleep (hours)" value={sleepDraft} onChange={setSleepDraft} keyboardType="decimal-pad" placeholder="e.g. 7.5" />
            <Button label="Set sleep" disabled={!sleepValid} onPress={() => void submitWellness('sleep')} />
          </View>
        </View>
      </View>

      <Button label="Add food" onPress={openFoodForm} style={{ marginBottom: 12 }} />
      {addingFood ? (
        <View
          style={cardStyle}
          onLayout={onFoodFormLayout}
        >
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <Text style={labelStyle}>Add food</Text>
            <Pressable accessibilityLabel="Close log food form" onPress={() => setAddingFood(false)} style={{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.surface2 }}>
              <PrototypeIcon name="close" size={14} color={COLORS.muted} />
            </Pressable>
          </View>
          <Field
            label="Food name or search"
            value={foodDraft.name}
            onChange={value => {
              setFoodField('name', value);
              setFoodSearch(value);
            }}
          />
          <Text variant="caption" style={{ color: COLORS.muted, marginBottom: 8 }}>
            Online lookup sends the text above to Open Food Facts.
          </Text>
          <Button
            label={onlineLookupBusy ? 'Cancel online lookup' : 'Lookup nutrition online'}
            secondary
            disabled={!onlineLookupBusy && foodDraft.name.trim().length < 2}
            onPress={onlineLookupBusy ? cancelOnlineFoodLookup : () => void runOnlineFoodLookup()}
            style={{ marginBottom: 10, minHeight: 44 }}
          />
          {onlineLookupBusy ? (
            <View style={{ gap: 6, marginBottom: 12 }}>
              <Skeleton height={48} borderRadius={12} />
              <Skeleton height={48} borderRadius={12} />
            </View>
          ) : null}
          {onlineLookupError ? (
            <Text variant="caption" style={{ color: COLORS.muted, marginBottom: 10 }}>
              {onlineLookupError}
            </Text>
          ) : null}
          {onlineFoods.length > 0 ? (
            <View style={{ backgroundColor: COLORS.surface2, borderRadius: 14, borderWidth: 1, borderColor: COLORS.border, padding: 8, marginBottom: 12 }}>
              <Text variant="caption" accessibilityRole="link" onPress={() => {
                void Linking.openURL('https://world.openfoodfacts.org/terms-of-use').catch(() => undefined);
              }} style={{ color: COLORS.accent, marginBottom: 6, paddingHorizontal: 4, textDecorationLine: 'underline' }}>
                Per 100 g · Open Food Facts (ODbL)
              </Text>
              {onlineFoods.map(match => (
                <Pressable
                  key={match.id}
                  accessibilityLabel={`Use ${match.title}, ${match.calories} kcal per 100 grams`}
                  onPress={() => applyOnlineFood(match)}
                  style={{ minHeight: 48, borderTopWidth: 1, borderTopColor: COLORS.border, paddingHorizontal: 6, paddingVertical: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}
                >
                  <View style={{ flex: 1 }}>
                    <Text variant="itemTitle" numberOfLines={1} style={{ color: COLORS.text }}>
                      {match.title}{match.brand ? ` · ${match.brand}` : ''}
                    </Text>
                    <Text variant="caption" style={{ color: COLORS.muted, marginTop: 2 }}>
                      {match.calories} kcal{match.protein === undefined ? '' : ' · P ' + match.protein + ' g'}{match.carbs === undefined ? '' : ' · C ' + match.carbs + ' g'}{match.fat === undefined ? '' : ' · F ' + match.fat + ' g'}
                    </Text>
                  </View>
                  <Text variant="caption" style={{ color: COLORS.accent }}>Use</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
          {searchableFoods.length > 0 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }} contentContainerStyle={{ gap: 6 }}>
              {searchableFoods.map((suggestion, index) => (
                <Pressable
                  key={`${suggestion.title}-${suggestion.serving}-${suggestion.source}-${index}`}
                  accessibilityRole="button"
                  accessibilityLabel={`${suggestion.title}${suggestion.source === 'recent' ? ', recent' : suggestion.source === 'saved' ? ', saved meal' : ''}`}
                  onPress={() => selectFoodSuggestion(suggestion)}
                  style={{
                    minHeight: 44,
                    paddingHorizontal: 14,
                    borderRadius: 22,
                    borderWidth: 1,
                    borderColor: suggestion.source === 'curated' ? COLORS.border : COLORS.creamMuted,
                    backgroundColor: COLORS.surface2,
                    justifyContent: 'center',
                  }}
                >
                  <Text variant="bodySmall" style={{ color: COLORS.text }}>{suggestion.title}</Text>
                </Pressable>
              ))}
            </ScrollView>
          ) : null}
          <Text style={fieldLabelStyle}>Meal</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginVertical: 8 }}>
            {MEALS.map(meal => <Pressable key={meal} accessibilityLabel={meal} accessibilityState={{ selected: foodDraft.meal === meal }} hitSlop={2} onPress={() => setFoodField('meal', meal)} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 22, borderWidth: 1, borderColor: foodDraft.meal === meal ? COLORS.cream : COLORS.border, backgroundColor: foodDraft.meal === meal ? COLORS.cream : COLORS.surface }}><Text variant="chip" style={{ color: foodDraft.meal === meal ? COLORS.ink : COLORS.text }}>{meal}</Text></Pressable>)}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {NUTRITION_FIELDS.slice(0, 4).map(({ key, label, unit }) => (
              <View key={key} style={{ width: '48%', flexGrow: 1 }}>
                <Field label={`${label} (${unit})`} value={foodDraft[key]} onChange={value => setFoodField(key, value)} keyboardType="decimal-pad" />
              </View>
            ))}
          </View>
          <Field label="Serving size (optional)" value={foodDraft.serving} onChange={value => setFoodField('serving', value)} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {NUTRITION_FIELDS.slice(4).map(({ key, label, unit }) => (
              <View key={key} style={{ width: '48%', flexGrow: 1 }}>
                <Field label={`${label} (${unit}) · optional`} value={foodDraft[key]} onChange={value => setFoodField(key, value)} keyboardType="decimal-pad" />
              </View>
            ))}
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}><Button label="Cancel" secondary onPress={() => setAddingFood(false)} /></View>
            <View style={{ flex: 1 }}><Button label={saving ? 'Saving…' : 'Save food'} disabled={saving || !foodDraft.name.trim()} onPress={() => void submitFood()} /></View>
          </View>
        </View>
      ) : null}

      <FuelShortcuts key={date} date={date} logs={logs} bundles={mealBundles}
        onBundlesChange={setMealBundles} onNotice={setNotice} />
      <Text style={{ ...labelStyle, marginTop: 8, marginBottom: 10 }}>Meals · {formatBodyDate(date)}</Text>
      {foodEntries.length === 0 ? <View style={cardStyle}><Text style={{ color: COLORS.muted }}>No meals recorded for this date yet.</Text></View> : foodEntries.map((entry, index) => (
        <MotionItem key={entry.id} index={index} style={[cardStyle, { flexDirection: 'row', gap: 8 }]}>
          <View style={{ flex: 1 }}>
            <Pressable accessibilityRole="button" accessibilityLabel={`Meal details for ${entry.title}`} onPress={() => setSelectedMealId(selectedMealId === entry.id ? null : entry.id)}><Text variant="itemTitle" style={{ color: COLORS.text }}>{entry.title}</Text></Pressable>
            <Text style={{ color: COLORS.muted, marginTop: 4 }}>
              {entry.meal || 'Meal'}{entry.serving ? (/^\d+(\.\d+)?$/.test(entry.serving.trim()) ? ` · Serving: ${entry.serving.trim()}` : ` · ${entry.serving}`) : ''}
            </Text>
            {!hideNutritionNumbers ? <Text variant="body" style={{ color: COLORS.text, marginTop: 6 }}>{NUTRITION_FIELDS.slice(0, 4).filter(({ key }) => entry[key] != null).map(({ key, unit, label }) => key === 'calories' ? numeric(entry[key]) + ' ' + unit : label + ' ' + numeric(entry[key]) + ' ' + unit).join(' · ') || 'Nutrition details unavailable'}</Text> : null}
            {selectedMealId === entry.id && !hideNutritionNumbers ? <Text variant="caption" style={{ color: COLORS.muted }}>{entry.fiber == null ? '' : 'Fiber ' + numeric(entry.fiber) + ' g · '}{entry.sodium == null ? '' : 'Sodium ' + numeric(entry.sodium) + ' mg · '}Serving {entry.serving || 'not specified'}</Text> : null}
            {selectedMealId === entry.id ? <Button label="Save this meal" secondary onPress={() => void saveAsMeal(entry)} style={{ marginTop: 8, minHeight: 44 }} /> : null}
          </View>
          <Pressable
            accessibilityLabel={`Remove ${entry.title}`}
            hitSlop={4}
            onPress={() => void deleteFood(entry.id)}
            style={{ alignSelf: 'flex-start', minHeight: 36, paddingHorizontal: 8, justifyContent: 'center' }}
          >
            <Text variant="caption" style={{ color: COLORS.muted }}>Remove</Text>
          </Pressable>
        </MotionItem>
      ))}

      {recentFoods.length ? (
        <>
          <Text style={{ ...labelStyle, marginTop: 8, marginBottom: 10 }}>Recent foods</Text>
          {recentFoods.map((entry, index) => (
            <MotionItem key={entry.id} index={index} style={{ ...cardStyle, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text variant="itemTitle" style={{ color: COLORS.text }}>{display(entry.title)}</Text>
                <Text style={{ color: COLORS.muted, marginTop: 3 }}>{display(entry.serving) || display(entry.meal)}</Text>
              </View>
              <Button label="Add" secondary onPress={() => void repeatFood(entry)} style={{ minHeight: 44, paddingHorizontal: 16 }} />
            </MotionItem>
          ))}
        </>
      ) : null}
      {savedMeals.length ? (
        <>
          <Text style={{ ...labelStyle, marginTop: 8, marginBottom: 10 }}>Saved meals</Text>
          {savedMeals.map((meal, index) => (
            <MotionItem key={`${meal.title}-${meal.serving}`} index={index} style={{ ...cardStyle, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ flex: 1 }}><Text variant="itemTitle" style={{ color: COLORS.text }}>{meal.title}</Text><Text style={{ color: COLORS.muted, marginTop: 3 }}>{meal.serving || meal.meal}{hideNutritionNumbers || meal.calories == null ? '' : ` · ${meal.calories} kcal`}</Text></View>
              <Button label="Add" secondary onPress={() => void repeatSavedMeal(meal)} style={{ minHeight: 44, paddingHorizontal: 16 }} />
            </MotionItem>
          ))}
        </>
      ) : null}
    </>
  );
}
