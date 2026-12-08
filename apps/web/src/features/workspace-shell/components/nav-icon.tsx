import BrainIcon from '@icon/system/regular/brain.svg';
import ChatIcon from '@icon/system/regular/chat.svg';
import ClipboardTextIcon from '@icon/system/regular/clipboard-text.svg';
import CrosshairIcon from '@icon/system/regular/crosshair.svg';
import CubeIcon from '@icon/system/regular/cube.svg';
import GaugeIcon from '@icon/system/regular/gauge.svg';
import GearIcon from '@icon/system/regular/gear.svg';
import KeyIcon from '@icon/system/regular/key.svg';
import PulseIcon from '@icon/system/regular/pulse.svg';
import ScreencastIcon from '@icon/system/regular/screencast.svg';
import ShieldCheckIcon from '@icon/system/regular/shield-check.svg';
import SquaresFourIcon from '@icon/system/regular/squares-four.svg';
import StarIcon from '@icon/system/regular/star.svg';
import TreeStructureIcon from '@icon/system/regular/tree-structure.svg';
import UsersIcon from '@icon/system/regular/users.svg';
import WrenchIcon from '@icon/system/regular/wrench.svg';
import { Dynamic } from 'solid-js/web';
import { match } from 'ts-pattern';
import type { NavIcon as NavIconName } from '../core/nav';

function iconFor(name: NavIconName) {
  return match(name)
    .with('gauge', () => GaugeIcon)
    .with('crown', () => StarIcon)
    .with('network', () => TreeStructureIcon)
    .with('shield', () => ShieldCheckIcon)
    .with('settings', () => GearIcon)
    .with('layout', () => SquaresFourIcon)
    .with('message', () => ChatIcon)
    .with('users', () => UsersIcon)
    .with('target', () => CrosshairIcon)
    .with('brain', () => BrainIcon)
    .with('radar', () => PulseIcon)
    .with('monitor', () => ScreencastIcon)
    .with('hammer', () => WrenchIcon)
    .with('key', () => KeyIcon)
    .with('package', () => CubeIcon)
    .with('lieferschein', () => ClipboardTextIcon)
    .exhaustive();
}

/** A navigation glyph, `size` in px. */
export function NavIcon(props: { name: NavIconName; size?: number }) {
  return (
    <Dynamic
      component={iconFor(props.name)}
      aria-hidden="true"
      style={{
        width: `${props.size ?? 17}px`,
        height: `${props.size ?? 17}px`,
      }}
      class="shrink-0"
    />
  );
}
