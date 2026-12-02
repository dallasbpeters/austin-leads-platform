import { defineSchedule } from 'eve/schedules'

/** Thursdays at 6:00 AM Central: a cheap check for regressions between weekly runs. */
export default defineSchedule({
  cron: '0 6 * * 4',
  timezone: 'America/Chicago',
  content: [
    'Run the "Midweek health check" from your instructions.',
    'Do not open pull requests or Sanity drafts on this run. Only file a report if something regressed or broke; otherwise end without filing anything.',
  ].join('\n'),
})
