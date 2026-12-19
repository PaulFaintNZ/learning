// POST /api/password-reset  →  emails a set-password link. No sign-in needed.
//
// Body: { email }
//
// Always answers the same way, whether or not the address has an account, so
// the endpoint cannot be used to find out who works here. An address gets at
// most three reset emails an hour.

import { appUrl, readBody, serviceClient } from './_auth'
import { brandedHtml, sendMail } from './_mail'
import { json, type NetlifyHandler } from './_types'

const MAX_PER_HOUR = 3

export const handler: NetlifyHandler = async (event) => {
  if (event.httpMethod !== 'POST') return json(405, { error: 'POST only.' })

  const email = String(readBody(event).email ?? '').trim().toLowerCase()
  const done = json(200, { ok: true })
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return done

  const site = appUrl(event)
  if (!site) return json(500, { error: 'The site address is not known: set APP_URL.' })

  try {
    const supabase = serviceClient()
    const { data: profile } = await supabase.from('profiles').select('id, full_name, active').eq('email', email).maybeSingle()
    if (!profile?.active) return done

    const since = new Date(Date.now() - 60 * 60 * 1000).toISOString()
    const { count } = await supabase
      .from('reminder_log')
      .select('id', { count: 'exact', head: true })
      .eq('profile_id', profile.id)
      .eq('kind', 'password_reset')
      .gte('sent_at', since)
    if ((count ?? 0) >= MAX_PER_HOUR) return done

    const link = await supabase.auth.admin.generateLink({ type: 'recovery', email })
    if (link.error || !link.data.properties?.hashed_token) return done

    const url = `${site}/set-password?token_hash=${encodeURIComponent(link.data.properties.hashed_token)}&type=recovery`
    const firstName = profile.full_name.split(/\s+/)[0] || 'there'
    await sendMail({
      to: [email],
      subject: 'Reset your Vending Direct Learning password',
      text: `Hi ${firstName},\n\nChoose a new password here: ${url}\n\nThe link works once and expires after a day. If you did not ask for this, you can ignore this email.`,
      html: brandedHtml({
        heading: 'Reset your password',
        paragraphs: [`Hi ${firstName}, choose a new password with the button below. The link works once and expires after a day.`, 'If you did not ask for this, you can ignore this email.'],
        button: { label: 'Choose a new password', url },
      }),
    })
    await supabase.from('reminder_log').insert({ profile_id: profile.id, kind: 'password_reset', subject: 'Password reset' })
  } catch (e) {
    // Logged for us; the caller still gets the same answer.
    console.error('password-reset failed:', (e as Error).message)
  }
  return done
}
