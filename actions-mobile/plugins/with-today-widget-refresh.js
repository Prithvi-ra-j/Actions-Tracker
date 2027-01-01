const { readFile, writeFile } = require('node:fs/promises');
const { join } = require('node:path');
const { withAndroidManifest } = require('expo/config-plugins');

module.exports = config => withAndroidManifest(config, async mod => {
  const path = join(mod.modRequest.platformProjectRoot, 'app/src/main/res/xml/actions_today_info.xml');
  const xml = await readFile(path, 'utf8');
  const period = /android:updatePeriodMillis="\d+"/;
  if (!period.test(xml)) throw new Error('Could not configure the Actions Today widget refresh period.');
  await writeFile(path, xml.replace(period, 'android:updatePeriodMillis="1800000"'));
  return mod;
});
