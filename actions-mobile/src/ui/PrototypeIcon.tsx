import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';
import { COLORS } from '../theme/colors';

export type PrototypeIconName =
  | 'dashboard'
  | 'progress'
  | 'chapters'
  | 'body'
  | 'more'
  | 'grip'
  | 'calendar'
  | 'archive'
  | 'pause'
  | 'copy'
  | 'restore'
  | 'play'
  | 'add'
  | 'learning'
  | 'recaps'
  | 'settings'
  | 'gear'
  | 'habit'
  | 'user'
  | 'bars'
  | 'back'
  | 'forward'
  | 'down'
  | 'up'
  | 'check'
  | 'meal'
  | 'water'
  | 'sleep'
  | 'note'
  | 'trash'
  | 'close'
  | 'rest'
  | 'tiny'
  | 'milestone'
  | 'ticket';

/**
 * Unified Actions geometric icon family (24x24 optical grid, 1.7px monoline).
 * Supports an optional `active` state that echoes the dot-matrix "A" mark with a single ember dot.
 */
export function PrototypeIcon({
  name,
  size = 22,
  color,
  active = false,
  accentColor = COLORS.accent,
}: {
  name: PrototypeIconName;
  size?: number;
  color: string;
  active?: boolean;
  accentColor?: string;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
      {name === 'dashboard' ? (
        <>
          <Rect x={4} y={4} width={7} height={7} rx={2} fill={active ? accentColor : 'none'} fillOpacity={active ? 0.22 : 0} />
          <Rect x={13} y={4} width={7} height={7} rx={2} />
          <Rect x={4} y={13} width={7} height={7} rx={2} />
          <Rect x={13} y={13} width={7} height={7} rx={2} />
          {active ? <Circle cx={7.5} cy={7.5} r={1.25} fill={accentColor} stroke="none" /> : null}
        </>
      ) : null}
      {name === 'progress' ? (
        <>
          <Path d="M12 3l7.8 4.5v9L12 21l-7.8-4.5v-9z" />
          <Path d="M12 8l3.9 2.2v4.6L12 17l-3.9-2.2v-4.6z" fill={active ? accentColor : 'none'} fillOpacity={active ? 0.24 : 0} />
          {active ? <Circle cx={12} cy={12.5} r={1.35} fill={accentColor} stroke="none" /> : null}
        </>
      ) : null}
      {name === 'chapters' ? (
        <>
          <Circle cx={6} cy={18} r={2} fill={active ? accentColor : 'none'} stroke={active ? accentColor : color} />
          <Circle cx={18} cy={6} r={2} fill={active ? color : 'none'} />
          <Path d="M8 18h6a3 3 0 0 0 0-6h-4a3 3 0 0 1 0-6h6" />
        </>
      ) : null}
      {name === 'body' ? (
        <>
          <Path d="M3 12h2m14 0h2M6 8v8m12-8v8M9 6v12m6-12v12M9 12h6" />
          {active ? <Circle cx={12} cy={12} r={1.6} fill={accentColor} stroke="none" /> : null}
        </>
      ) : null}
      {name === 'more' ? (
        <>
          <Circle cx={6} cy={12} r={1.3} fill={active ? accentColor : 'none'} stroke={active ? accentColor : color} />
          <Circle cx={12} cy={12} r={1.3} />
          <Circle cx={18} cy={12} r={1.3} />
        </>
      ) : null}
      {name === 'grip' ? <Path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01" strokeWidth={2.8} /> : null}
      {name === 'calendar' ? <Path d="M5 6h14v14H5zM5 10h14M9 4v4m6-4v4" /> : null}
      {name === 'archive' ? <Path d="M4 5h16v4H4zM6 9v10h12V9m-8 4h4" /> : null}
      {name === 'pause' ? <Path d="M9 6v12m6-12v12" /> : null}
      {name === 'copy' ? <Path d="M9 9h10v11H9zM15 9V4H5v12h4" /> : null}
      {name === 'restore' ? <Path d="M8 10H4V6m.5 3.5a7 7 0 1 1 .5 7" /> : null}
      {name === 'play' ? <Path d="M8 5l11 7-11 7z" /> : null}
      {name === 'add' ? <Path d="M12 5v14M5 12h14" /> : null}
      {name === 'close' ? <Path d="M6 6l12 12M18 6L6 18" /> : null}
      {name === 'learning' ? <Path d="M7 4h10v17l-5-4-5 4z" fill={active ? accentColor : 'none'} fillOpacity={active ? 0.2 : 0} /> : null}
      {name === 'recaps' ? (
        <>
          <Rect x={5} y={4} width={14} height={16} rx={3} />
          <Path d="M9 9h6M9 13h3" />
          {active ? <Circle cx={15} cy={16} r={1.4} fill={accentColor} stroke="none" /> : null}
        </>
      ) : null}
      {name === 'settings' ? (
        <>
          <Path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
          <Circle cx={15} cy={7} r={2} />
          <Circle cx={9} cy={17} r={2} />
        </>
      ) : null}
      {name === 'gear' ? (
        <>
          <Circle cx={12} cy={12} r={3} />
          <Path d="M12 2.5v2.2M12 19.3v2.2M4.7 4.7l1.6 1.6M17.7 17.7l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.7 19.3l1.6-1.6M17.7 6.3l1.6-1.6" />
          <Circle cx={12} cy={12} r={7.2} />
        </>
      ) : null}
      {name === 'trash' ? <Path d="M4 7h16M9 7V4.5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1V7M6 7l1 12.5a1.5 1.5 0 0 0 1.5 1.5h7a1.5 1.5 0 0 0 1.5-1.5L18 7M10 11v6M14 11v6" /> : null}
      {name === 'habit' ? (
        <>
          <Circle cx={12} cy={12} r={8} fill={active ? accentColor : 'none'} fillOpacity={active ? 0.16 : 0} />
          <Path d="m8.5 12 2.5 2.5 4.5-5" />
        </>
      ) : null}
      {name === 'user' ? (
        <>
          <Circle cx={12} cy={8} r={3.5} />
          <Path d="M5 20c1-4 4-5.5 7-5.5s6 1.5 7 5.5" />
        </>
      ) : null}
      {name === 'bars' ? (
        <>
          <Path d="M5 20V10M12 20V4M19 20v-7" />
          {active ? <Circle cx={12} cy={4} r={1.6} fill={accentColor} stroke="none" /> : null}
        </>
      ) : null}
      {name === 'back' ? <Path d="m15 6-6 6 6 6" /> : null}
      {name === 'forward' ? <Path d="m9 6 6 6-6 6" /> : null}
      {name === 'down' ? <Path d="m6 9 6 6 6-6" /> : null}
      {name === 'up' ? <Path d="M12 19V5M6 11l6-6 6 6" /> : null}
      {name === 'check' ? <Path d="m5 12.5 4.5 4.5L19 7.5" /> : null}
      {name === 'meal' ? (
        <>
          <Path d="M6 3v8a2 2 0 0 0 2 2v8M10 3v8M18 3c-2 2-3 5-3 8h3v10" />
          {active ? <Circle cx={18} cy={6} r={1.2} fill={accentColor} stroke="none" /> : null}
        </>
      ) : null}
      {name === 'water' ? (
        <>
          <Path d="M6 4h12l-1.5 16h-9z" />
          <Line x1={7} y1={13} x2={17} y2={13} stroke={active ? accentColor : color} />
        </>
      ) : null}
      {name === 'sleep' ? <Path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" fill={active ? accentColor : 'none'} fillOpacity={active ? 0.16 : 0} /> : null}
      {name === 'note' ? <Path d="M4 20l1-4L16 5l3 3L8 19z" /> : null}
      {name === 'rest' ? (
        <>
          <Circle cx={12} cy={12} r={8} strokeDasharray="3 3" />
          <Path d="M8.5 12h7" />
        </>
      ) : null}
      {name === 'tiny' ? (
        <>
          <Circle cx={12} cy={12} r={7.5} strokeOpacity={0.45} />
          <Circle cx={12} cy={12} r={2.6} fill={accentColor} stroke="none" />
        </>
      ) : null}
      {name === 'milestone' ? (
        <>
          <Path d="M12 3.5l7 8.5-7 8.5-7-8.5z" />
          <Circle cx={12} cy={12} r={2} fill={accentColor} stroke="none" />
        </>
      ) : null}
      {name === 'ticket' ? (
        <>
          <Path d="M4 8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4z" />
          <Line x1={14} y1={8.5} x2={14} y2={15.5} strokeDasharray="2 2.5" />
        </>
      ) : null}
    </Svg>
  );
}
