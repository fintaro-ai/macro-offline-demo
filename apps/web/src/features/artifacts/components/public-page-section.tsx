import { t } from '@app/lib/i18n';
import ArrowSquareOutIcon from '@icon/system/regular/arrow-square-out.svg';
import CopyIcon from '@icon/system/regular/copy.svg';
import GlobeIcon from '@icon/system/regular/globe.svg';
import { Badge, Button, CopyButton, Input } from '@ui';
import { createUniqueId } from 'solid-js';

/**
 * The Share dialog's Public page section: the link to the page that shows the
 * dashboard on its own, who it is for (view only, as the app labels a viewer)
 * and Copy link / Open page. It draws what it is given; the link and what
 * the buttons do come from the share primitive.
 */
export function PublicPageSection(props: {
  url: string;
  onCopy: () => Promise<boolean>;
  onOpen: () => void;
}) {
  const titleId = createUniqueId();
  const inputId = createUniqueId();
  return (
    <section
      class="flex flex-col gap-3 text-sm text-ink"
      aria-labelledby={titleId}
      data-testid="artifact-public-page"
    >
      <div class="flex flex-wrap items-center gap-2">
        <GlobeIcon class="size-4 shrink-0 text-ink-muted" aria-hidden="true" />
        <h3 id={titleId} class="font-medium">
          {t('artifacts.publicPageTitle')}
        </h3>
        <Badge variant="outline" size="xs">
          {t('artifacts.publicPageRole')}
        </Badge>
      </div>
      <p class="text-ink-muted">{t('artifacts.publicPageDescription')}</p>
      <div class="flex flex-col gap-1.5">
        <label for={inputId} class="sr-only">
          {t('artifacts.publicPageLinkLabel')}
        </label>
        <Input
          id={inputId}
          readOnly
          size="md"
          value={props.url}
          class="text-sm text-ink-muted"
          onFocus={(event) => event.currentTarget.select()}
        />
        <p class="text-xs text-ink-muted">{t('artifacts.publicPagePrivacy')}</p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <CopyButton
          variant="secondary"
          onClick={props.onCopy}
          icon={<CopyIcon class="size-4" />}
        >
          {t('artifacts.publicPageCopy')}
        </CopyButton>
        <Button variant="ghost" onClick={props.onOpen}>
          <ArrowSquareOutIcon class="size-4" />
          {t('artifacts.publicPageOpen')}
        </Button>
      </div>
    </section>
  );
}
