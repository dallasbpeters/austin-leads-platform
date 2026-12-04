import { NextResponse } from 'next/server'

import { safeAuth } from '@/lib/auth/session'
import { executeJobberQuery } from '@/lib/jobber/client'
import {
  clearJobberConnection,
  getJobberConnection,
  hasJobberDatabase,
  isJobberConnected,
} from '@/lib/jobber/db'

export const runtime = 'nodejs'

const APP_DISCONNECT_MUTATION = `mutation {
  appDisconnect {
    app { name }
    userErrors { message }
  }
}`

export async function POST() {
  const session = await safeAuth()
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  if (!hasJobberDatabase()) {
    return NextResponse.json({ error: 'Database is not configured' }, { status: 503 })
  }

  /*
   * Jobber requires apps to call appDisconnect when the user disconnects from
   * inside the app, so Jobber's App Marketplace shows the app as disconnected
   * too. Clear our tokens even if that call fails, so the user is never stuck.
   */
  const connection = await getJobberConnection()
  if (isJobberConnected(connection)) {
    try {
      const data = await executeJobberQuery(APP_DISCONNECT_MUTATION)
      const userErrors = data?.appDisconnect?.userErrors || []
      if (userErrors.length) {
        console.error('[jobber/oauth/disconnect] appDisconnect userErrors', userErrors)
      }
    } catch (error) {
      console.error('[jobber/oauth/disconnect] appDisconnect failed', error)
    }
  }

  await clearJobberConnection()
  return NextResponse.json({ ok: true })
}
