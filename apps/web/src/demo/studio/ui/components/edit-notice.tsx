import { t } from '@app/lib/i18n';
import { Button } from '@ui';
import { Match, Switch } from 'solid-js';
import { duplicateKit } from '../actions';
import { useStudioUi } from '../context';
import { StudioNotice } from './studio-page';

/** The product's own name, which the studio must not rebrand. */
export const PRODUCT_NAME = 'Macro';

/**
 * Above editing sections: Original Macro cannot be edited (duplicate it
 * first), and an edited preset can be reset to the bundled version.
 */
export function EditNotice() {
  const ui = useStudioUi();
  return (
    <Switch>
      <Match when={!ui.editable()}>
        <StudioNotice
          action={
            <Button
              size="sm"
              variant="primary"
              onClick={() => duplicateKit(ui, ui.kit())}
            >
              {t('brandingStudio.duplicateToEdit')}
            </Button>
          }
        >
          <span data-brand-keep>
            {t('brandingStudio.originalNotice', { macro: PRODUCT_NAME })}
          </span>
        </StudioNotice>
      </Match>
      <Match when={ui.studio.isEdited(ui.kit().id)}>
        <StudioNotice
          action={
            <Button
              size="sm"
              variant="secondary"
              aria-label={t('brandingStudio.resetBrand', {
                name: ui.kit().name,
              })}
              onClick={() => {
                ui.discardDraft();
                ui.studio.reset(ui.kit().id);
              }}
            >
              {t('brandingStudio.reset')}
            </Button>
          }
        >
          {t('brandingStudio.presetEditedNotice')}
        </StudioNotice>
      </Match>
    </Switch>
  );
}
