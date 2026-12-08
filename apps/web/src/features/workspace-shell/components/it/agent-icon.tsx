import BrainIcon from '@icon/system/regular/brain.svg';
import ChatCircleIcon from '@icon/system/regular/chat-circle.svg';
import DatabaseIcon from '@icon/system/regular/database.svg';
import GaugeIcon from '@icon/system/regular/gauge.svg';
import HeartIcon from '@icon/system/regular/heart.svg';
import RobotIcon from '@icon/system/regular/robot.svg';
import WrenchIcon from '@icon/system/regular/wrench.svg';
import CrownIcon from '@phosphor-icons/core/assets/regular/crown.svg?component-solid';
import PackageIcon from '@phosphor-icons/core/assets/regular/package.svg?component-solid';
import TargetIcon from '@phosphor-icons/core/assets/regular/target.svg?component-solid';
import type { Component, JSX } from 'solid-js';
import { Dynamic } from 'solid-js/web';

type IconComponent = Component<JSX.SvgSVGAttributes<SVGSVGElement>>;

/** The digital team's agent icons (the original's lucide names). */
const ICONS: Record<string, IconComponent> = {
  crown: CrownIcon,
  target: TargetIcon,
  'message-square': ChatCircleIcon,
  database: DatabaseIcon,
  radar: GaugeIcon,
  brain: BrainIcon,
  heart: HeartIcon,
  package: PackageIcon,
  hammer: WrenchIcon,
  bot: RobotIcon,
};

/** An agent's icon by its id; a robot for any other. */
export function AgentIcon(props: { icon?: string | null; size?: number }) {
  const icon = () => (props.icon && ICONS[props.icon]) || RobotIcon;
  const size = () => `${props.size ?? 18}px`;
  return (
    <Dynamic
      component={icon()}
      style={{ width: size(), height: size() }}
      aria-hidden="true"
    />
  );
}

export { CrownIcon, PackageIcon };
