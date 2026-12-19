// POST /api/mux-upload  →  starts a video upload for a lesson. Authors and admins.
//
// Body: { lessonId }
// Reply: { url }  — the address the browser sends the file to, in chunks.
//
// A video the lesson already had is removed from Mux first, so a replaced
// video is not paid for twice.

import { appUrl, asUuid, AUTHORS, readBody, requireUser, serviceClient } from './_auth'
import { deleteAsset, GENERATED_CAPTIONS, mux, type MuxUpload } from './_mux'
import { asError, json, type NetlifyHandler } from './_types'

export const handler: NetlifyHandler = async (event) => {
  if (event.httpMethod !== 'POST') return json(405, { error: 'POST only.' })
  const who = await requireUser(event, AUTHORS)
  if ('statusCode' in who) return who

  const lessonId = asUuid(readBody(event).lessonId)
  if (!lessonId) return json(400, { error: 'Which lesson?' })

  const supabase = serviceClient()
  const { data: lesson } = await supabase.from('lessons').select('id, kind, mux_asset_id').eq('id', lessonId).maybeSingle()
  if (!lesson || lesson.kind !== 'video') return json(404, { error: 'That video lesson no longer exists.' })

  try {
    if (lesson.mux_asset_id) await deleteAsset(lesson.mux_asset_id)
    const upload = await mux<MuxUpload>('POST', '/video/v1/uploads', {
      cors_origin: event.headers.origin || appUrl(event) || '*',
      new_asset_settings: { playback_policies: ['signed'], video_quality: 'basic', passthrough: lessonId, inputs: [{ generated_subtitles: GENERATED_CAPTIONS }] },
    })
    const { error } = await supabase
      .from('lessons')
      .update({ video_source: 'mux', video_status: 'uploading', video_url: null, mux_upload_id: upload.id, mux_asset_id: null, mux_playback_id: null, duration_seconds: null })
      .eq('id', lessonId)
    if (error) return json(500, { error: 'The upload could not be recorded.', detail: error.message })
    return json(200, { url: upload.url })
  } catch (e) {
    return json(502, { error: 'The upload could not be started.', detail: asError(e).message })
  }
}
