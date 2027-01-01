const { appendFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const config = require('../app.json');
const { expo } = config;

const { version, android } = expo;
const code = android.versionCode;
const floorText = process.env.ANDROID_VERSION_FLOOR ?? '';
const floor = Number(floorText);

if (!/^\d+\.\d+\.\d+(?:\.\d+)?$/.test(version) || android.package !== 'com.actionstracker.app') {
  throw new Error('Check the Android release version and package in actions-mobile/app.json.');
}
if (!/^\d+$/.test(floorText) || !Number.isSafeInteger(floor)) {
  throw new Error('Set ANDROID_VERSION_FLOOR to the highest previously distributed Android versionCode across both channels.');
}
if (!Number.isSafeInteger(code) || code <= floor || code > 2100000000) {
  throw new Error('The committed Android versionCode must exceed the release floor and be at most 2100000000.');
}

const policyUrl = process.env.PRIVACY_POLICY_URL || expo.extra?.privacyPolicyUrl;
if (policyUrl) {
  const url = new URL(policyUrl);
  if (url.protocol !== 'https:' || url.username || url.password) {
    throw new Error('PRIVACY_POLICY_URL must be a public HTTPS URL.');
  }
  expo.extra = { ...expo.extra, privacyPolicyUrl: url.href };
  writeFileSync(join(__dirname, '../app.json'), JSON.stringify(config, null, 2) + '\n');
} else if (process.env.REQUIRE_PRIVACY_POLICY === 'true') {
  throw new Error('Publish the privacy policy and configure the PRIVACY_POLICY_URL repository variable.');
}

console.log(`Android release ${version}, versionCode ${code}`);
if (process.env.GITHUB_OUTPUT) {
  appendFileSync(process.env.GITHUB_OUTPUT, `version=${version}\ntag=v${version}\nversion_code=${code}\n`);
}
