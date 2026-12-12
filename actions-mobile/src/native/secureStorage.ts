import * as SecureStore from 'expo-secure-store';

const AI_API_KEY = 'aiApiKey';

export async function getAIAPIKey(): Promise<string | null> {
  return SecureStore.getItemAsync(AI_API_KEY);
}

export async function setAIAPIKey(value: string): Promise<void> {
  const key = value.normalize('NFKC').replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
  if (!key) throw new Error('Enter a valid API key.');
  if ([...key].some(character => character.charCodeAt(0) > 0x7f) || /[\r\n]/.test(key)) {
    throw new Error('The API key contains unsupported characters. Paste the raw key without formatting.');
  }
  await SecureStore.setItemAsync(AI_API_KEY, key);
}

export async function deleteAIAPIKey(): Promise<void> {
  await SecureStore.deleteItemAsync(AI_API_KEY);
}
