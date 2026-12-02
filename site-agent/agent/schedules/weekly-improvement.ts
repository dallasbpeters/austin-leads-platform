import { defineSchedule } from 'eve/schedules'

/** Mondays at 6:00 AM Central, so the report is waiting when the week starts. */
export default defineSchedule({
  cron: '0 6 * * 1',
  timezone: 'America/Chicago',
  content: [
    'Run the weekly site improvement pass described in your instructions under "Weekly run".',
    'Today is a scheduled run: nobody is watching, so do not ask questions. Make the reviewable changes you are confident in, and put everything else in the report.',
    'Finish by calling file_run_report exactly once.',
  ].join('\n'),
})
