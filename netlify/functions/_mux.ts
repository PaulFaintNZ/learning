// Mux: video conversion, storage and private playback.
//
// Uploads go straight from the browser to Mux (a "direct upload"), so a large
// phone video never passes through a function. Playback is private: each
// video's playback id is "signed", and only plays with a short-lived token
// this server makes for a signed-in member of staff.
//
// Env: MUX_TOKEN_ID, MUX_TOKEN_SECRET (API access token),
//      MUX_SIGNING_KEY_ID, MUX_SIGNING_PRIVATE_KEY (base64 PEM, for playback tokens)

import { createSign } from 'node:crypto'

const API = 'https://api.mux.com'

export const muxConfigured = (): boolean => !!(process.env.MUX_TOKEN_ID && process.env.MUX_TOKEN_SECRET)
export const muxSigningConfigured = (): boolean => !!(process.env.MUX_SIGNING_KEY_ID && process.env.MUX_SIGNING_PRIVATE_KEY)

/** One call to the Mux API. Returns the `data` of the reply (null for a reply with no body). */
export async function mux<T>(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown): Promise<T> {
  if (!muxConfigured()) throw new Error('Video is not configured: set MUX_TOKEN_ID and MUX_TOKEN_SECRET.')
  const auth = Buffer.from(`${process.env.MUX_TOKEN_ID}:${process.env.MUX_TOKEN_SECRET}`).toString('base64')
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { Authorization: `Basic ${auth}`, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (!res.ok) {
    const text = await res.text().catch(() => '')
    throw new Error(`Mux ${method} ${path} failed: ${res.status} — ${text.slice(0, 300)}`)
  }
  if (res.status === 204) return null as T
  return ((await res.json()) as { data: T }).data
}

export interface MuxUpload {
  id: string
  url: string
  status: string
  asset_id?: string
}

export interface MuxTrack {
  id: string
  type: 'video' | 'audio' | 'text'
  text_source?: string
  status?: string
}

export interface MuxAsset {
  id: string
  status: 'preparing' | 'ready' | 'errored'
  duration?: number
  playback_ids?: { id: string; policy: string }[]
  tracks?: MuxTrack[]
  errors?: { messages?: string[] }
}

/** Asks Mux to write captions of what is said in a video, so the words can be read as well as heard. */
export const GENERATED_CAPTIONS = [{ language_code: 'en', name: 'English' }]

/** Starts the captions for a video that was uploaded without them. They take a minute or two. */
export const requestCaptions = (assetId: string, audioTrackId: string): Promise<unknown> =>
  mux('POST', `/video/v1/assets/${assetId}/tracks/${audioTrackId}/generate-subtitles`, { generated_subtitles: GENERATED_CAPTIONS })

/** Removes a video from Mux so it stops being charged for. A video already gone is not an error. */
export async function deleteAsset(assetId: string): Promise<void> {
  try {
    await mux('DELETE', `/video/v1/assets/${assetId}`)
  } catch (e) {
    if (!/failed: 404/.test((e as Error).message)) throw e
  }
}

/** Cancels a still-waiting upload, or deletes its asset if it finished before cancellation. */
export async function deleteUploadAsset(uploadId: string): Promise<void> {
  const path = `/video/v1/uploads/${uploadId}`
  const getUpload = () => mux<MuxUpload>('GET', path)
  const gone = (e: unknown) => /failed: 404/.test((e as Error).message)
  let upload: MuxUpload
  try {
    upload = await getUpload()
  } catch (e) {
    if (gone(e)) return
    throw e
  }
  if (upload.asset_id) return deleteAsset(upload.asset_id)
  if (upload.status !== 'waiting') return
  try {
    await mux('PUT', `${path}/cancel`)
  } catch (e) {
    if (gone(e)) return
    const current = await getUpload()
    if (current.asset_id) return deleteAsset(current.asset_id)
    if (current.status !== 'waiting') return
    throw e
  }
}

const base64url = (input: Buffer | string): string => Buffer.from(input).toString('base64url')

/** A token for one playback id, signed with the Mux signing key (RS256). `aud` is 'v' for video and 't' for thumbnails. */
function signedToken(playbackId: string, aud: 'v' | 't', hours: number): string {
  if (!muxSigningConfigured()) throw new Error('Video playback is not configured: set MUX_SIGNING_KEY_ID and MUX_SIGNING_PRIVATE_KEY.')
  const kid = process.env.MUX_SIGNING_KEY_ID as string
  const pem = Buffer.from(process.env.MUX_SIGNING_PRIVATE_KEY as string, 'base64').toString('utf8')
  const header = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid }))
  const payload = base64url(JSON.stringify({ sub: playbackId, aud, exp: Math.floor(Date.now() / 1000) + hours * 3600, kid }))
  const signature = createSign('RSA-SHA256').update(`${header}.${payload}`).sign(pem)
  return `${header}.${payload}.${base64url(signature)}`
}

/** A token that lets one playback id play for `hours`. */
export const playbackToken = (playbackId: string, hours = 6): string => signedToken(playbackId, 'v', hours)

/** A short-lived link to a still from the video, `seconds` in. */
export const thumbnailUrl = (playbackId: string, seconds: number, width = 960): string =>
  `https://image.mux.com/${playbackId}/thumbnail.jpg?time=${Math.max(0, Math.floor(seconds))}&width=${width}&token=${signedToken(playbackId, 't', 1)}`

/** What is said in a video, one "[m:ss] words" line per caption, read from a ready caption track. */
export async function fetchTranscript(playbackId: string, textTrackId: string): Promise<string> {
  const res = await fetch(`https://stream.mux.com/${playbackId}/text/${textTrackId}.vtt?token=${signedToken(playbackId, 'v', 1)}`)
  if (!res.ok) throw new Error(`The captions could not be read (${res.status}).`)
  const lines: string[] = []
  for (const cue of (await res.text()).split(/\r?\n\r?\n/)) {
    const parts = cue.split(/\r?\n/)
    const at = parts.findIndex((p) => p.includes('-->'))
    if (at < 0) continue
    const [s = 0, m = 0, h = 0] = parts[at]!.split('-->')[0]!.trim().split(':').reverse().map(Number)
    const seconds = h * 3600 + m * 60 + s
    const words = parts.slice(at + 1).join(' ').trim()
    if (words) lines.push(`[${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}] ${words}`)
  }
  return lines.join('\n')
}
