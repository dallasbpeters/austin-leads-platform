import { defineSchedule } from 'eve/schedules'

/** Every night at 2:00 AM Central, when traffic is lowest, so the report is waiting each morning. */
export default defineSchedule({
  cron: '0 2 * * *',
  timezone: 'America/Chicago',
  content: [
    'Run the nightly site improvement pass described in your instructions under "Nightly run".',
    'This is a scheduled run: nobody is watching, so do not ask questions. Make the reviewable changes you are confident in, and put everything else in the report.',
    'Finish by calling file_run_report exactly once, unless the instructions say a quiet night needs no report.',
  ].join('\n'),
})
