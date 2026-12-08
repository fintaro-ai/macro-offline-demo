import { DEMO_MODE } from '@app/demo/mode';
import { DEMO_TOOLS } from '@app/demo/tools';
import { t } from '@app/lib/i18n';
import BuildingsIcon from '@icon/system/regular/buildings.svg';
import { Avatar, Button, RadioGroup } from '@ui';
import { createSignal, For, Show } from 'solid-js';
import { DEMO_TEAM } from '../../seed/world';

/**
 * A company the person can sign in through. Names and domains are invented.
 * The name is a getter so `t()` runs where the label renders, not at load.
 */
export type SampleCompany = {
  key: string;
  name: () => string;
  domain: string;
};

/** The companies the SyncLogin company step offers. None is picked by default. */
const SAMPLE_COMPANIES: SampleCompany[] = [
  {
    key: DEMO_TEAM.key,
    name: () => t('demoSynclogin.companyAlpenblick'),
    domain: DEMO_TEAM.domain,
  },
  {
    key: 'beispiel-logistik',
    name: () => t('demoSynclogin.companyBeispielLogistik'),
    domain: 'beispiel-logistik.example',
  },
  {
    key: 'muster-stadtwerke',
    name: () => t('demoSynclogin.companyMusterStadtwerke'),
    domain: 'muster-stadtwerke.example',
  },
];

/** The actions the company step hands back to the sign-in card. */
export type LoginCompanyProps = {
  /** The person continues with the chosen company's sign-in. */
  onDone: (company: SampleCompany) => void;
  /** Back to the previous step. "Andere Adresse verwenden" goes back too. */
  onBack: () => void;
};

/** A square company tile: the initial of the name, or the company glyph before a choice. */
function CompanyTile(props: { name?: string; class?: string }) {
  return (
    <Avatar size="lg" shape="square" class={props.class}>
      <Avatar.Fallback>
        {props.name ? props.name.charAt(0) : <BuildingsIcon class="size-5" />}
      </Avatar.Fallback>
    </Avatar>
  );
}

/**
 * Firma waehlen: the company step of SyncLogin's sign-in in Macro's sign-in
 * card. The person picks their company from a list of radio cards; Weiter
 * stays disabled until a company is chosen, then continues with it. Demo
 * tools only.
 */
export function LoginCompany(props: LoginCompanyProps) {
  if (!DEMO_MODE || !DEMO_TOOLS) return null;

  // '' matches no item, so nothing is checked until the person chooses.
  const [companyKey, setCompanyKey] = createSignal('');
  const selected = () =>
    SAMPLE_COMPANIES.find((company) => company.key === companyKey());

  return (
    <div class="flex flex-col">
      <div class="flex flex-col items-center text-center">
        <CompanyTile name={selected()?.name()} />
        <p class="mt-4 text-lg font-medium text-ink">
          {t('demoSynclogin.companyTitle')}
        </p>
        <Show
          when={selected()}
          fallback={
            <p class="mt-1 text-sm text-ink-muted text-balance">
              {t('demoSynclogin.companyPick')}
            </p>
          }
        >
          {(company) => (
            <p class="mt-1 text-sm text-ink-muted text-balance">
              {t('demoSynclogin.companyBody', { domain: company().domain })}
            </p>
          )}
        </Show>
      </div>
      <RadioGroup
        variant="cards"
        aria-label={t('demoSynclogin.companyListLabel')}
        value={companyKey()}
        onChange={(value) => setCompanyKey(value)}
        class="mt-6"
      >
        <For each={SAMPLE_COMPANIES}>
          {(company) => (
            <RadioGroup.Item value={company.key}>
              <div class="flex min-w-0 items-center gap-3">
                <RadioGroup.ItemControl />
                <CompanyTile name={company.name()} class="shrink-0" />
                <div class="flex min-w-0 flex-col">
                  <RadioGroup.ItemLabel>{company.name()}</RadioGroup.ItemLabel>
                  <RadioGroup.ItemDescription>
                    {company.domain}
                  </RadioGroup.ItemDescription>
                </div>
              </div>
            </RadioGroup.Item>
          )}
        </For>
      </RadioGroup>
      <Button
        variant="primary"
        size="lg"
        fullWidth
        class="mt-6"
        disabled={!selected()}
        onClick={() => {
          const company = selected();
          if (company) props.onDone(company);
        }}
      >
        <Show when={selected()} fallback={t('demoSynclogin.companyNext')}>
          {(company) =>
            t('demoSynclogin.companyContinue', { company: company().name() })
          }
        </Show>
      </Button>
      <Button
        variant="secondary"
        size="lg"
        fullWidth
        class="mt-3"
        onClick={() => props.onBack()}
      >
        {t('demoSynclogin.companyOtherAddress')}
      </Button>
      <Button
        variant="ghost"
        class="mx-auto mt-5"
        onClick={() => props.onBack()}
      >
        {t('demoSynclogin.back')}
      </Button>
    </div>
  );
}
