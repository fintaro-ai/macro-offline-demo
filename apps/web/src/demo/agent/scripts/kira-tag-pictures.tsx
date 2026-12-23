// The pictures on the cards of the KIRA day (`kira-tag.ts`): what an act is
// about, at a glance, before the figure shows it in the app.
import ArrowRightIcon from '@icon/system/regular/arrow-right.svg';
import ChatIcon from '@icon/system/regular/chat-circle-text.svg';
import CheckSquareIcon from '@icon/system/regular/check-square.svg';
import EnvelopeIcon from '@icon/system/regular/envelope-simple.svg';
import FileIcon from '@icon/system/regular/file-text.svg';
import ListIcon from '@icon/system/regular/list-checks.svg';
import PencilIcon from '@icon/system/regular/pencil-simple-line.svg';
import PhoneIcon from '@icon/system/regular/phone-call.svg';
import StoreIcon from '@phosphor/storefront.svg';
import { cn } from '@ui';
import { For, type JSX } from 'solid-js';
import type { Localized } from '../show/define';
import {
  Picture,
  Piece,
  Scribble,
  Sheet,
  SheetHead,
  Tag,
  Tick,
  Tile,
  Way,
} from '../show/pictures/pieces';

type Text = (choice: Localized) => string;

function Row(props: { children: JSX.Element }) {
  return <div class="demo-pic-row">{props.children}</div>;
}

/** The whole day, stop by stop. */
export function dayPicture(text: Text) {
  const stops = [
    { icon: EnvelopeIcon, label: { de: 'Mail', en: 'Mail' } },
    { icon: ChatIcon, label: { de: 'Kanal', en: 'Channel' } },
    { icon: CheckSquareIcon, label: { de: 'Freigabe', en: 'Approval' } },
    { icon: PhoneIcon, label: { de: 'Anruf', en: 'Call' } },
    { icon: FileIcon, label: { de: 'Anleitung', en: 'Guide' } },
    { icon: ListIcon, label: { de: 'Start', en: 'Start' } },
  ];
  return (
    <Picture class="gap-[1.15em]!">
      <For each={stops}>
        {({ icon, label }, at) => (
          <Tile
            at={2 + at()}
            icon={icon}
            tone={at() === 0 ? 'light' : 'plain'}
            label={text(label)}
          />
        )}
      </For>
    </Picture>
  );
}

/** One mail with three questions, and what becomes of each. */
export function questionsPicture(text: Text) {
  const questions = [
    {
      question: { de: 'Zugang?', en: 'Access?' },
      answer: { de: 'Kira', en: 'Kira' },
      tone: 'light',
    },
    {
      question: { de: 'Tablets?', en: 'Tablets?' },
      answer: { de: 'Technik', en: 'Technical' },
      tone: 'quiet',
    },
    {
      question: { de: 'Start mit drei?', en: 'Start with three?' },
      answer: { de: 'Du', en: 'You' },
      tone: 'done',
    },
  ] as const;
  return (
    <Picture>
      <Sheet at={0} enter="left" class="w-[24em]">
        <SheetHead icon={EnvelopeIcon}>
          {text({ de: 'Drei Fragen', en: 'Three questions' })}
        </SheetHead>
        <For each={questions}>
          {({ question, answer, tone }, at) => (
            <Row>
              <span class="demo-pic-number">{at() + 1}</span>
              <span>{text(question)}</span>
              <Tag at={2 + at()} tone={tone}>
                {text(answer)}
              </Tag>
            </Row>
          )}
        </For>
      </Sheet>
    </Picture>
  );
}

/** A question in the channel becomes a task. */
export function passOnPicture(text: Text) {
  return (
    <Picture>
      <Sheet at={0} enter="left" class="w-[13em]">
        <SheetHead icon={ChatIcon}>
          {text({ de: 'Kundenkanal', en: 'Customer channel' })}
        </SheetHead>
        <span>
          <span class="demo-pic-mark">
            {text({ de: '@Technik', en: '@Technical' })}
          </span>{' '}
          {text({ de: 'Läuft das am Tablet?', en: 'Does it run on tablets?' })}
        </span>
      </Sheet>
      <Way at={2} />
      <Sheet at={3} enter="right" class="w-[14em]">
        <SheetHead icon={CheckSquareIcon}>
          {text({ de: 'Aufgabe', en: 'Task' })}
        </SheetHead>
        <Row>
          <span>{text({ de: 'Was', en: 'What' })}</span>
          <Tag at={4} tone="quiet">
            {text({ de: 'Tablet-Frage', en: 'Tablet question' })}
          </Tag>
        </Row>
        <Row>
          <span>{text({ de: 'Wer', en: 'Who' })}</span>
          <Tag at={5} tone="quiet">
            {text({ de: 'Technik', en: 'Technical' })}
          </Tag>
        </Row>
        <Row>
          <span>{text({ de: 'Bis', en: 'By' })}</span>
          <Tag at={6}>14:00</Tag>
        </Row>
      </Sheet>
    </Picture>
  );
}

const BRANCHES = Array.from({ length: 8 }, (_, at) => at);
const FIRST_BRANCHES = 3;

/** Three branches instead of eight: one decision. */
export function decisionPicture(text: Text) {
  return (
    <Picture class="flex-col items-start! gap-[1.1em]!">
      <div class="flex gap-[0.55em]">
        <For each={BRANCHES}>
          {(at) => (
            <Tile
              at={at * 0.5}
              icon={StoreIcon}
              tone={at < FIRST_BRANCHES ? 'light' : 'plain'}
              class={cn(at >= FIRST_BRANCHES && 'demo-pic-later')}
            />
          )}
        </For>
      </div>
      <div class="flex items-center gap-[0.8em]">
        <Tag at={5}>{text({ de: 'Zuerst drei', en: 'Three first' })}</Tag>
        <Way at={6} />
        <Tag at={7} tone="done">
          <Tick at={8} />
          {text({ de: 'Du gibst frei', en: 'You approve' })}
        </Tag>
      </div>
    </Picture>
  );
}

/** What a call needs before, and leaves after. */
export function callPicture(text: Text) {
  return (
    <Picture>
      <Sheet at={0} enter="left" class="w-[12em]">
        <SheetHead icon={ListIcon}>
          {text({ de: 'Davor', en: 'Before' })}
        </SheetHead>
        <span>{text({ de: 'Ausgemacht', en: 'Agreed' })}</span>
        <span>{text({ de: 'Offen', en: 'Open' })}</span>
        <span>{text({ de: 'Noch fragen', en: 'Still to ask' })}</span>
      </Sheet>
      <Tile
        at={3}
        icon={PhoneIcon}
        tone="light"
        class="demo-pic-ring text-[1.15em]!"
      />
      <Sheet at={5} enter="right" class="w-[13em]">
        <SheetHead icon={PencilIcon}>
          {text({ de: 'Danach', en: 'After' })}
        </SheetHead>
        <span>{text({ de: 'Zwei Sätze', en: 'Two sentences' })}</span>
        <For each={[0, 1, 2]}>
          {(at) => (
            <Row>
              <ArrowRightIcon class="size-[1em] shrink-0" />
              <Scribble width={0.62 - at * 0.1} />
            </Row>
          )}
        </For>
      </Sheet>
    </Picture>
  );
}

/** Two notes that do not match, and one decision. */
export function commentPicture(text: Text) {
  return (
    <Picture>
      <Sheet at={0} enter="left" class="w-[17em]">
        <SheetHead icon={FileIcon}>
          {text({
            de: 'Kaffeemühle reinigen',
            en: 'Cleaning the coffee grinder',
          })}
        </SheetHead>
        <Scribble width={0.9} />
        <span>
          <span class="demo-pic-mark">
            {text({ de: 'einmal pro Woche', en: 'once a week' })}
          </span>
        </span>
        <Scribble width={0.72} />
        <Scribble width={0.84} />
      </Sheet>
      <Sheet at={3} enter="right" class="-ml-[3em] w-[13em]">
        <SheetHead icon={PhoneIcon}>
          {text({ de: 'Im Anruf', en: 'On the call' })}
        </SheetHead>
        <span>{text({ de: 'jeden Abend', en: 'every evening' })}</span>
        <Row>
          <Tag at={5} tone="done">
            <Tick at={6} />
            {text({ de: 'Du sagst, was gilt', en: 'You decide' })}
          </Tag>
        </Row>
      </Sheet>
    </Picture>
  );
}

/** Five points, and which of them are done before the act ticks the next. */
export function startPicture(text: Text) {
  const points = [
    { label: { de: 'Was Kira darf', en: 'What Kira may do' }, done: true },
    { label: { de: 'Kaffeemühle', en: 'Coffee grinder' }, done: true },
    { label: { de: 'Filialliste', en: 'Branch list' }, done: false },
    { label: { de: 'Tablets', en: 'Tablets' }, done: false },
    { label: { de: 'Ansprechperson', en: 'Contact' }, done: false },
  ];
  const ready = points.filter(({ done }) => done);
  return (
    <Picture>
      <Sheet at={0} enter="left" class="w-[17em]">
        <SheetHead icon={ListIcon}>
          {text({
            de: 'Start in drei Filialen',
            en: 'Start in three branches',
          })}
        </SheetHead>
        <For each={points}>
          {({ label, done }, at) => (
            <Row>
              {done ? (
                <Tick at={2 + at() * 1.4} />
              ) : (
                <span class="demo-pic-box" />
              )}
              <span class="grow">{text(label)}</span>
            </Row>
          )}
        </For>
      </Sheet>
      <Piece at={6} enter="pop" class="demo-pic-count">
        <span>{ready.length}</span>
        <span class="opacity-50">/{points.length}</span>
      </Piece>
    </Picture>
  );
}

/** The three questions, all answered. */
export function answeredPicture(text: Text) {
  const answers = [
    { de: 'Zugang', en: 'Access' },
    { de: 'Tablets', en: 'Tablets' },
    { de: 'Start mit drei Filialen', en: 'Three branches first' },
  ];
  return (
    <Picture class="flex-wrap gap-[0.7em]!">
      <For each={answers}>
        {(answer, at) => (
          <Tag at={at() * 1.5} tone="quiet" class="text-[1.1em]">
            <Tick at={1 + at() * 1.5} />
            {text(answer)}
          </Tag>
        )}
      </For>
    </Picture>
  );
}
