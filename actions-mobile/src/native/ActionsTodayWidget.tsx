import { Column, Text } from '@expo/ui/jetpack-compose';
import { background, fillMaxSize, openURL, paddingAll } from '@expo/ui/jetpack-compose/modifiers';
import { createWidget } from 'expo-widgets';

type TodayWidgetProps = { dateLabel: string; status: string; progress: string };

function ActionsToday({ dateLabel, status, progress }: TodayWidgetProps) {
  'widget';
  return (
    <Column modifiers={[fillMaxSize(), background('#1d1d1b'), paddingAll(12), openURL('actionstracker:///')]}>
      <Text color={'#efe6d9'} style={{ fontSize: 12, fontWeight: 'bold' }}>{dateLabel ? `Actions · ${dateLabel}` : 'Actions'}</Text>
      <Text maxLines={2} overflow="ellipsis" color={'#efe9dd'} style={{ fontSize: 17 }}>{status}</Text>
      {progress ? <Text color={'#efe6d9'} style={{ fontSize: 12 }}>{progress}</Text> : null}
    </Column>
  );
}

export default createWidget('ActionsToday', ActionsToday, {
  dateLabel: '', status: 'Open Actions to see your plan', progress: '',
});
