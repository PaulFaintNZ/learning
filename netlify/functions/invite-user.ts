// POST /api/invite-user  →  invites a member of staff by email. Admin only.
//
// Body: { email, full_name?, roles?, branch_id?, manager_id?, start_date?, job_role_ids? }
//
// Supabase creates the account and a one-time token; the email itself is sent
// here through Microsoft Graph, not by Supabase. Its link lands on
// /set-password, where the person chooses a password. The profile row is
// created by the handle_new_user trigger (as a plain learner) and then filled
// in here. Inviting an address that already has an account sends a fresh
// set-password link instead.

import { appUrl, asUuid, readBody, requireUser, serviceClient, type AppRole } from './_auth'
import { brandedHtml, sendMail } from './_mail'
import { json, type NetlifyHandler } from './_types'

const ROLES: AppRole[] = ['admin', 'executive', 'manager', 'trainer', 'author']

export const handler: NetlifyHandler = async (event) => {
  if (event.httpMethod !== 'POST') return json(405, { error: 'POST only.' })

  const who = await requireUser(event, ['admin'])
  if ('statusCode' in who) return who

  const body = readBody(event)
  const email = String(body.email ?? '').trim().toLowerCase()
  const fullName = String(body.full_name ?? '').trim()
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json(400, { error: 'Enter a valid email address.' })
  const roles = Array.isArray(body.roles) ? ROLES.filter((r) => (body.roles as unknown[]).includes(r)) : []
  const jobRoleIds = Array.isArray(body.job_role_ids) ? (body.job_role_ids as unknown[]).map(asUuid).filter((v): v is string => !!v) : []
  const startDate = typeof body.start_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.start_date) ? body.start_date : null

  const site = appUrl(event)
  if (!site) return json(500, { error: 'The site address is not known: set APP_URL.' })

  const supabase = serviceClient()

  let type: 'invite' | 'recovery' = 'invite'
  let link = await supabase.auth.admin.generateLink({ type: 'invite', email, options: { data: { full_name: fullName } } })
  if (link.error && /already.*registered|already exists/i.test(link.error.message)) {
    type = 'recovery'
    link = await supabase.auth.admin.generateLink({ type: 'recovery', email })
  }
  if (link.error || !link.data.user || !link.data.properties?.hashed_token) {
    return json(400, { error: link.error?.message ?? 'The invite could not be created.' })
  }
  const userId = link.data.user.id

  if (type === 'invite') {
    const { error: profileError } = await supabase
      .from('profiles')
      .update({
        full_name: fullName,
        roles,
        branch_id: asUuid(body.branch_id),
        manager_id: asUuid(body.manager_id),
        start_date: startDate,
      })
      .eq('id', userId)
    if (profileError) return json(500, { error: 'Invited, but their details could not be saved.', detail: profileError.message })
    if (jobRoleIds.length) {
      await supabase.from('profile_job_roles').insert(jobRoleIds.map((job_role_id) => ({ profile_id: userId, job_role_id })))
    }
  }

  const url = `${site}/set-password?token_hash=${encodeURIComponent(link.data.properties.hashed_token)}&type=${type}`
  const firstName = fullName.split(/\s+/)[0] || 'there'
  try {
    await sendMail({
      to: [email],
      subject: 'Welcome to Vending Direct Learning',
      text: `Hi ${firstName},\n\n${who.fullName || 'Vending Direct'} has set you up on Vending Direct Learning, where your training lives.\n\nChoose your password here: ${url}\n\nThe link works once and expires after a day.`,
      html: brandedHtml({
        heading: `Hi ${firstName}, welcome to Learning`,
        paragraphs: [
          `${who.fullName || 'Vending Direct'} has set you up on Vending Direct Learning. It is where your training lives: videos, step-by-step guides and procedures for your job.`,
          'Choose a password to get started. The link works once and expires after a day.',
        ],
        button: { label: 'Choose my password', url },
      }),
    })
  } catch (e) {
    return json(502, { error: 'The account was created, but the email could not be sent. Fix the email settings, then invite them again.', detail: (e as Error).message })
  }

  await supabase.from('audit_log').insert({ actor_id: who.id, action: type === 'invite' ? 'invite' : 'reinvite', entity: 'profile', entity_id: userId })
  return json(200, { ok: true, id: userId, resent: type === 'recovery' })
}
