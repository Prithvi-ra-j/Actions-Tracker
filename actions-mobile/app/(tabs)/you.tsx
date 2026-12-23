import { useCallback, useRef, useState } from 'react';
import { Alert, Share, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { ACTIVE_GROWTH_AREAS } from '../../src/data/growthAreas';
import { parseLocalDate } from '../../src/core/dateHelpers';
import { GrowthOverview, loadGrowthOverview } from '../../src/db/growthOverview';
import { EvidenceLogRecord, deleteEvidenceLog, listEvidenceLog, updateEvidenceLog } from '../../src/db/evidenceLog';
import { occurrencesRepository, settingsRepository } from '../../src/db/launchRepositories';
import { COLORS } from '../../src/theme/colors';
import { TYPOGRAPHY } from '../../src/theme/typography';
import { AppText as Text } from '../../src/ui/AppText';
import { AppTextInput as TextInput } from '../../src/ui/AppTextInput';
import { RADII } from '../../src/theme/radii';
import { Button } from '../../src/ui/Button';
import { Pressable } from '../../src/ui/Pressable';
import { PrototypeIcon } from '../../src/ui/PrototypeIcon';
import { Screen, ScreenScrollRef } from '../../src/ui/Screen';

const label = { color: COLORS.muted, fontFamily: 'GeistMono_500Medium' as const, fontSize: 12, textTransform: 'uppercase' as const };
const inputStyle = { minHeight: 50, color: COLORS.text, fontFamily: 'Geist_400Regular' as const, borderWidth: 1, borderColor: COLORS.border, borderRadius: 14, paddingHorizontal: 13, backgroundColor: COLORS.bg as string };

function entryTitle(entry: EvidenceLogRecord) {
  if (typeof entry.title === 'string' && entry.title.trim()) return entry.title;
  if (typeof entry.value === 'string' && entry.value.trim()) return entry.value;
  return String(entry.type ?? 'Activity').replaceAll('_', ' ');
}

function entryType(type?: string) {
  const labels: Record<string, string> = {
    manual_evidence: 'Note',
    learning_practice: 'Learning practice',
    gym_session: 'Training session',
    journal_entry: 'Journal',
    master_copy: 'Finished work',
    finished_piece: 'Finished work',
    personal_record: 'Personal record',
  };
  return type ? labels[type] ?? type.replaceAll('_', ' ') : 'Activity';
}

function friendlyDate(date?: string) {
  if (!date) return 'Undated';
  const parsed = parseLocalDate(date);
  if (!parsed) return date;
  return parsed.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

export default function YouScreen() {
  const [overview, setOverview] = useState<GrowthOverview | null>(null);
  const [actions, setActions] = useState(0);
  const [entries, setEntries] = useState<EvidenceLogRecord[]>([]);
  const [identityLine, setIdentityLine] = useState('');
  const [draftIdentity, setDraftIdentity] = useState('');
  const [editingProfile, setEditingProfile] = useState(false);
  const [editingEntry, setEditingEntry] = useState<string | null>(null);
  const [entryDraft, setEntryDraft] = useState('');
  const [expandedEntry, setExpandedEntry] = useState<string | null>(null);
  const [section, setSection] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [notice, setNotice] = useState('');
  const scrollRef = useRef<ScreenScrollRef | null>(null);

  const load = useCallback(async () => {
    setError(false);
    try {
      const [nextOverview, allOccurrences, nextEntries, profile] = await Promise.all([
        loadGrowthOverview(),
        occurrencesRepository.getAll(),
        listEvidenceLog(),
        settingsRepository.getById('identityLine'),
      ]);
      setOverview(nextOverview);
      setActions(allOccurrences.filter(item => item.status === 'completed').length);
      setEntries(nextEntries);
      const value = typeof profile?.value === 'string' ? profile.value : '';
      setIdentityLine(value);
      setDraftIdentity(value);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);
  useFocusEffect(useCallback(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
    void load();
  }, [load]));

  const calibrated = overview ? ACTIVE_GROWTH_AREAS.filter(area => overview.attributes[area.key]?.status === 'Calibrated').length : 0;

  async function saveProfile() {
    const value = draftIdentity.trim().slice(0, 120);
    try {
      await settingsRepository.create({ id: 'identityLine', key: 'identityLine', value });
      setIdentityLine(value);
      setDraftIdentity(value);
      setEditingProfile(false);
      setNotice('Profile saved.');
    } catch {
      setNotice('Could not save your profile. Please try again.');
    }
  }

  async function saveEntry(entry: EvidenceLogRecord) {
    try {
      await updateEvidenceLog(entry.id, entryDraft);
      setEditingEntry(null);
      setNotice('Activity updated.');
      await load();
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : 'Could not update this entry.');
    }
  }

  function confirmDelete(entry: EvidenceLogRecord) {
    Alert.alert('Delete this activity entry?', 'This removes the entry and its directly linked details. This cannot be undone.', [
      { text: 'Keep', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          void deleteEvidenceLog(entry.id).then(async () => {
            setNotice('Activity deleted.');
            setEntries(current => current.filter(item => item.id !== entry.id));
            await load();
          }).catch(() => setNotice('Could not delete this entry. Please try again.'));
        },
      },
    ]);
  }

  async function sendFeedback() {
    try {
      await Share.share({ message: 'I have feedback about Actions:\n\n' });
    } catch {
      setNotice('Could not open the share sheet right now.');
    }
  }

  function sectionRow(title: string, detail: string, content: string) {
    const open = section === title;
    return (
      <View key={title} style={{ borderBottomWidth: 1, borderBottomColor: COLORS.border }}>
        <Pressable accessibilityLabel={`${open ? 'Hide' : 'Read'} ${title}`} accessibilityState={{ expanded: open }} onPress={() => setSection(open ? null : title)} style={{ minHeight: 58, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: COLORS.text, fontFamily: 'Geist_400Regular', fontSize: 15 }}>{title}</Text>
            <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', fontSize: 12, marginTop: 3 }}>{detail}</Text>
          </View>
          <PrototypeIcon name={open ? 'up' : 'down'} color={COLORS.muted} size={17} />
        </Pressable>
        {open ? <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', fontSize: 14, lineHeight: 21, paddingHorizontal: 12, paddingBottom: 14 }}>{content}</Text> : null}
      </View>
    );
  }

  return (
    <Screen scrollRef={scrollRef}>
      <Text style={label}>More · You</Text>
      <Text style={{ ...TYPOGRAPHY.display, color: COLORS.text, marginTop: 10 }}>A record of you.</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, marginTop: 14, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, borderRadius: RADII.card }}>
        <View style={{ width: 58, height: 58, borderRadius: 18, backgroundColor: COLORS.cream, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: COLORS.ink, fontSize: 27, fontFamily: 'InstrumentSerif_400Regular' }}>A</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: COLORS.text, fontSize: 26, lineHeight: 30, fontFamily: 'InstrumentSerif_400Regular' }}>Your profile</Text>
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', fontSize: 13, marginTop: 4 }}>{entries.length.toLocaleString('en-US')} logged · {actions.toLocaleString('en-US')} completed</Text>
        </View>
        <Pressable accessibilityLabel="Edit profile" onPress={() => setEditingProfile(value => !value)} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><PrototypeIcon name="note" color={COLORS.text} size={19} /></Pressable>
      </View>
      <Text style={{ ...label, marginTop: 18, marginBottom: 8 }}>Identity line</Text>
      <View style={{ padding: 14, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, borderRadius: 18 }}>
        {editingProfile ? (
          <>
            <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', marginBottom: 8 }}>I’m someone who…</Text>
            <TextInput value={draftIdentity} onChangeText={setDraftIdentity} maxLength={120} accessibilityLabel="Identity line" placeholder="keeps showing up for what matters" placeholderTextColor={COLORS.muted} style={inputStyle} />
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
              <Button label="Save profile" onPress={() => void saveProfile()} style={{ flex: 1 }} />
              <Button label="Cancel" secondary onPress={() => { setDraftIdentity(identityLine); setEditingProfile(false); }} style={{ flex: 1 }} />
            </View>
          </>
        ) : (
          <Pressable accessibilityLabel="Edit identity line" onPress={() => setEditingProfile(true)} style={{ minHeight: 44, justifyContent: 'center' }}>
            <Text style={{ color: identityLine ? COLORS.text : COLORS.muted, fontFamily: 'Geist_400Regular', fontSize: 15 }}>
              {identityLine ? `“I’m someone who ${identityLine}.”` : 'Add a line about the person you are becoming.'}
            </Text>
          </Pressable>
        )}
      </View>

      <Text style={{ ...label, marginTop: 24, marginBottom: 8 }}>Your activity</Text>
      <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', lineHeight: 20, marginBottom: 10 }}>Review an entry, or edit and remove it whenever you need.</Text>
      {loading ? <View style={{ height: 100, backgroundColor: COLORS.surface, borderRadius: 18 }} /> : error ? (
        <Button label="Retry" onPress={() => void load()} />
      ) : entries.length ? (
        <View style={{ borderRadius: 18, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, paddingHorizontal: 10 }}>
          {entries.map((entry, index) => {
            const expanded = expandedEntry === entry.id;
            const editing = editingEntry === entry.id;
            return (
              <View key={entry.id} style={{ borderBottomWidth: index === entries.length - 1 ? 0 : 1, borderBottomColor: COLORS.border }}>
                <Pressable accessibilityLabel={`View ${entryTitle(entry)}`} accessibilityState={{ expanded }} onPress={() => { setExpandedEntry(expanded ? null : entry.id); setEditingEntry(null); }} style={{ minHeight: 60, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6, gap: 10 }}>
                  <View style={{ flex: 1 }}>
                    <Text numberOfLines={1} style={{ color: COLORS.text, fontFamily: 'Geist_400Regular' }}>{entryTitle(entry)}</Text>
                    <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 12, marginTop: 4 }}>{friendlyDate(entry.date)} · {entryType(entry.type)}</Text>
                  </View>
                  <PrototypeIcon name={expanded ? 'up' : 'down'} color={COLORS.muted} size={17} />
                </Pressable>
                {expanded ? (
                  <View style={{ paddingHorizontal: 6, paddingBottom: 14 }}>
                    {editing ? (
                      <>
                        <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', marginBottom: 6 }}>Entry title</Text>
                        <TextInput value={entryDraft} onChangeText={setEntryDraft} maxLength={160} accessibilityLabel="Edit activity title" style={inputStyle} />
                        <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                          <Button label="Save entry" onPress={() => void saveEntry(entry)} style={{ flex: 1 }} />
                          <Button label="Cancel" secondary onPress={() => setEditingEntry(null)} style={{ flex: 1 }} />
                        </View>
                      </>
                    ) : (
                      <>
                        <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', lineHeight: 20 }}>
                          {entryType(entry.type)}{entry.axis ? ` · ${entry.axis}` : ''}{entry.detail ? `\n${entry.detail}` : ''}
                        </Text>
                        {typeof entry.amount === 'number' ? <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', marginTop: 5 }}>{entry.amount}{typeof entry.unit === 'string' ? ` ${entry.unit}` : ''}</Text> : null}
                        <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                          <Button label="Edit" secondary onPress={() => { setEntryDraft(entryTitle(entry)); setEditingEntry(entry.id); }} style={{ flex: 1 }} />
                          <Button label="Delete" secondary onPress={() => confirmDelete(entry)} style={{ flex: 1, borderColor: COLORS.danger }} />
                        </View>
                      </>
                    )}
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      ) : (
        <View style={{ borderRadius: 18, borderWidth: 1, borderColor: COLORS.border, padding: 16 }}>
          <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular' }}>Your notes, practices and training records will appear here.</Text>
        </View>
      )}

      <Text style={{ ...label, marginTop: 24, marginBottom: 8 }}>Preferences & support</Text>
      <View style={{ borderRadius: 18, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, paddingHorizontal: 10 }}>
        <Pressable accessibilityLabel="Appearance and motion settings" onPress={() => router.push('/(tabs)/settings')} style={{ minHeight: 58, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, borderBottomWidth: 1, borderBottomColor: COLORS.border }}>
          <View><Text style={{ color: COLORS.text, fontFamily: 'Geist_400Regular' }}>Appearance & motion</Text><Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', fontSize: 12, marginTop: 3 }}>Manage preferences</Text></View>
          <PrototypeIcon name="forward" color={COLORS.muted} size={17} />
        </Pressable>
        {sectionRow('Privacy', 'Your data and controls', 'Your activity is stored in this app’s local database. It is not sent to an analytics service. Sharing a recap or exporting a backup sends data only when you choose to use your device’s share sheet. Visit Settings to export, back up, restore, or erase local data.')}
        {sectionRow('About Actions', 'A little about this app', 'Actions is a private place to record habits, learning, training and the small steps that matter to you. Progress descriptions reflect recorded history; they are not a score, diagnosis or promise.')}
        {sectionRow('Open-source licenses', 'Core app libraries', 'Expo, React, React Native, Expo SQLite and Phosphor React Native are distributed under the MIT license. Their license texts are included with the corresponding packages in this app’s dependencies.')}
        {sectionRow('Help', 'Using your progress and activity log', 'Record an action from Today or the quick-log button. Use Progress to review your five growth areas and activity breakdown. Recaps summarize only recorded activity; unrecorded days are not treated as missed. You can edit or remove entries here.')}
        <Pressable accessibilityLabel="Send feedback" onPress={() => void sendFeedback()} style={{ minHeight: 58, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12 }}>
          <View><Text style={{ color: COLORS.text, fontFamily: 'Geist_400Regular' }}>Feedback</Text><Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', fontSize: 12, marginTop: 3 }}>Share a note using your device</Text></View>
          <PrototypeIcon name="forward" color={COLORS.muted} size={17} />
        </Pressable>
      </View>

      {overview ? (
        <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', fontSize: 12, textAlign: 'center', marginTop: 18 }}>
          {calibrated} of {ACTIVE_GROWTH_AREAS.length} active attributes have a steady baseline.
        </Text>
      ) : null}
      {notice ? <Text accessibilityLiveRegion="polite" style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', marginTop: 12 }}>{notice}</Text> : null}
    </Screen>
  );
}
