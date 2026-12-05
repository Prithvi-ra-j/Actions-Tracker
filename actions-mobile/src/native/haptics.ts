import * as Haptics from 'expo-haptics';
import { settingsRepository } from '../db/launchRepositories';

export async function hapticsEnabled(): Promise<boolean> {
  const record = await settingsRepository.getById('hapticsEnabled');
  return record?.value !== false;
}

export async function selectionHaptic() {
  if (await hapticsEnabled()) await Haptics.selectionAsync();
}

export async function lightHaptic() {
  if (await hapticsEnabled()) await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
}

export async function successHaptic() {
  if (await hapticsEnabled()) {
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  }
}

export async function heavyHaptic() {
  if (await hapticsEnabled()) await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
}
