import { createReadStream } from 'node:fs';
import { createServer } from 'node:http';
import { createHash, sign as signBytes, randomUUID } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { basename, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  getAssetFile,
  getCurrentUpdate,
  getStorageRoot,
  readUpdate,
} from './storage.mjs';

const projectDirectory = fileURLToPath(new URL('../', import.meta.url));
const appConfig = JSON.parse(await readFile(join(projectDirectory, 'app.json'), 'utf8')).expo;
const updatesConfig = appConfig.updates;
const manifestUrl = new URL(updatesConfig.url);
const publicBaseUrl = process.env.ACTIONS_UPDATE_PUBLIC_URL || manifestUrl.origin;
const privateKeyPath = process.env.ACTIONS_UPDATE_PRIVATE_KEY;
const storageRoot = getStorageRoot();
const channelId = updatesConfig.requestHeaders['expo-channel-name'];
const keyId = updatesConfig.codeSigningMetadata.keyid;
const port = Number(process.env.ACTIONS_UPDATE_PORT || 3000);
const host = process.env.ACTIONS_UPDATE_HOST || '0.0.0.0';

if (manifestUrl.pathname !== '/api/manifest') {
  throw new Error('Expo updates.url must use the /api/manifest endpoint.');
}
if (updatesConfig.codeSigningMetadata.alg !== 'rsa-v1_5-sha256') {
  throw new Error('The update server only supports rsa-v1_5-sha256 signing.');
}
if (!privateKeyPath) {
  throw new Error('Set ACTIONS_UPDATE_PRIVATE_KEY to the local path of private-key.pem.');
}
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('ACTIONS_UPDATE_PORT must be a valid TCP port.');
}

const privateKey = await readFile(privateKeyPath, 'utf8');

function createSignatureHeader(body) {
  const signature = signBytes('RSA-SHA256', Buffer.from(body), privateKey).toString('base64');
  return `sig=:${signature}:,keyid="${keyId}"`;
}

function commonHeaders(boundary) {
  return {
    'cache-control': 'private, max-age=0',
    'expo-protocol-version': '1',
    'expo-sfv-version': '0',
    'expo-manifest-filters': '',
    'expo-server-defined-headers': '',
    'content-type': `multipart/mixed; boundary="${boundary}"`,
    vary: 'Accept, expo-platform, expo-runtime-version, expo-channel-name, expo-current-update-id',
  };
}

function createMultipartResponse(parts) {
  const boundary = `expo-updates-${randomUUID()}`;
  const bodyParts = parts.map(({ name, contentType, body, signature }) => {
    const headers = [
      `Content-Disposition: form-data; name="${name}"`,
      `Content-Type: ${contentType}`,
    ];
    if (signature) headers.push(`expo-signature: ${signature}`);
    return `--${boundary}\r\n${headers.join('\r\n')}\r\n\r\n${body}\r\n`;
  });
  bodyParts.push(`--${boundary}--\r\n`);
  return {
    boundary,
    body: Buffer.from(bodyParts.join('')),
  };
}

function sendMultipart(response, parts) {
  const multipart = createMultipartResponse(parts);
  response.writeHead(200, {
    ...commonHeaders(multipart.boundary),
    'content-length': multipart.body.length,
  });
  response.end(multipart.body);
}

function sendDirective(response, directive) {
  const body = JSON.stringify(directive);
  sendMultipart(response, [{
    name: 'directive',
    contentType: 'application/json',
    body,
    signature: createSignatureHeader(body),
  }]);
}

function normalizeAssetPath(assetPath) {
  return assetPath.replace(/[\\/]+/g, '/');
}

function contentTypeForExtension(extension) {
  const types = {
    gif: 'image/gif',
    jpeg: 'image/jpeg',
    jpg: 'image/jpeg',
    json: 'application/json',
    otf: 'font/otf',
    png: 'image/png',
    svg: 'image/svg+xml',
    ttf: 'font/ttf',
    webp: 'image/webp',
    xml: 'application/xml',
  };
  return types[extension.toLowerCase()] || 'application/octet-stream';
}

function buildAssetUrl(updateId, runtimeVersion, platform, assetPath) {
  const url = new URL('/api/assets', publicBaseUrl);
  url.searchParams.set('updateId', updateId);
  url.searchParams.set('runtimeVersion', runtimeVersion);
  url.searchParams.set('platform', platform);
  url.searchParams.set('asset', normalizeAssetPath(assetPath));
  return url.toString();
}

async function createManifest(update) {
  const platformMetadata = update.exportMetadata.fileMetadata[update.record.platform];
  const bundlePath = normalizeAssetPath(platformMetadata.bundle);
  const bundleFile = getAssetFile(update, bundlePath);
  const bundleData = await readFile(bundleFile);
  const assets = [];

  for (const asset of platformMetadata.assets) {
    const assetPath = normalizeAssetPath(asset.path);
    const assetFile = getAssetFile(update, assetPath);
    const assetData = await readFile(assetFile);
    const extension = (asset.ext || extname(assetPath).slice(1)).toLowerCase();
    assets.push({
      hash: createHash('sha256').update(assetData).digest('base64url'),
      key: basename(assetPath),
      contentType: contentTypeForExtension(extension),
      ...(extension ? { fileExtension: `.${extension}` } : {}),
      url: buildAssetUrl(update.record.updateId, update.record.runtimeVersion, update.record.platform, assetPath),
    });
  }

  return {
    id: update.record.updateId,
    createdAt: update.record.createdAt,
    runtimeVersion: update.record.runtimeVersion,
    launchAsset: {
      hash: createHash('sha256').update(bundleData).digest('base64url'),
      key: `bundle-${update.record.platform}`,
      contentType: 'application/javascript',
      url: buildAssetUrl(update.record.updateId, update.record.runtimeVersion, update.record.platform, bundlePath),
    },
    assets,
    metadata: { channel: update.record.channel },
    extra: { expoClient: update.expoConfig },
  };
}

function getRequestValue(request, name) {
  const value = request.headers[name];
  return typeof value === 'string' ? value : undefined;
}

async function handleManifest(request, response) {
  if (!/multipart\/mixed|\*\/\*/i.test(getRequestValue(request, 'accept') || '')) {
    response.writeHead(406, { 'cache-control': 'no-store' }).end('Expected multipart/mixed support.');
    return;
  }
  if (getRequestValue(request, 'expo-protocol-version') !== '1') {
    response.writeHead(406, { 'cache-control': 'no-store' }).end('Unsupported Expo Updates protocol version.');
    return;
  }

  const platform = getRequestValue(request, 'expo-platform');
  const runtimeVersion = getRequestValue(request, 'expo-runtime-version');
  if (platform !== 'android' || !runtimeVersion || !/^[A-Za-z0-9._-]{1,80}$/.test(runtimeVersion)) {
    response.writeHead(400, { 'cache-control': 'no-store' }).end('Invalid platform or runtime version.');
    return;
  }
  if (getRequestValue(request, 'expo-channel-name') !== channelId) {
    response.writeHead(404, { 'cache-control': 'no-store' }).end('Update channel not found.');
    return;
  }

  const update = await getCurrentUpdate(storageRoot, channelId, runtimeVersion, platform);
  const currentUpdateId = getRequestValue(request, 'expo-current-update-id');
  if (!update || currentUpdateId === update.record.updateId) {
    sendDirective(response, { type: 'noUpdateAvailable' });
    return;
  }

  const manifest = await createManifest(update);
  const body = JSON.stringify(manifest);
  sendMultipart(response, [
    {
      name: 'manifest',
      contentType: 'application/json',
      body,
      signature: createSignatureHeader(body),
    },
    {
      name: 'extensions',
      contentType: 'application/json',
      body: JSON.stringify({ assetRequestHeaders: {} }),
    },
  ]);
}

async function handleAsset(request, response, requestUrl) {
  const updateId = requestUrl.searchParams.get('updateId');
  const runtimeVersion = requestUrl.searchParams.get('runtimeVersion');
  const platform = requestUrl.searchParams.get('platform');
  const assetPath = requestUrl.searchParams.get('asset');
  if (
    !updateId
    || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(updateId)
    || !runtimeVersion
    || !/^[A-Za-z0-9._-]{1,80}$/.test(runtimeVersion)
    || platform !== 'android'
    || !assetPath
    || assetPath.startsWith('/')
    || assetPath.split(/[\\/]+/).includes('..')
  ) {
    response.writeHead(400, { 'cache-control': 'no-store' }).end('Invalid asset request.');
    return;
  }

  let update;
  try {
    update = await readUpdate(storageRoot, runtimeVersion, platform, updateId);
  } catch (error) {
    if (error.code === 'ENOENT') {
      response.writeHead(404, { 'cache-control': 'no-store' }).end('Update asset not found.');
      return;
    }
    throw error;
  }

  const assetFile = getAssetFile(update, assetPath);
  const fileInfo = await stat(assetFile);
  if (!fileInfo.isFile()) {
    response.writeHead(404, { 'cache-control': 'no-store' }).end('Update asset not found.');
    return;
  }

  const extension = extname(assetFile).slice(1);
  response.writeHead(200, {
    'cache-control': 'public, max-age=31536000, immutable',
    'content-length': fileInfo.size,
    'content-type': contentTypeForExtension(extension),
  });
  createReadStream(assetFile).pipe(response);
}

const server = createServer((request, response) => {
  void (async () => {
    const requestUrl = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
    if (request.method === 'GET' && requestUrl.pathname === '/healthz') {
      response.writeHead(200, { 'cache-control': 'no-store', 'content-type': 'application/json' });
      response.end(JSON.stringify({ status: 'ok' }));
      return;
    }
    if (request.method === 'GET' && requestUrl.pathname === '/api/manifest') {
      await handleManifest(request, response);
      return;
    }
    if (request.method === 'GET' && requestUrl.pathname === '/api/assets') {
      await handleAsset(request, response, requestUrl);
      return;
    }
    response.writeHead(404, { 'cache-control': 'no-store' }).end('Not found.');
  })().catch(error => {
    console.error('Update server request failed:', error);
    if (!response.headersSent) {
      response.writeHead(500, { 'cache-control': 'no-store', 'content-type': 'text/plain' });
      response.end('Update server error.');
    } else {
      response.destroy(error);
    }
  });
});

server.on('error', error => {
  console.error('Update server failed to start:', error);
  process.exitCode = 1;
});

server.listen(port, host, () => {
  console.log(`Actions Tracker update server listening on http://${host}:${port}`);
  console.log(`Update storage: ${getStorageRoot()}`);
});
