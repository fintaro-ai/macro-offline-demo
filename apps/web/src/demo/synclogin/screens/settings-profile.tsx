import { DEMO_MODE } from '@app/demo/mode';
import { DEMO_TOOLS } from '@app/demo/tools';
import {
  SettingsCard,
  SettingsPage,
  SettingsRow,
  SettingsSection,
} from '@app/features/settings/primitives';
import { t } from '@app/lib/i18n';
import { toast } from '@core/component/Toast/Toast';
import { Avatar, Badge, Button, Input } from '@ui';
import { createSignal, Show } from 'solid-js';
import { createStore } from 'solid-js/store';
import { DEMO_PEOPLE, DEMO_TEAM } from '../../seed/world';

/*
 * Settings › Konto › Profil (SyncLogin demo, „Ausweis“). The account's identity
 * as editable fields: first name, last name, company and email, with an initials
 * avatar. Speichern saves the draft (a toast confirms it, nothing is stored),
 * Abbrechen puts the draft back to the saved values. Every value is fictional
 * sample data on .example domains. Demo tools only.
 */

type ProfileFields = {
  firstName: string;
  lastName: string;
  company: string;
  email: string;
};

type ProfileErrors = Partial<Record<keyof ProfileFields, string>>;

/** The world's own viewer, as the request pages name them. */
function viewerProfile(): ProfileFields {
  const viewer = DEMO_PEOPLE[0]!;
  const [firstName = '', ...rest] = viewer.name.split(' ');
  return {
    firstName,
    lastName: rest.join(' '),
    company: DEMO_TEAM.name,
    email: viewer.email,
  };
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** The values as they are saved: surrounding whitespace removed. */
function normalizeProfile(fields: ProfileFields): ProfileFields {
  return {
    firstName: fields.firstName.trim(),
    lastName: fields.lastName.trim(),
    company: fields.company.trim(),
    email: fields.email.trim(),
  };
}

/** Messages for the normalized values that cannot be saved. */
function validateProfile(profile: ProfileFields): ProfileErrors {
  const errors: ProfileErrors = {};
  if (profile.firstName === '') {
    errors.firstName = t('demoSynclogin.firstNameRequired');
  }
  if (profile.lastName === '') {
    errors.lastName = t('demoSynclogin.lastNameRequired');
  }
  if (!EMAIL_PATTERN.test(profile.email)) {
    errors.email = t('demoSynclogin.emailInvalid');
  }
  return errors;
}

function sameProfile(a: ProfileFields, b: ProfileFields): boolean {
  return (
    a.firstName === b.firstName &&
    a.lastName === b.lastName &&
    a.company === b.company &&
    a.email === b.email
  );
}

function initialsOf(profile: ProfileFields): string {
  return `${profile.firstName.charAt(0)}${profile.lastName.charAt(0)}`.toUpperCase();
}

function ProfileField(props: {
  label: string;
  value: string;
  type?: string;
  error?: string;
  onInput: (value: string) => void;
}) {
  return (
    <SettingsRow label={props.label}>
      <div class="flex w-80 max-w-[55cqw] min-w-0 flex-col gap-1">
        <Input
          class="w-full"
          type={props.type ?? 'text'}
          aria-label={props.label}
          aria-invalid={props.error ? 'true' : undefined}
          value={props.value}
          onInput={(event) => props.onInput(event.currentTarget.value)}
        />
        <Show when={props.error}>
          {(message) => (
            <span class="text-sm text-failure-ink">{message()}</span>
          )}
        </Show>
      </div>
    </SettingsRow>
  );
}

function ProfileSection() {
  const [saved, setSaved] = createSignal<ProfileFields>(viewerProfile());
  const [draft, setDraft] = createStore<ProfileFields>(viewerProfile());

  const normalizedDraft = () => normalizeProfile(draft);
  const errors = () => validateProfile(normalizedDraft());
  const isDirty = () => !sameProfile(normalizedDraft(), saved());
  // Any raw edit, including whitespace only, can be reset with Abbrechen.
  const hasRawEdits = () => !sameProfile(draft, saved());
  const canSave = () => isDirty() && Object.keys(errors()).length === 0;

  const fullName = () =>
    t('demoSynclogin.fullName', {
      firstName: saved().firstName,
      lastName: saved().lastName,
    });

  const saveProfile = () => {
    if (!canSave()) return;
    const next = normalizedDraft();
    setSaved(next);
    setDraft({ ...next });
    toast.success(t('demoSynclogin.profileSaved'));
  };

  const discardChanges = () => {
    setDraft({ ...saved() });
  };

  return (
    <SettingsSection title={t('settingsAccount.profile')}>
      <SettingsCard>
        <div class="flex items-center gap-4 px-4 py-4">
          <div class="size-14 shrink-0">
            <Avatar size="fill">
              <Avatar.Fallback>{initialsOf(saved())}</Avatar.Fallback>
            </Avatar>
          </div>
          <div class="flex min-w-0 grow flex-col">
            <span class="truncate text-base font-medium text-ink">
              {fullName()}
            </span>
            <span class="truncate text-sm text-ink-muted">{saved().email}</span>
          </div>
          <Badge variant="secondary" size="xs">
            {t('demoSynclogin.connected')}
          </Badge>
        </div>

        <ProfileField
          label={t('settingsAccount.firstName')}
          value={draft.firstName}
          error={errors().firstName}
          onInput={(value) => setDraft('firstName', value)}
        />
        <ProfileField
          label={t('settingsAccount.lastName')}
          value={draft.lastName}
          error={errors().lastName}
          onInput={(value) => setDraft('lastName', value)}
        />
        <ProfileField
          label={t('demoSynclogin.company')}
          value={draft.company}
          onInput={(value) => setDraft('company', value)}
        />
        <ProfileField
          label={t('settingsAccount.email')}
          type="email"
          value={draft.email}
          error={errors().email}
          onInput={(value) => setDraft('email', value)}
        />

        <div class="flex justify-end gap-2 px-4 py-3">
          <Button
            variant="ghost"
            size="sm"
            disabled={!hasRawEdits()}
            onClick={discardChanges}
          >
            {t('demoSynclogin.cancel')}
          </Button>
          <Button
            variant="primary"
            size="sm"
            disabled={!canSave()}
            onClick={saveProfile}
          >
            {t('demoSynclogin.save')}
          </Button>
        </div>
      </SettingsCard>
    </SettingsSection>
  );
}

/** The profile section's own page, for the screen's route. */
function SettingsProfileContent() {
  return (
    <SettingsPage
      title={t('settingsAccount.title')}
      description={t('demoSynclogin.settingsDescription')}
    >
      <ProfileSection />
    </SettingsPage>
  );
}

/** The profile section alone, for the SyncLogin settings tab. Demo tools only. */
export function SettingsProfileSection() {
  return (
    <Show when={DEMO_MODE && DEMO_TOOLS}>
      <ProfileSection />
    </Show>
  );
}

/** The settings profile screen. Renders nothing outside demo tools. */
export function SettingsProfileScreen() {
  return (
    <Show when={DEMO_MODE && DEMO_TOOLS}>
      <SettingsProfileContent />
    </Show>
  );
}
