import { fireAndForget } from '@core/util/fireAndForget';
import { switchDemoLocale } from '../../lifecycle';
import { updateDemoMeta } from '../../store/meta';
import { DEMO_TOOLS } from '../../tools';
import { isOriginalKit } from './app-theme';
import { pickedKitLanguageOfferDue } from './brand-defaults';
import type { BrandKit } from './types';

const OFFER_MS = 12_000;

let offered = false;

/**
 * Someone picked `kit` (`brand-defaults.ts`): a branded demo opens in
 * German, so a visitor who never chose a language and is outside the German
 * world is asked once per page. Switching saves the studio first, records
 * German as chosen (as `?demo-locale=de` does) and reloads into the German
 * world; keeping records the current language, so no later boot switches.
 * Not asked outright: a reload would end a live agent run or the booking
 * simulator's kit swap.
 */
export async function offerPickedKitLanguage(
  kit: BrandKit,
  save: () => Promise<void>
): Promise<void> {
  if (!DEMO_TOOLS || offered) return;
  if (!pickedKitLanguageOfferDue(isOriginalKit(kit))) return;
  offered = true;
  const [{ toast }, { interfaceLanguage, t }] = await Promise.all([
    import('@core/component/Toast/Toast'),
    import('@app/lib/i18n'),
  ]);
  const switchToGerman = async () => {
    await save();
    updateDemoMeta({ language: 'de' });
    await switchDemoLocale('de', 'de');
  };
  let id: number | undefined;
  const close = () => {
    if (id !== undefined) toast.dismiss(id);
  };
  id = toast.success(t('brandingStudio.brandLanguageOffer'), {
    subtext: t('brandingStudio.brandLanguageOfferHint'),
    duration: OFFER_MS,
    actions: [
      {
        label: t('brandingStudio.brandLanguageSwitch'),
        variant: 'primary',
        onClick: () => {
          close();
          fireAndForget(switchToGerman(), 'branding-language-switch');
        },
      },
      {
        label: t('brandingStudio.brandLanguageKeep'),
        variant: 'secondary',
        onClick: () => {
          close();
          updateDemoMeta({ language: interfaceLanguage() });
        },
      },
    ],
  });
}

/** Tests: ask again on the next pick. */
export function resetPickedKitLanguageOffer(): void {
  offered = false;
}
