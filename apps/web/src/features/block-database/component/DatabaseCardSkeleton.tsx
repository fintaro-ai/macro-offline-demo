import { ListSkeleton } from '@app/components/view-shell/ListSkeleton';
import { TableSkeleton } from '../../database/components/database-load-state';

/** The records area of an embedded database, at the height it loads into. */
export function DatabaseGridSkeleton() {
  return (
    <div class="flex min-h-0 flex-col rounded-lg border border-edge-frame">
      <TableSkeleton />
    </div>
  );
}

/**
 * An embedded database before its code loads, drawn like `DocumentDatabase`'s
 * header so the document does not move when it arrives.
 */
export function DatabaseCardSkeleton(props: { name: string }) {
  return (
    <div
      role="region"
      aria-label={`Database: ${props.name}`}
      class="my-2 overflow-hidden"
    >
      <div class="flex min-h-10 min-w-0 items-center gap-2 py-1">
        <ListSkeleton.Bar class="size-4 shrink-0 rounded" />
        <span class="min-w-0 flex-1 truncate text-sm font-semibold">
          {props.name}
        </span>
      </div>
      <DatabaseGridSkeleton />
    </div>
  );
}
