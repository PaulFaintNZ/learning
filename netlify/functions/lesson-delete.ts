// POST /api/lesson-delete  →  deletes a lesson and what it stored elsewhere. Authors and admins.
//
// Body: { lessonId }
//
// A lesson's video lives in Mux and its pictures in Storage; deleting only the
// row would leave both behind (and the video still being paid for).

import { asUuid, AUTHORS, readBody, requireUser, serviceClient } from './_auth'
import { deleteAsset, muxConfigured } from './_mux'
import { asError, json, type NetlifyHandler } from './_types'

export const handler: NetlifyHandler = async (event) => {
  if (event.httpMethod !== 'POST') return json(405, { error: 'POST only.' })
  const who = await requireUser(event, AUTHORS)
  if ('statusCode' in who) return who

  const lessonId = asUuid(readBody(event).lessonId)
  if (!lessonId) return json(400, { error: 'Which lesson?' })

  const supabase = serviceClient()
  const { data: lesson } = await supabase.from('lessons').select('id, title, module_id, mux_asset_id').eq('id', lessonId).maybeSingle()
  if (!lesson) return json(200, { ok: true })

  try {
    if (lesson.mux_asset_id && muxConfigured()) await deleteAsset(lesson.mux_asset_id)
    const { data: pictures } = await supabase.from('lesson_pictures').select('storage_path').eq('lesson_id', lessonId)
    if (pictures?.length) await supabase.storage.from('content').remove(pictures.map((p) => p.storage_path))
    const { error } = await supabase.from('lessons').delete().eq('id', lessonId)
    if (error) return json(500, { error: 'The lesson could not be deleted.', detail: error.message })
    await supabase.from('audit_log').insert({ actor_id: who.id, action: 'delete', entity: 'lesson', entity_id: lessonId, detail: { title: lesson.title, module_id: lesson.module_id } })
    return json(200, { ok: true })
  } catch (e) {
    return json(502, { error: 'The lesson could not be deleted.', detail: asError(e).message })
  }
}
