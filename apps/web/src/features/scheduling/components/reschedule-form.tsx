import {
  defaultGuestTimeZone,
  guestHourCycle,
} from '@app/demo/booking/guest-defaults';
import { formatLocale, t } from '@app/lib/i18n';
import { fireAndForget } from '@core/util/fireAndForget';
import { Button, DatePicker } from '@ui';
import { createSignal, Show } from 'solid-js';
import { RescheduleRefusedError } from '../core/booking-error';
import { Field, SelectInput, TimeZoneInput } from './fields';

export function RescheduleForm(props: {
  load: (
    date: string,
    timeZone: string
  ) => Promise<{ startsAt: string; endsAt: string }[]>;
  submit: (startsAt: string) => Promise<void>;
  onCancel: () => void;
}) {
  const [zone, setZone] = createSignal(defaultGuestTimeZone());
  const [date, setDate] = createSignal('');
  const [slots, setSlots] = createSignal<
    { startsAt: string; endsAt: string }[]
  >([]);
  const [selected, setSelected] = createSignal('');
  const [loading, setLoading] = createSignal(false);
  const [saving, setSaving] = createSignal(false);
  const [error, setError] = createSignal('');
  let request = 0;
  const load = async (value: string) => {
    const current = ++request;
    setDate(value);
    setSlots([]);
    setSelected('');
    setError('');
    if (!value) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const times = await props.load(value, zone());
      if (current === request) {
        setSlots(times);
        setSelected(times[0]?.startsAt ?? '');
      }
    } catch {
      if (current === request) setError(t('schedulingGuest.loadTimesError'));
    } finally {
      if (current === request) setLoading(false);
    }
  };
  const save = async (e: SubmitEvent) => {
    e.preventDefault();
    if (!date() || !selected() || saving() || loading()) return;
    setError('');
    setSaving(true);
    try {
      await props.submit(selected());
    } catch (error) {
      setError(
        error instanceof RescheduleRefusedError
          ? t('schedulingGuest.rescheduleRefused')
          : t('schedulingGuest.rescheduleError')
      );
    } finally {
      setSaving(false);
    }
  };
  return (
    <form
      class="mt-6 flex flex-col gap-4 border-t border-edge-muted pt-5"
      onSubmit={(e) => fireAndForget(save(e), 'scheduling')}
    >
      <h2 class="font-semibold">{t('schedulingGuest.chooseNewTime')}</h2>
      <Field label={t('schedulingGuest.yourTimeZone')}>
        <TimeZoneInput
          value={zone()}
          disabled={saving()}
          onChange={(value) => {
            request++;
            setZone(value);
            setDate('');
            setSlots([]);
            setSelected('');
            setLoading(false);
            setError('');
          }}
        />
      </Field>
      <Field label={t('schedulingGuest.date')}>
        <DatePicker
          aria-label={t('schedulingGuest.date')}
          disabled={saving()}
          required
          value={date()}
          onChange={(value) => fireAndForget(load(value), 'scheduling')}
        />
      </Field>
      <Show
        when={!loading()}
        fallback={
          <p role="status" class="text-sm text-ink-muted">
            {t('schedulingGuest.checkingAvailability')}
          </p>
        }
      >
        <Show
          when={slots().length}
          fallback={
            <Show when={date()}>
              <p class="text-sm text-ink-muted">
                {t('schedulingGuest.noTimesOnDate')}
              </p>
            </Show>
          }
        >
          <Field label={t('schedulingGuest.time')}>
            <SelectInput
              label={t('schedulingGuest.time')}
              disabled={saving()}
              value={selected()}
              onChange={setSelected}
              options={slots().map((s) => ({
                value: s.startsAt,
                label: new Date(s.startsAt).toLocaleTimeString(formatLocale(), {
                  timeZone: zone(),
                  hour: 'numeric',
                  minute: '2-digit',
                  ...guestHourCycle(),
                }),
              }))}
            />
          </Field>
        </Show>
      </Show>
      <Show when={error()}>
        <p role="alert" class="text-sm text-failure">
          {error()}
        </p>
      </Show>
      <div class="flex gap-2">
        <Button
          variant="primary"
          type="submit"
          disabled={!selected() || saving() || loading()}
        >
          {saving()
            ? t('schedulingGuest.rescheduling')
            : t('schedulingGuest.confirmNewTime')}
        </Button>
        <Button variant="ghost" disabled={saving()} onClick={props.onCancel}>
          {t('schedulingGuest.keepCurrentTime')}
        </Button>
      </div>
    </form>
  );
}
