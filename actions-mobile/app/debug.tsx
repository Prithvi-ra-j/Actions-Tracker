import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { DocumentRecord, Repository } from '../src/db/repositories';
import {
  settingsRepository,
  appMetaRepository,
  axisConfigRepository,
  habitsRepository,
  occurrencesRepository,
  logsRepository,
  goalsRepository,
  milestonesRepository,
  learningsRepository,
  evidenceRepository,
  factsRepository,
  statSnapshotsRepository,
  lifeObjectsRepository,
  relationsRepository,
  booksRepository,
  gymSessionsRepository,
} from '../src/db/launchRepositories';
import { Screen } from '../src/ui/Screen';
import { Pressable } from '../src/ui/Pressable';
import { COLORS } from '../src/theme/colors';
import { TYPOGRAPHY } from '../src/theme/typography';
import { AppText as Text } from '../src/ui/AppText';

export default function DebugScreen() {
  const [results, setResults] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!__DEV__) {
      router.replace('/(tabs)/today');
      return;
    }
    const entries: [string, Repository<DocumentRecord>][] = [
      ['settings', settingsRepository],
      ['appMeta', appMetaRepository],
      ['axis_config', axisConfigRepository],
      ['habits', habitsRepository as Repository<DocumentRecord>],
      ['habitOccurrences', occurrencesRepository as Repository<DocumentRecord>],
      ['logs', logsRepository],
      ['goals', goalsRepository as Repository<DocumentRecord>],
      ['milestones', milestonesRepository],
      ['learnings', learningsRepository as Repository<DocumentRecord>],
      ['evidence', evidenceRepository],
      ['facts', factsRepository],
      ['statSnapshots', statSnapshotsRepository],
      ['lifeObjects', lifeObjectsRepository],
      ['relations', relationsRepository],
      ['books', booksRepository],
      ['gymSessions', gymSessionsRepository],
    ];
    void (async () => {
      const next: Record<string, string> = {};
      for (const [name, repository] of entries) {
        try {
          const record = { id: `debug_${name}`, key: `debug_${name}`, name: 'Contract check', status: 'active' };
          await repository.create(record);
          if (!(await repository.getById(record.id ?? record.key))) throw new Error('read failed');
          await repository.update({ ...record, status: 'updated' });
          await repository.delete(record.id ?? record.key);
          next[name] = 'PASS';
        } catch (error) {
          next[name] = `FAIL: ${error instanceof Error ? error.message : 'unknown'}`;
        }
      }
      setResults(next);
    })();
  }, []);

  return (
    <Screen>
      <Pressable accessibilityLabel="Back" onPress={() => router.back()} style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: COLORS.surface, alignItems: 'center', justifyContent: 'center', marginBottom: 12 }}>
        <Text style={{ color: COLORS.text, fontSize: 20 }}>‹</Text>
      </Pressable>
      <Text style={{ ...TYPOGRAPHY.title, color: COLORS.text, marginBottom: 18 }}>Repository diagnostics</Text>
      {Object.entries(results).map(([name, result]) => (
        <View key={name} style={{ minHeight: 48, borderBottomWidth: 1, borderBottomColor: COLORS.surface2, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={{ color: COLORS.text }}>{name}</Text>
          <Text style={{ color: result === 'PASS' ? COLORS.accent : COLORS.danger }}>{result}</Text>
        </View>
      ))}
    </Screen>
  );
}
