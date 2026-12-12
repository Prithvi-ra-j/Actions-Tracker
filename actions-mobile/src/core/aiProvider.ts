import { getAIAPIKey, setAIAPIKey, deleteAIAPIKey } from '../native/secureStorage';
import { settingsRepository } from '../db/launchRepositories';

export const DEFAULT_AI_BASE_URL = 'https://api.groq.com/openai/v1';
export const DEFAULT_AI_MODEL = 'openai/gpt-oss-20b';

export async function getAIProviderConfig() {
  const [baseUrl, model, apiKey] = await Promise.all([
    settingsRepository.getById('aiBaseUrl'),
    settingsRepository.getById('aiModel'),
    getAIAPIKey(),
  ]);
  return {
    baseUrl: typeof baseUrl?.value === 'string' ? baseUrl.value : DEFAULT_AI_BASE_URL,
    model: typeof model?.value === 'string' ? model.value : DEFAULT_AI_MODEL,
    configured: Boolean(apiKey),
  };
}

export async function saveAIProviderConfig({
  apiKey,
  baseUrl,
  model,
}: {
  apiKey: string;
  baseUrl: string;
  model: string;
}) {
  const normalizedBaseUrl = baseUrl.trim().replace(/\/+$/, '');
  const normalizedModel = model.trim();
  if (!normalizedBaseUrl || !normalizedModel) throw new Error('Enter both a provider URL and model.');

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(normalizedBaseUrl);
  } catch {
    throw new Error('Enter a valid provider URL.');
  }
  if (parsedUrl.protocol !== 'https:') throw new Error('Provider URLs must use HTTPS.');
  if (apiKey.trim()) await setAIAPIKey(apiKey);

  await Promise.all([
    settingsRepository.create({ id: 'aiBaseUrl', key: 'aiBaseUrl', value: normalizedBaseUrl }),
    settingsRepository.create({ id: 'aiModel', key: 'aiModel', value: normalizedModel }),
  ]);
  return getAIProviderConfig();
}

export async function clearAIProviderConfig() {
  await deleteAIAPIKey();
}

export async function requestAIJson(messages: { role: 'system' | 'user' | 'assistant'; content: string }[]) {
  const [config, apiKey] = await Promise.all([getAIProviderConfig(), getAIAPIKey()]);
  if (!apiKey) throw new Error('Set up an AI provider in Settings before running an audit.');
  const endpoint = /\/chat\/completions$/i.test(config.baseUrl)
    ? config.baseUrl
    : `${config.baseUrl.replace(/\/+$/, '')}/chat/completions`;

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: config.model,
        messages,
        temperature: 0.3,
        max_tokens: 2000,
        response_format: { type: 'json_object' },
      }),
    });
  } catch {
    throw new Error('Could not reach the AI provider. Check your connection and provider URL.');
  }

  if (!response.ok) throw new Error(`AI provider returned HTTP ${response.status}.`);
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new Error('AI provider returned an invalid response.');
  }
  if (!payload || typeof payload !== 'object') throw new Error('AI provider returned an invalid response.');
  const choices = (payload as { choices?: unknown }).choices;
  if (!Array.isArray(choices) || !choices[0] || typeof choices[0] !== 'object') {
    throw new Error('AI provider returned an invalid response.');
  }
  const message = (choices[0] as { message?: { content?: unknown } }).message;
  if (!message || typeof message.content !== 'string') throw new Error('AI provider returned an empty response.');
  try {
    return JSON.parse(message.content) as unknown;
  } catch {
    throw new Error('AI provider returned invalid JSON. Please retry.');
  }
}
