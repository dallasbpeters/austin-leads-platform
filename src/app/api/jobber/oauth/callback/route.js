import { NextResponse } from 'next/server'

import { safeAuth } from '@/lib/auth/session'
import { exchangeJobberCode } from '@/lib/jobber/auth'
import { executeJobberQuery } from '@/lib/jobber/client'
import { ensureJobberTables, saveJobberAccountInfo } from '@/lib/jobber/db'

export const runtime = 'nodejs'

const STATE_COOKIE = 'jobber_oauth_state'
const SETTINGS_PATH = '/christmas/invoices/settings'

const ACCOUNT_QUERY = `query { account { id name } }`

export async function GET(request) {
  const url = new URL(request.url)

  /*
   * A Connect click in Jobber's App Marketplace lands here directly. The
   * admin may not be signed in yet, so send them to sign-in and back here
   * with the same code instead of failing with a bare 401.
   */
  const session = await safeAuth()
  if (!session?.user) {
    const signIn = new URL('/sign-in', url.origin)
    signIn.searchParams.set('callbackUrl', `${url.pathname}${url.search}`)
    return NextResponse.redirect(signIn)
  }

  const code = url.searchParams.get('code')
  const state = url.searchParams.get('state')
  const expectedState = request.cookies.get(STATE_COOKIE)?.value

  const redirectWith = (params) => {
    const target = new URL(SETTINGS_PATH, url.origin)
    for (const [key, value] of Object.entries(params)) {
      target.searchParams.set(key, value)
    }
    const response = NextResponse.redirect(target)
    response.cookies.delete(STATE_COOKIE)
    return response
  }

  /*
   * Two ways in:
   *  - From our "Connect to Jobber" button: we set a state cookie, so the
   *    returned state must match it.
   *  - From Jobber's App Marketplace: Jobber starts the flow, so there is no
   *    state and no cookie. Accept it only for a signed-in admin (checked above).
   */
  const startedByMarketplace = !state && !expectedState
  const stateIsValid = startedByMarketplace || (state && expectedState && state === expectedState)
  if (!code || !stateIsValid) {
    return redirectWith({ jobber_error: 'Invalid or expired Jobber connection attempt. Try again.' })
  }

  try {
    await ensureJobberTables()
    const redirectUri = `${url.origin}/api/jobber/oauth/callback`
    await exchangeJobberCode({ code, redirectUri })

    const data = await executeJobberQuery(ACCOUNT_QUERY)
    await saveJobberAccountInfo({ jobberAccountId: data?.account?.id, accountName: data?.account?.name })

    return redirectWith({ jobber_connected: '1' })
  } catch (error) {
    console.error('[jobber/oauth/callback] connect failed', error)
    return redirectWith({ jobber_error: error.message || 'Unable to connect Jobber.' })
  }
}
