/**
 * Chapter "Datenbanken": the applications database, found in Drive, a new
 * record with its cells, one cell changed and the same rows as a board. The
 * pattern for chapters on a typed grid that is edited cell by cell.
 */
import {
  type AgentChapter,
  type AgentScene,
  assert,
  click,
  moveTo,
  type ScriptContext,
  say,
  scene,
  waitFor,
} from '../core/script';
import { byRole, byText } from '../core/target';
import { highlight, recap } from '../fx/steps';
import {
  addRecordSteps,
  databaseChoices,
  GRID,
  onDatabase,
  openDatabaseSteps,
  pickCellSteps,
  recordRow,
  showViewSteps,
  writeCellSteps,
} from './database-steps';

/** The applicants a run adds, one per run, so a repeated run shows a new row. */
const APPLICANTS = [
  'Katharina Moser',
  'Daniel Kainz',
  'Eva Mittermayr',
  'Philipp Gstrein',
  'Nora Zimmermann',
] as const;

/** The rows the seeded table starts with. */
const SEEDED_ROWS = 22;

/** The cells' column names, as either world's table shows them. */
const POSITION = /^(Stelle|Position): /;
const PHASE = /^(Phase|Stage): /;
const RATING = /^(Bewertung|Rating) \(1–5\): /;

function build(context: ScriptContext): AgentScene[] {
  const { t } = context;
  const database = databaseChoices(context).find((entry) =>
    /^(Bewerbungen|Applications)$/.test(entry.name)
  );
  // Without the database (a visitor deleted it) the chapter has nothing to show.
  if (!database) return [];

  const applicant =
    APPLICANTS[Math.max(0, database.rows - SEEDED_ROWS) % APPLICANTS.length] ??
    APPLICANTS[0];
  const position = context.text({
    de: 'UX-Designer:in',
    en: 'UX Designer',
  });
  const received = context.text({ de: 'Eingang', en: 'Received' });
  const screening = 'Screening';
  const row = recordRow(applicant);
  const open = openDatabaseSteps(context, database, {
    listed: say(t('demo.agentDatabasesListed')),
  });
  // The scenes start on the table of all records, whatever view was left open.
  const allRecords = showViewSteps('All records');

  return [
    scene('open', t('demo.agentDatabasesSceneOpen'), [
      say(t('demo.agentDatabasesIntro')),
      ...open,
      ...allRecords,
      moveTo(GRID),
      say(t('demo.agentDatabasesGrid')),
    ]),
    scene('add', t('demo.agentDatabasesSceneAdd'), [
      ...openDatabaseSteps(context, database),
      ...allRecords,
      say(t('demo.agentDatabasesAdd', { name: applicant })),
      ...addRecordSteps(applicant),
      say(t('demo.agentDatabasesFields')),
      ...pickCellSteps(applicant, POSITION, position),
      ...pickCellSteps(applicant, PHASE, received),
      moveTo(row),
      highlight(row),
      recap(
        t('demo.agentDatabasesRecapAdded', {
          name: applicant,
          position,
          phase: received,
        })
      ),
    ]),
    scene('edit', t('demo.agentDatabasesSceneEdit'), [
      ...openDatabaseSteps(context, database),
      ...allRecords,
      say(t('demo.agentDatabasesEdit', { name: applicant })),
      ...pickCellSteps(applicant, PHASE, screening),
      ...writeCellSteps(applicant, RATING, '4'),
      assert({
        target: byRole('button', /^(Bewertung|Rating) \(1–5\): 4/, {
          within: row,
        }),
        message: 'the rating in the new row',
      }),
      highlight(row),
      recap(t('demo.agentDatabasesRecapEdited', { name: applicant })),
      say(t('demo.agentDatabasesSaved')),
    ]),
    scene('view', t('demo.agentDatabasesSceneView'), [
      ...openDatabaseSteps(context, database),
      say(t('demo.agentDatabasesView')),
      ...showViewSteps('Pipeline'),
      assert({
        target: byText(applicant),
        message: `${applicant} on the board`,
        timeoutMs: 15_000,
      }),
      say(t('demo.agentDatabasesBoard', { name: applicant })),
      // Back to the table, where the next run and the other scenes start.
      ...showViewSteps('All records'),
      waitFor({ target: GRID }),
      say(t('demo.agentDatabasesDone')),
    ]),
  ];
}

export const DATABASES_CHAPTER: AgentChapter = {
  id: 'datenbanken',
  titleKey: 'demo.agentChapterDatabasesTitle',
  summaryKey: 'demo.agentChapterDatabasesSummary',
  touch: false,
  names: ['datenbanken', 'databases', 'datenbank', 'database', 'bewerbungen'],
  build,
};
