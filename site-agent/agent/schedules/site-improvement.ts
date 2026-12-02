import { defineSchedule } from 'eve/schedules'

/** Mondays and Thursdays at 2:00 AM Central, when traffic is lowest, so the report is waiting that morning. */
export default defineSchedule({
  cron: '0 2 * * 1,4',
  timezone: 'America/Chicago',
  content: [
    'Run the site improvement pass described in your instructions under "Each run".',
    'This is a scheduled run: nobody is watching, so do not ask questions. Make the reviewable changes you are confident in, and put everything else in the report.',
    'Finish by calling file_run_report exactly once.',
  ].join('\n'),
})
