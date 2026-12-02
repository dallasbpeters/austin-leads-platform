import { defineHook } from 'eve/hooks'
import { isScheduleAuth } from 'eve/schedules'

/** A scheduled run has nobody to reply to, so retire it as soon as its turn settles. */
export default defineHook({
  events: {
    'turn.settled'(event, ctx) {
      if (!isScheduleAuth(ctx.session.auth.current)) return
      ctx.end(event.data.outcome === 'completed' ? 'Scheduled run finished.' : `Scheduled run ended: ${event.data.outcome}.`)
    },
  },
})
