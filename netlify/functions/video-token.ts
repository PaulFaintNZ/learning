// POST /api/video-token  →  what the player needs to play a lesson's video. Any signed-in member of staff.
//
// Body: { lessonId }
// Reply: { playbackId, token }
//
// The service key bypasses row-level security, so this asks the same question
// the lessons policy does: is the module published, or is the caller an author?

import { asUuid, readBody, requireUser, serviceClient } from './_auth'
import { playbackToken } from './_mux'
import { asError, json, type NetlifyHandler } from './_types'

export const handler: NetlifyHandler = async (event) => {
  if (event.httpMethod !== 'POST') return json(405, { error: 'POST only.' })
  const who = await requireUser(event)
  if ('statusCode' in who) return who

  const lessonId = asUuid(readBody(event).lessonId)
  if (!lessonId) return json(400, { error: 'Which lesson?' })

  const supabase = serviceClient()
  const { data: lesson } = await supabase.from('lessons').select('module_id, mux_playback_id').eq('id', lessonId).maybeSingle()
  if (!lesson?.mux_playback_id) return json(404, { error: 'That video is not ready to play.' })

  const { data: module } = await supabase.from('modules').select('status').eq('id', lesson.module_id).maybeSingle()
  const mayAuthor = who.roles.includes('author') || who.roles.includes('admin')
  if (!module || (module.status !== 'published' && !mayAuthor)) return json(403, { error: 'That module is not published.' })

  try {
    return json(200, { playbackId: lesson.mux_playback_id, token: playbackToken(lesson.mux_playback_id) })
  } catch (e) {
    return json(500, { error: asError(e).message })
  }
}
