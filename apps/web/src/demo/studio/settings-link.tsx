// Settings → Appearance's way into the Branding Studio (demo builds only).
import {
  SettingsCard,
  SettingsRow,
  SettingsSection,
} from '@app/features/settings/primitives';
import { t } from '@app/lib/i18n';
import { useNavigate } from '@app/lib/split-router';
import { fireAndForget } from '@core/util/fireAndForget';
import PaletteIcon from '@icon/system/regular/palette.svg';
import { Button } from '@ui';
import { BRANDING_STUDIO_PATH } from './ui/route-path';

export function BrandingStudioSettingsLink() {
  const navigate = useNavigate();
  return (
    <SettingsSection title={t('brandingStudio.settingsLinkTitle')}>
      <SettingsCard>
        <SettingsRow
          label={t('brandingStudio.settingsLinkTitle')}
          description={t('brandingStudio.settingsLinkDescription')}
          stackOnNarrow
        >
          <Button
            size="sm"
            variant="secondary"
            onClick={() =>
              fireAndForget(
                navigate(`/${BRANDING_STUDIO_PATH}`),
                'branding-studio-link'
              )
            }
          >
            <PaletteIcon class="size-4" />
            {t('brandingStudio.openStudio')}
          </Button>
        </SettingsRow>
      </SettingsCard>
    </SettingsSection>
  );
}
