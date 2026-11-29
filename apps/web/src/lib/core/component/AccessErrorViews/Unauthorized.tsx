import { useIsAuthenticated } from '@core/auth';
import { useEmail } from '@core/context/user';
import NoAccessGraphic from '@design/empty-state-no-access.svg';
import { EmptyStatePanel } from '@ui';
import { onMount, type ParentProps, Show } from 'solid-js';
import { openLoginModal } from '../TopBar/LoginButton';

/**
 * @description This is the view for when a user tries to access an item that returns a 401 indicating they do not have permission to access it.
 * `noun` names the item when it is not a file, such as an event.
 * `compact` is the mention preview card: title and signed-in line only, so a
 * phone sheet does not stretch to the full-page empty state.
 */
export default function Unauthorized(
  props: ParentProps<{
    noun?: string;
    compact?: boolean;
    /** Name of the item, so a shared link says what it points at. */
    itemName?: string;
  }>
) {
  const currentUserEmail = useEmail();

  const isAuthenticated = useIsAuthenticated();
  onMount(() => {
    if (!isAuthenticated()) {
      openLoginModal();
    }
  });

  const title = () => `You don't have access to this ${props.noun ?? 'file'}`;
  const signedIn = () =>
    currentUserEmail() ? `Signed in as ${currentUserEmail()}` : undefined;
  // Keep the description absent entirely when there is nothing to say, so the
  // panel does not reserve its spacing for an empty paragraph.
  const description = () =>
    props.itemName || currentUserEmail() ? (
      <>
        <Show when={props.itemName}>
          {(name) => (
            <span class="line-clamp-3 block break-words font-medium text-ink">
              {name()}
            </span>
          )}
        </Show>
        <Show when={signedIn()}>
          {(line) => <span class="block">{line()}</span>}
        </Show>
      </>
    ) : undefined;

  return (
    <Show
      when={!props.compact}
      fallback={
        <div
          data-unauthorized-compact
          class="flex flex-col items-center py-6 text-center"
        >
          <h2 class="text-base font-semibold text-ink">{title()}</h2>
          <Show when={signedIn()}>
            {(line) => <p class="mt-3 text-sm/6 text-ink-muted">{line()}</p>}
          </Show>
          {props.children}
        </div>
      }
    >
      <EmptyStatePanel
        centered
        graphic={NoAccessGraphic}
        graphicClass="mb-6"
        title={title()}
        description={description()}
      >
        {props.children}
      </EmptyStatePanel>
    </Show>
  );
}
