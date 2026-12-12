import * as SecureStore from 'expo-secure-store';

const AI_API_KEY = 'aiApiKey';

export async function getAIAPIKey(): Promise<string | null> {
  return SecureStore.getItemAsync(AI_API_KEY);
}

export async function setAIAPIKey(value: string): Promise<void> {
  const key = value.trim();
  if (!key || /[\r\n]/.test(key)) throw new Error('Enter a valid API key.');
  await SecureStore.setItemAsync(AI_API_KEY, key);
}

export async function deleteAIAPIKey(): Promise<void> {
  await SecureStore.deleteItemAsync(AI_API_KEY);
}
