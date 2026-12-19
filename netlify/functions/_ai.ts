// Anthropic API access, used to draft quiz questions from a module's lessons (quiz-generate.ts).
//
// One key for the business (ANTHROPIC_KEY). The model is an admin's choice in Settings, stored in app_settings
// under 'ai_model'; DEFAULT_AI_MODEL is used until one is chosen.
//
// The variable is not called ANTHROPIC_API_KEY because Netlify's AI Gateway sets that one (and ANTHROPIC_BASE_URL)
// itself, with its own token that Anthropic rejects, and it wins over .env.
//
// Env: ANTHROPIC_KEY

import { serviceClient } from './_auth'

const API = 'https://api.anthropic.com/v1'
const VERSION = '2023-06-01'

/** Used until an admin picks a model in Settings. */
export const DEFAULT_AI_MODEL = 'claude-sonnet-5'
export const AI_MODEL_SETTING = 'ai_model'

export const aiConfigured = (): boolean => !!process.env.ANTHROPIC_KEY

/** A failure to give the caller as is: the message is written for the person using the app. */
export class AiError extends Error {
  status: number
  constructor(message: string, status = 502) {
    super(message)
    this.name = 'AiError'
    this.status = status
  }
}

/** The model chosen in Settings, or the default (also when the settings table cannot be read). */
export async function configuredModel(): Promise<string> {
  try {
    const { data } = await serviceClient().from('app_settings').select('value').eq('key', AI_MODEL_SETTING).maybeSingle()
    return typeof data?.value === 'string' && data.value.trim() ? data.value.trim() : DEFAULT_AI_MODEL
  } catch {
    return DEFAULT_AI_MODEL
  }
}

export async function request(path: string, init: { method: 'GET' | 'POST'; body?: unknown; timeoutMs: number }): Promise<Record<string, any>> {
  const key = process.env.ANTHROPIC_KEY
  if (!key) throw new AiError('AI is not set up. Set ANTHROPIC_KEY.', 503)
  const abort = new AbortController()
  const timer = setTimeout(() => abort.abort(), init.timeoutMs)
  try {
    const res = await fetch(`${API}${path}`, {
      method: init.method,
      headers: { 'x-api-key': key, 'anthropic-version': VERSION, ...(init.body ? { 'content-type': 'application/json' } : {}) },
      body: init.body ? JSON.stringify(init.body) : undefined,
      signal: abort.signal,
    })
    const text = await res.text()
    let payload: Record<string, any> = {}
    try {
      payload = text ? JSON.parse(text) : {}
    } catch {
      /* not JSON: handled below */
    }
    if (!res.ok) {
      const detail = String(payload.error?.message ?? text.slice(0, 200))
      console.error(`Anthropic ${init.method} ${path} -> ${res.status}: ${detail}`)
      if (res.status === 401 || res.status === 403) throw new AiError(`Anthropic rejected the API key (${res.status}: ${detail}).`)
      if (res.status === 404) throw new AiError(`The model is not available (${detail}). An admin can choose another in Settings.`)
      if (res.status === 429 || res.status === 529) throw new AiError('The AI service is busy. Try again in a moment.', 503)
      throw new AiError(`The AI service returned an error (${res.status}): ${detail}`)
    }
    return payload
  } catch (e) {
    if (e instanceof AiError) throw e
    if ((e as Error).name === 'AbortError') throw new AiError('The AI service took too long to answer. Try again, or ask for fewer questions.', 504)
    throw new AiError(`The AI service could not be reached: ${(e as Error).message}`)
  } finally {
    clearTimeout(timer)
  }
}

export interface ModelInfo {
  id: string
  name: string
}

/** The models the key can use, newest first, for the Settings picker. */
export async function listModels(): Promise<ModelInfo[]> {
  const out: ModelInfo[] = []
  let after = ''
  for (let page = 0; page < 5; page++) {
    const payload = await request(`/models?limit=100${after ? `&after_id=${encodeURIComponent(after)}` : ''}`, { method: 'GET', timeoutMs: 15_000 })
    for (const m of (payload.data ?? []) as { id?: string; display_name?: string }[]) {
      if (m.id) out.push({ id: m.id, name: m.display_name || m.id })
    }
    if (!payload.has_more || !payload.last_id) break
    after = String(payload.last_id)
  }
  return out
}
