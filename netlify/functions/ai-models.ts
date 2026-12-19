// GET /api/ai-models  →  the Anthropic models the key can use, for the Settings picker. Admin only.
//
// Reply: { models: [{ id, name }], current }  where `current` is the model in use (the saved choice, or the default).

import { AiError, configuredModel, listModels } from './_ai'
import { requireUser } from './_auth'
import { asError, json, type NetlifyHandler } from './_types'

export const handler: NetlifyHandler = async (event) => {
  if (event.httpMethod !== 'GET') return json(405, { error: 'GET only.' })
  const who = await requireUser(event, ['admin'])
  if ('statusCode' in who) return who

  try {
    return json(200, { models: await listModels(), current: await configuredModel() })
  } catch (e) {
    if (e instanceof AiError) return json(e.status, { error: e.message })
    return json(500, { error: 'The models could not be listed.', detail: asError(e).message })
  }
}
