// The invite and reply as QR codes, encoded here: the value never reaches an
// image URL or a third party. Black on white in both themes so cameras read
// it; the same pattern as `whatsapp-linked/components/connection-code.tsx`.
import { cn } from '@ui';
import { createMemo } from 'solid-js';
import { encode } from 'uqr';

export function LiveQrCode(props: {
  value: string;
  label: string;
  class?: string;
}) {
  const code = createMemo(() => encode(props.value, { ecc: 'L', border: 2 }));
  const path = () =>
    code()
      .data.flatMap((row, y) =>
        row.flatMap((dark, x) => (dark ? [`M${x} ${y}h1v1h-1z`] : []))
      )
      .join('');
  return (
    <svg
      role="img"
      aria-label={props.label}
      viewBox={`0 0 ${code().size} ${code().size}`}
      shape-rendering="crispEdges"
      data-demo-live-qr
      class={cn(
        'size-56 shrink-0 rounded-xl border border-edge-muted mobile:size-50',
        props.class
      )}
    >
      <rect width="100%" height="100%" fill="#fff" />
      <path d={path()} fill="#000" />
    </svg>
  );
}
