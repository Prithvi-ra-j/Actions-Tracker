import { createHash, randomUUID } from 'node:crypto';
import { cp, mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SAFE_NAME_PATTERN = /^[A-Za-z0-9._-]{1,80}$/;

export function getStorageRoot() {
  const defaultRoot = process.env.LOCALAPPDATA
    ? join(process.env.LOCALAPPDATA, 'ActionsTracker', 'updates')
    : join(process.cwd(), 'update-server', 'storage');
  return resolve(process.env.ACTIONS_UPDATE_STORAGE || defaultRoot);
}

function assertSafeName(value, label) {
  if (typeof value !== 'string' || !SAFE_NAME_PATTERN.test(value) || value === '.' || value === '..') {
    throw new Error(`Invalid ${label}.`);
  }
}

function getPointerPath(storageRoot, channel, runtimeVersion, platform) {
  assertSafeName(channel, 'channel');
  assertSafeName(runtimeVersion, 'runtime version');
  assertSafeName(platform, 'platform');
  return join(storageRoot, 'channels', channel, runtimeVersion, `${platform}.json`);
}

function getUpdatePath(storageRoot, runtimeVersion, platform, updateId) {
  assertSafeName(runtimeVersion, 'runtime version');
  assertSafeName(platform, 'platform');
  if (typeof updateId !== 'string' || !UUID_PATTERN.test(updateId)) {
    throw new Error('Invalid update ID.');
  }
  return join(storageRoot, 'updates', runtimeVersion, platform, updateId);
}

export function resolveContainedFile(root, relativePath) {
  if (typeof relativePath !== 'string' || relativePath.length === 0) {
    throw new Error('Invalid asset path.');
  }
  const normalizedPath = relativePath.replace(/[\\/]+/g, sep);
  if (isAbsolute(normalizedPath) || normalizedPath.split(sep).includes('..')) {
    throw new Error('Asset path must stay inside the update directory.');
  }
  const rootPath = resolve(root);
  const filePath = resolve(rootPath, normalizedPath);
  const fileRelativePath = relative(rootPath, filePath);
  if (fileRelativePath === '..' || fileRelativePath.startsWith(`..${sep}`) || isAbsolute(fileRelativePath)) {
    throw new Error('Asset path must stay inside the update directory.');
  }
  return filePath;
}

async function assertExportFile(exportDirectory, relativePath) {
  const filePath = resolveContainedFile(exportDirectory, relativePath);
  const fileInfo = await stat(filePath);
  if (!fileInfo.isFile()) throw new Error(`Export asset is not a file: ${relativePath}`);
}

async function readCurrentPointer(storageRoot, channel, runtimeVersion, platform) {
  try {
    const pointerPath = getPointerPath(storageRoot, channel, runtimeVersion, platform);
    return JSON.parse(await readFile(pointerPath, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

export async function publishUpdate({
  exportDirectory,
  expoConfig,
  runtimeVersion,
  channel,
  platform,
  storageRoot = getStorageRoot(),
}) {
  assertSafeName(channel, 'channel');
  assertSafeName(runtimeVersion, 'runtime version');
  if (platform !== 'android') throw new Error('Only Android updates are supported.');

  const metadataText = await readFile(join(exportDirectory, 'metadata.json'), 'utf8');
  const exportMetadata = JSON.parse(metadataText);
  const platformMetadata = exportMetadata.fileMetadata?.[platform];
  if (!platformMetadata || typeof platformMetadata.bundle !== 'string' || !Array.isArray(platformMetadata.assets)) {
    throw new Error(`The Expo export does not contain ${platform} bundle metadata.`);
  }

  await assertExportFile(exportDirectory, platformMetadata.bundle);
  for (const asset of platformMetadata.assets) {
    if (!asset || typeof asset.path !== 'string') throw new Error('The Expo export contains an invalid asset.');
    await assertExportFile(exportDirectory, asset.path);
  }

  const contentDigest = createHash('sha256')
    .update(JSON.stringify({ metadataText, expoConfig, runtimeVersion, channel, platform }))
    .digest('hex');
  const currentPointer = await readCurrentPointer(storageRoot, channel, runtimeVersion, platform);
  if (currentPointer?.contentDigest === contentDigest) {
    console.log(`No app changes to publish for ${platform} runtime ${runtimeVersion}.`);
    return { published: false, updateId: currentPointer.updateId };
  }

  const updateId = randomUUID();
  const createdAt = new Date().toISOString();
  const updateDirectory = getUpdatePath(storageRoot, runtimeVersion, platform, updateId);
  const updateParent = resolve(updateDirectory, '..');
  const stagingDirectory = join(updateParent, `.${updateId}.${process.pid}.tmp`);
  await mkdir(updateParent, { recursive: true });

  try {
    await cp(exportDirectory, join(stagingDirectory, 'dist'), { recursive: true });
    await writeFile(join(stagingDirectory, 'record.json'), JSON.stringify({
      updateId,
      createdAt,
      runtimeVersion,
      channel,
      platform,
      contentDigest,
    }, null, 2));
    await writeFile(join(stagingDirectory, 'expo-config.json'), JSON.stringify(expoConfig, null, 2));
    await rename(stagingDirectory, updateDirectory);
  } catch (error) {
    await rm(stagingDirectory, { recursive: true, force: true });
    throw error;
  }

  const pointerPath = getPointerPath(storageRoot, channel, runtimeVersion, platform);
  const pointerTemporaryPath = `${pointerPath}.${process.pid}.${randomUUID()}.tmp`;
  await mkdir(resolve(pointerPath, '..'), { recursive: true });
  await writeFile(pointerTemporaryPath, JSON.stringify({
    updateId,
    createdAt,
    contentDigest,
  }, null, 2));
  await rename(pointerTemporaryPath, pointerPath);

  console.log(`Published ${platform} runtime ${runtimeVersion} update ${updateId}.`);
  return { published: true, updateId };
}

export async function readUpdate(storageRoot, runtimeVersion, platform, updateId) {
  const updateDirectory = getUpdatePath(storageRoot, runtimeVersion, platform, updateId);
  const [record, exportMetadata, expoConfig] = await Promise.all([
    readFile(join(updateDirectory, 'record.json'), 'utf8').then(JSON.parse),
    readFile(join(updateDirectory, 'dist', 'metadata.json'), 'utf8').then(JSON.parse),
    readFile(join(updateDirectory, 'expo-config.json'), 'utf8').then(JSON.parse),
  ]);
  return {
    directory: updateDirectory,
    distDirectory: join(updateDirectory, 'dist'),
    record,
    exportMetadata,
    expoConfig,
  };
}

export async function getCurrentUpdate(storageRoot, channel, runtimeVersion, platform) {
  const pointer = await readCurrentPointer(storageRoot, channel, runtimeVersion, platform);
  if (!pointer) return null;
  return readUpdate(storageRoot, runtimeVersion, platform, pointer.updateId);
}

export function getAssetFile(update, assetPath) {
  return resolveContainedFile(update.distDirectory, assetPath);
}
