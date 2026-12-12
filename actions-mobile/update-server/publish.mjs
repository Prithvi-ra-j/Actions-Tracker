import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { publishUpdate } from './storage.mjs';

const projectDirectory = fileURLToPath(new URL('../', import.meta.url));
const expoCli = join(projectDirectory, 'node_modules', 'expo', 'bin', 'cli');

function runExpo(args) {
  const result = spawnSync(process.execPath, [expoCli, ...args], {
    cwd: projectDirectory,
    encoding: 'utf8',
    env: { ...process.env, NODE_ENV: 'production' },
    maxBuffer: 20 * 1024 * 1024,
  });
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`Expo command failed with exit code ${result.status}.`);
  return result.stdout;
}

const configFile = JSON.parse(await readFile(join(projectDirectory, 'app.json'), 'utf8')).expo;
let runtimeVersion;
if (typeof configFile.runtimeVersion === 'string') {
  runtimeVersion = configFile.runtimeVersion;
} else if (configFile.runtimeVersion?.policy === 'appVersion' && typeof configFile.version === 'string') {
  runtimeVersion = configFile.version;
} else {
  throw new Error('Set runtimeVersion to a string or the appVersion policy before publishing.');
}

const configOutput = runExpo(['config', '--type', 'public', '--json']);
const expoConfig = JSON.parse(configOutput);
expoConfig.runtimeVersion = runtimeVersion;

const exportDirectory = await mkdtemp(join(tmpdir(), 'actions-tracker-expo-update-'));
try {
  runExpo(['export', '--platform', 'android', '--output-dir', exportDirectory]);
  const updateUrl = new URL(configFile.updates.url);
  if (updateUrl.pathname !== '/api/manifest') {
    throw new Error('Expo updates.url must use the /api/manifest endpoint.');
  }
  await publishUpdate({
    exportDirectory,
    expoConfig,
    runtimeVersion,
    channel: configFile.updates.requestHeaders['expo-channel-name'],
    platform: 'android',
  });
} finally {
  await rm(exportDirectory, { recursive: true, force: true });
}
