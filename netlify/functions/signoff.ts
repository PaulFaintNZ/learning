// POST /api/signoff  →  someone confirms they watched a person do the job. Managers, trainers and admins.
//
// Body: { profileId, moduleId, notes? }
// Reply: { ok: true }
//
// The service key bypasses row-level security, so this asks the question the rules would:
// may the caller sign this person off for this module (can_sign_off, asked as the caller)?
// That covers who signs off the module (manager, trainer or either), that managers only
// sign off their own people, that trainers cannot sign off trainers, and that nobody signs
// themselves off. The person must also have passed the quiz.

import { asUuid, canSignOff, readBody, requireUser, serviceClient } from './_auth'
import { recordCompetent } from './_quiz'
import { json, type NetlifyHandler } from './_types'

export const handler: NetlifyHandler = async (event) => {
  if (event.httpMethod !== 'POST') return json(405, { error: 'POST only.' })
  const who = await requireUser(event, ['manager', 'trainer', 'admin'])
  if ('statusCode' in who) return who

  const body = readBody(event)
  const profileId = asUuid(body.profileId)
  const moduleId = asUuid(body.moduleId)
  if (!profileId || !moduleId) return json(400, { error: 'Who is being signed off, and for what?' })
  if (!(await canSignOff(event, profileId, moduleId))) {
    return json(403, { error: 'You are not allowed to sign this person off for this module.' })
  }

  const supabase = serviceClient()
  const { data: module } = await supabase
    .from('modules')
    .select('id, title, version, requires_signoff, refresh_months')
    .eq('id', moduleId)
    .maybeSingle()
  if (!module?.requires_signoff) return json(400, { error: 'That module does not need a sign-off.' })

  const { data: competency } = await supabase
    .from('competencies')
    .select('status, module_version')
    .eq('profile_id', profileId)
    .eq('module_id', moduleId)
    .maybeSingle()
  if (competency?.status !== 'quiz_passed') return json(409, { error: 'They have not passed the quiz for this module yet, or it is already signed off.' })
  if (competency.module_version !== module.version) return json(409, { error: 'The module was updated since they passed. They need to go through it again.' })

  const notes = String(body.notes ?? '').trim().slice(0, 2000)
  const { error: signoffError } = await supabase
    .from('signoffs')
    .insert({ profile_id: profileId, module_id: moduleId, module_version: module.version, signed_by: who.id, notes })
  if (signoffError) return json(500, { error: 'The sign-off could not be saved.', detail: signoffError.message })

  const { error: competencyError } = await recordCompetent(supabase, profileId, module)
  if (competencyError) return json(500, { error: 'The sign-off was recorded but their status could not be updated.', detail: competencyError.message })

  await supabase.from('audit_log').insert({ actor_id: who.id, action: 'signoff', entity: 'competency', entity_id: `${profileId}:${moduleId}` })
  return json(200, { ok: true })
}
