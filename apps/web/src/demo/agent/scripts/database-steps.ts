/**
 * The steps that open a database from Drive, add a record, set its cells and
 * switch the view. The chapter "datenbanken" and the command "add database
 * row" share them. The database screens are not translated in the app: their
 * controls are matched in English, which is what both languages show.
 */
import {
  type DatabaseRow,
  DB,
  tableRows,
} from '../../handlers/tasks-projects-databases/databases-model';
import type { FormRow } from '../../handlers/tasks-projects-databases/forms';
import {
  type AgentStep,
  assert,
  type CallContext,
  call,
  click,
  moveTo,
  press,
  type ScriptContext,
  type,
  waitFor,
} from '../core/script';
import { byData, byRole, byText, type TargetSpec } from '../core/target';
import { clearDriveFilterStep, driveFiltered } from './dokument-steps';

/** The databases a visitor finds in Drive, with the table the screen opens first. */
export type DatabaseChoice = {
  id: string;
  name: string;
  /** The rows the first table holds now. */
  rows: number;
};

/** A regular expression source that matches `text` literally. */
export function literal(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Databases made for a form (a survey, a poll) are not listed in Drive. */
function listedDatabases(context: ScriptContext): DatabaseRow[] {
  const forms = new Set(
    context.store
      .table<FormRow>('tpd_forms')
      .list()
      .flatMap((form) => (form.databaseId ? [form.databaseId] : []))
  );
  return DB.databases(context.store).list(
    (database) => !database.trashedAt && !forms.has(database.id)
  );
}

export function databaseChoices(context: ScriptContext): DatabaseChoice[] {
  return listedDatabases(context).map((database) => ({
    id: database.id,
    name: database.name,
    rows: tableRows(context.store, database.tableIds[0] ?? '').length,
  }));
}

/** The steps, left out while `condition` says no; their own conditions still hold. */
export function onlyWhen(
  steps: AgentStep[],
  condition: (screen: CallContext) => boolean
): AgentStep[] {
  return steps.map((step) => ({
    ...step,
    when: (screen: CallContext) =>
      condition(screen) && (step.when?.(screen) ?? true),
  }));
}

/** The database's address: `/drive/shared/database/<id>` when opened from Drive. */
function databaseRoute(database: { id: string }): RegExp {
  return new RegExp(`/database/${literal(database.id)}`);
}

export function onDatabase(
  screen: CallContext,
  database: { id: string }
): boolean {
  return databaseRoute(database).test(screen.route());
}

/** How often the database's row is pressed before the step gives up. */
const OPEN_ATTEMPTS = 6;
/** How long one press may take; a row drawn again never takes it. */
const OPEN_PRESS_MS = 4000;
/** How long the database's page has to show after a press. */
const OPEN_SHOWS_MS = 5000;
/** How often a cell is pressed before its list counts as not opening. */
const CELL_ATTEMPTS = 3;
/** How long a cell's list has to show after a press. */
const LIST_SHOWS_MS = 3000;

/** The grid of the table on screen. */
export const GRID = byRole('grid');

/** The view's New button; named in English in both languages. */
const NEW_RECORD = byRole('button', 'New record');

/** The name cell of a record being written is an editor named "Edit <column>". */
const CELL_EDITOR = byRole('textbox', /^Edit /, { within: GRID });

/** A record's row, found by what its cells say. */
export function recordRow(name: string): TargetSpec {
  return byRole('row', name, { contains: true, nth: 0 });
}

/**
 * Opens a database the way a visitor finds it: Drive, "Shared with me", the
 * database's row. Nothing to do when its page is on screen.
 */
export function openDatabaseSteps(
  context: ScriptContext,
  database: { id: string; name: string },
  narrate: { listed?: AgentStep } = {}
): AgentStep[] {
  const away = (screen: CallContext) => !onDatabase(screen, database);
  // The row shows the name with its kind and owner beside it.
  const entry = byRole('row', new RegExp(`^\\W*${literal(database.name)}`), {
    nth: 0,
  });
  // Pressed on its name: the row's middle can be its location link, which
  // opens the folder instead (how wide the columns are depends on the brand's
  // fonts; with Original Macro the middle is the location cell).
  const name = byText(database.name, { within: entry, nth: 0 });

  return [
    ...onlyWhen(
      [
        // Drive's rail entry; it leads to /drive, not to the area's list path.
        // Also from a filtered Drive (a Type entry of `drive-types`): the
        // entry opens Drive without the filter while that part shows.
        click(byData('sidebar-next-item', 'documents'), {
          label: 'open Drive',
          when: (screen) => screen.route() !== '/drive' || driveFiltered(),
        }),
        waitFor({ route: '/drive', idle: true }),
        clearDriveFilterStep(),
        waitFor({ route: '/drive', idle: true }),
        click(byRole('button', context.t('drive.sharedWithMe')), {
          label: 'open Shared with me',
        }),
        waitFor({ target: entry }),
        ...(narrate.listed ? [narrate.listed] : []),
        // The list is drawn again while it loads: the row found first can be
        // replaced before the press, or the press swallowed. Find it and press again.
        call(
          async (screen) => {
            for (let attempt = 0; attempt < OPEN_ATTEMPTS; attempt += 1) {
              try {
                await screen.perform(
                  click(name, {
                    label: `open ${database.name}`,
                    timeoutMs: OPEN_PRESS_MS,
                  })
                );
                await screen.perform(
                  waitFor({
                    route: databaseRoute(database),
                    timeoutMs: OPEN_SHOWS_MS,
                  })
                );
                return;
              } catch {
                // Try the press again.
              }
            }
          },
          { label: `open ${database.name}`, timeoutMs: 60_000 }
        ),
      ],
      away
    ),
    waitFor({ route: databaseRoute(database), idle: true }),
    waitFor({ target: GRID }),
  ];
}

/** Writes a new record's first cell: New record, the name, Enter. */
export function addRecordSteps(
  name: string,
  narrate: { typing?: AgentStep } = {}
): AgentStep[] {
  return [
    click(NEW_RECORD, { label: 'add a record' }),
    waitFor({ target: CELL_EDITOR }),
    ...(narrate.typing ? [narrate.typing] : []),
    type(name, { target: CELL_EDITOR }),
    press('Enter', { target: CELL_EDITOR }),
    assert({
      target: recordRow(name),
      message: `the new record ${name}`,
      timeoutMs: 15_000,
    }),
    // Enter saves the record and opens the next blank one; leave that open.
    press('Escape', {
      target: CELL_EDITOR,
      when: (screen) => Boolean(screen.find(CELL_EDITOR)),
    }),
    waitFor({ gone: CELL_EDITOR }),
  ];
}

/**
 * Brings a record's row into view first. The table draws rows outside the
 * visible part, and rows while it scrolls, as previews without their cell
 * buttons; a cell only gets its button once its row is in view and the table
 * rests. A record added on a later run sits below the fold.
 */
function revealRowSteps(record: string): AgentStep[] {
  return [moveTo(recordRow(record)), waitFor({ idle: true })];
}

/** Picks an option in a select cell of a record: the cell, then the option. */
export function pickCellSteps(
  record: string,
  column: RegExp,
  option: string
): AgentStep[] {
  const cell = byRole('button', column, {
    within: recordRow(record),
    nth: 0,
  });
  const list = byRole('listbox');
  const choice = byRole('option', option, { within: list });

  const press = click(cell, {
    label: `open ${option}`,
    timeoutMs: OPEN_PRESS_MS,
  });
  const opened = waitFor({ target: list, timeoutMs: LIST_SHOWS_MS });

  return [
    // A row that turns from preview to live while it is pressed draws its
    // cell again and drops the press: the list does not open. Bring the row
    // into view again and press again.
    call(
      async (screen) => {
        for (let attempt = 1; ; attempt += 1) {
          try {
            for (const step of revealRowSteps(record)) {
              await screen.perform(step);
            }
            await screen.perform(press);
            await screen.perform(opened);
            return;
          } catch (error) {
            if (attempt >= CELL_ATTEMPTS) throw error;
          }
        }
      },
      { label: `open ${option}`, timeoutMs: 45_000 }
    ),
    click(choice, { label: `pick ${option}` }),
    waitFor({ gone: list }),
  ];
}

/** Types into a number or text cell of a record: the cell, the text, Enter. */
export function writeCellSteps(
  record: string,
  column: RegExp,
  text: string
): AgentStep[] {
  const cell = byRole('button', column, {
    within: recordRow(record),
    nth: 0,
  });

  return [
    ...revealRowSteps(record),
    click(cell, { label: `edit ${text}` }),
    type(text, { clear: true }),
    press('Enter'),
  ];
}

/** Switches the table to one of its views, by the view's name. */
export function showViewSteps(view: string | RegExp): AgentStep[] {
  const button = byRole('button', view, { nth: 0 });
  return [
    click(button, {
      label: 'switch the view',
      when: (screen) =>
        screen.find(button)?.getAttribute('aria-pressed') !== 'true',
    }),
    waitFor({ idle: true }),
    moveTo(button),
  ];
}
