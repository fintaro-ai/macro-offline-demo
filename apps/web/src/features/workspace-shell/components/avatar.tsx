import { initials } from '../core/nav';
import { Kugel } from './kugel';

/** A person's initials on their colour. */
export function Avatar(props: { name: string; farbe?: string; size?: number }) {
  const size = () => props.size ?? 36;
  return (
    <span
      aria-hidden="true"
      class="inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-[#fff]"
      style={{
        width: `${size()}px`,
        height: `${size()}px`,
        background: props.farbe || 'var(--ws-slate)',
        'font-size': `${size() * 0.38}px`,
      }}
    >
      {initials(props.name)}
    </span>
  );
}

/** An agent: the sphere, working visibly while active. */
export function AgentAvatar(props: { aktiv?: boolean; size?: number }) {
  return (
    <Kugel
      size={props.size ?? 36}
      zustand={props.aktiv ? 'arbeitet' : 'ruhe'}
      schein={false}
    />
  );
}
