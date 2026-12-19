// POST /api/mux-asset  →  where a lesson's uploaded video has got to. Authors and admins.
//
// Body: { lessonId }
// Reply: { status }  — 'uploading' | 'preparing' | 'ready' | 'errored'
//
// The editor calls this every few seconds after an upload until the video is
// ready; when it is, the playback id and length are saved on the lesson.

import { asUuid, AUTHORS, readBody, requireUser, serviceClient } from './_auth'
import { mux, type MuxAsset, type MuxUpload } from './_mux'
import { asError, json, type NetlifyHandler } from './_types'

export const handler: NetlifyHandler = async (event) => {
  if (event.httpMethod !== 'POST') return json(405, { error: 'POST only.' })
  const who = await requireUser(event, AUTHORS)
  if ('statusCode' in who) return who

  const lessonId = asUuid(readBody(event).lessonId)
  if (!lessonId) return json(400, { error: 'Which lesson?' })

  const supabase = serviceClient()
  const { data: lesson } = await supabase
    .from('lessons')
    .select('id, video_status, mux_upload_id, mux_asset_id, mux_playback_id')
    .eq('id', lessonId)
    .maybeSingle()
  if (!lesson) return json(404, { error: 'That lesson no longer exists.' })
  if (lesson.mux_playback_id) return json(200, { status: 'ready' })
  if (!lesson.mux_upload_id) return json(200, { status: lesson.video_status ?? 'none' })

  try {
    let assetId = lesson.mux_asset_id
    if (!assetId) {
      const upload = await mux<MuxUpload>('GET', `/video/v1/uploads/${lesson.mux_upload_id}`)
      if (!upload.asset_id) {
        const failed = ['errored', 'cancelled', 'timed_out'].includes(upload.status)
        if (failed) await supabase.from('lessons').update({ video_status: 'errored' }).eq('id', lessonId)
        return json(200, { status: failed ? 'errored' : 'uploading' })
      }
      assetId = upload.asset_id
    }
    const asset = await mux<MuxAsset>('GET', `/video/v1/assets/${assetId}`)
    const playbackId = asset.playback_ids?.find((p) => p.policy === 'signed')?.id ?? null
    const ready = asset.status === 'ready' && !!playbackId
    await supabase
      .from('lessons')
      .update({
        mux_asset_id: assetId,
        video_status: ready ? 'ready' : asset.status === 'errored' ? 'errored' : 'preparing',
        mux_playback_id: ready ? playbackId : null,
        duration_seconds: ready && asset.duration ? Math.round(asset.duration) : null,
      })
      .eq('id', lessonId)
    return json(200, {
      status: ready ? 'ready' : asset.status === 'errored' ? 'errored' : 'preparing',
      detail: asset.errors?.messages?.join(' '),
    })
  } catch (e) {
    return json(502, { error: 'Mux could not be asked about the video.', detail: asError(e).message })
  }
}
