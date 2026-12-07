import { guestHourCycle } from '@app/demo/booking/guest-defaults';
import { downloadFile } from '@app/lib/filesystem/download';
import { formatLocale, t } from '@app/lib/i18n';
import { writeClipboardData } from '@core/util/dataTransfer';
import { fireAndForget } from '@core/util/fireAndForget';
import CalendarPlus from '@icon/system/regular/calendar-plus.svg';
import Copy from '@icon/system/regular/copy.svg';
import { Button, CopyButton } from '@ui';
import { bookingIcs } from '../core/booking-slots';
import type { Booking } from '../core/types';

function slugForFile(title: string): string {
  const slug = title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);
  return slug || 'booking';
}

/** The booking as plain text, for pasting into a note or a message. */
function bookingSummaryText(booking: Booking): string {
  const when = new Intl.DateTimeFormat(formatLocale(), {
    dateStyle: 'full',
    timeStyle: 'short',
    timeZone: booking.timeZone,
    ...guestHourCycle(),
  }).format(new Date(booking.startsAt));
  return [
    booking.title,
    `${when} (${booking.timeZone.replaceAll('_', ' ')})`,
    booking.location,
  ]
    .filter(Boolean)
    .join('\n');
}

/**
 * Puts a booking into the guest's own calendar: an .ics file every calendar
 * app opens, and the details as text. Part of `enableBookingQuickWins`.
 */
export function BookingAddToCalendar(props: { booking: Booking }) {
  const download = async () => {
    const ics = bookingIcs({
      id: props.booking.id,
      title: props.booking.title,
      startsAt: props.booking.startsAt,
      endsAt: props.booking.endsAt,
      location: props.booking.location,
    });
    await downloadFile(
      new Blob([ics], { type: 'text/calendar;charset=utf-8' }),
      `${slugForFile(props.booking.title)}.ics`
    );
  };
  return (
    <div class="mt-5 flex flex-wrap gap-2">
      <Button
        variant="primary"
        onClick={() => fireAndForget(download(), 'scheduling')}
      >
        <CalendarPlus class="size-4" />
        {t('bookingUx.addToCalendar')}
      </Button>
      <CopyButton
        variant="secondary"
        icon={<Copy class="size-4" />}
        onClick={() =>
          writeClipboardData({
            'text/plain': bookingSummaryText(props.booking),
          })
        }
      >
        {t('bookingUx.copyDetails')}
      </CopyButton>
    </div>
  );
}
