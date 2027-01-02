import { settingsRepository } from './launchRepositories';
import { getDatabase, runInDatabaseContext, type DatabaseContext } from './sqlite';

export const WORKSPACE_PREFERENCES_KEY = 'workspacePreferences';

export function workspacePreferenceRecord(pinVitality: boolean) {
  return {
    id: WORKSPACE_PREFERENCES_KEY,
    key: WORKSPACE_PREFERENCES_KEY,
    value: { version: 1, pinVitality },
  };
}

export async function loadVitalityPin(context: DatabaseContext): Promise<boolean> {
  const setting = await settingsRepository.read(await getDatabase(context.name), WORKSPACE_PREFERENCES_KEY);
  const value = setting?.value;
  return !(value && typeof value === 'object' && 'version' in value && value.version === 1
    && 'pinVitality' in value && value.pinVitality === false);
}

export async function saveVitalityPin(context: DatabaseContext, pinned: boolean): Promise<void> {
  await runInDatabaseContext(context, () => settingsRepository.update(workspacePreferenceRecord(pinned)));
}
