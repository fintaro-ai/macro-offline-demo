import { t } from '@app/lib/i18n';
import ShareIcon from '@icon/share.svg';
import { Button } from '@ui';

/**
 * A row's Share action: an icon button that names the artifact it shares,
 * reachable by keyboard (Tab to it, Enter or Space) and kept out of the row's
 * own click, which opens the artifact.
 */
export function ArtifactShareButton(props: {
  name: string;
  onShare: () => void;
}) {
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label={t('artifacts.shareRow', { name: props.name })}
      tooltip={t('artifacts.shareAction')}
      data-testid="artifact-share"
      onClick={(event) => {
        event.stopPropagation();
        props.onShare();
      }}
      onKeyDown={(event) => event.stopPropagation()}
    >
      <ShareIcon class="size-4" />
    </Button>
  );
}
