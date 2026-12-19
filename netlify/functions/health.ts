// GET /api/health  →  which server settings are present. Admin only.
// Says whether each is set, never what it is.

import { aiConfigured } from './_ai'
import { requireUser } from './_auth'
import { graphConfigured } from './_mail'
import { muxConfigured, muxSigningConfigured } from './_mux'
import { json, type NetlifyHandler } from './_types'

export const handler: NetlifyHandler = async (event) => {
  const who = await requireUser(event, ['admin'])
  if ('statusCode' in who) return who
  return json(200, {
    supabase: true,
    siteAddress: !!(process.env.APP_URL || process.env.URL),
    email: graphConfigured(),
    emailSender: process.env.GRAPH_SENDER ?? '',
    video: muxConfigured(),
    videoPlayback: muxSigningConfigured(),
    ai: aiConfigured(),
  })
}
