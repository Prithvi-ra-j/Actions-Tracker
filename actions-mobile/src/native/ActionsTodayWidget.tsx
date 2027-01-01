import { Column, Text } from '@expo/ui/jetpack-compose';
import { background, fillMaxSize, openURL, paddingAll } from '@expo/ui/jetpack-compose/modifiers';
import { createWidget } from 'expo-widgets';
import type { TodayWidgetSnapshot } from './todayWidget';

function ActionsToday({ dateLabel, status, progress, expiresAt }: TodayWidgetSnapshot) {
  'widget';
  // Android Glance re-runs this function in Hermes on each periodic refresh.
  // eslint-disable-next-line react-hooks/purity
  const fresh = expiresAt > Date.now();
  return (
    <Column modifiers={[fillMaxSize(), background('#1d1d1b'), paddingAll(12), openURL('actionstracker:///')]}>
      <Text maxLines={1} overflow="ellipsis" color={'#efe6d9'} style={{ fontSize: 12, fontWeight: 'bold' }}>{fresh && dateLabel ? dateLabel : 'Today'}</Text>
      <Text maxLines={2} overflow="ellipsis" color={'#efe9dd'} style={{ fontSize: 16 }}>{fresh ? status : 'Open Actions to see your plan'}</Text>
      {fresh && progress ? <Text color={'#efe6d9'} style={{ fontSize: 12 }}>{progress}</Text> : null}
    </Column>
  );
}

export default createWidget('ActionsToday', ActionsToday, {
  dateLabel: '', status: 'Open Actions to see your plan', progress: '', expiresAt: 0,
});
