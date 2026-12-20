// Shared by quiz-start, quiz-submit and signoff.
//
// A quiz token says which questions a person was given, so quiz-submit marks exactly
// those (leaving some out counts against them) and nobody can pick the easy ones.
// It is signed with a key derived from the service key, and tied to the person, the
// module and the module's version.

import { createHmac, randomInt, timingSafeEqual } from 'node:crypto'
import type { SupabaseClient } from '@supabase/supabase-js'
import { DateTime } from 'luxon'
import type { Database } from '../../src/types/database'

type Client = SupabaseClient<Database>

export interface QuizToken {
  /** person */
  u: string
  /** module */
  m: string
  /** module version */
  v: number
  /** question ids */
  q: string[]
  /** expiry, ms since the epoch */
  exp: number
}

const TOKEN_LIFETIME_MS = 2 * 60 * 60 * 1000

const key = (): Buffer => {
  const secret = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!secret) throw new Error('SUPABASE_SECRET_KEY is required.')
  return createHmac('sha256', secret).update('vd-learning quiz token').digest()
}

export function signQuizToken(token: Omit<QuizToken, 'exp'>): string {
  const body = Buffer.from(JSON.stringify({ ...token, exp: Date.now() + TOKEN_LIFETIME_MS })).toString('base64url')
  return `${body}.${createHmac('sha256', key()).update(body).digest('base64url')}`
}

/** The token's contents, or null when it is malformed, forged or out of date. */
export function readQuizToken(token: unknown): QuizToken | null {
  if (typeof token !== 'string') return null
  const [body, signature] = token.split('.')
  if (!body || !signature) return null
  const expected = createHmac('sha256', key()).update(body).digest()
  const given = Buffer.from(signature, 'base64url')
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as QuizToken
    return Array.isArray(parsed.q) && typeof parsed.exp === 'number' && parsed.exp > Date.now() ? parsed : null
  } catch {
    return null
  }
}

export function shuffle<T>(items: T[]): T[] {
  const copy = [...items]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = randomInt(i + 1)
    ;[copy[i], copy[j]] = [copy[j]!, copy[i]!]
  }
  return copy
}

export const sameSet = (a: string[], b: string[]): boolean => a.length === b.length && a.every((x) => b.includes(x))

/** The same items in the same order. */
export const sameSequence = (a: string[], b: string[]): boolean => a.length === b.length && a.every((x, i) => x === b[i])

/**
 * Whether a question can be answered at all: a choice needs two options and one right; an order question needs two steps
 * (the correct options) to put in order, or there is nothing to order.
 */
export const isAnswerable = (kind: string, optionCount: number, correctCount: number): boolean =>
  kind === 'order' ? correctCount >= 2 && optionCount >= correctCount : optionCount >= 2 && correctCount >= 1

/** A number from app_settings, or the fallback when it is missing or not a number. */
export async function numberSetting(supabase: Client, name: string, fallback: number): Promise<number> {
  const { data } = await supabase.from('app_settings').select('value').eq('key', name).maybeSingle()
  return typeof data?.value === 'number' ? data.value : fallback
}

/** Has the person finished every lesson of the module? A module with no lessons can't be finished. */
export async function lessonsAllDone(supabase: Client, profileId: string, moduleId: string): Promise<boolean> {
  const { data: lessons } = await supabase.from('lessons').select('id').eq('module_id', moduleId)
  const ids = (lessons ?? []).map((l) => l.id)
  if (!ids.length) return false
  const { data: progress } = await supabase
    .from('lesson_progress')
    .select('lesson_id, completed_at')
    .eq('profile_id', profileId)
    .in('lesson_id', ids)
  const done = new Set((progress ?? []).filter((p) => p.completed_at).map((p) => p.lesson_id))
  return ids.every((id) => done.has(id))
}

/** Attempts counted against the limit: those since the module was last assigned to the person. */
export async function attemptsUsed(supabase: Client, profileId: string, moduleId: string): Promise<number> {
  const { data: assignment } = await supabase
    .from('assignments')
    .select('assigned_at')
    .eq('profile_id', profileId)
    .eq('module_id', moduleId)
    .maybeSingle()
  let query = supabase
    .from('quiz_attempts')
    .select('id', { count: 'exact', head: true })
    .eq('profile_id', profileId)
    .eq('module_id', moduleId)
  if (assignment?.assigned_at) query = query.gte('created_at', assignment.assigned_at)
  const { count } = await query
  return count ?? 0
}

export interface ModuleRules {
  id: string
  version: number
  requires_signoff: boolean
  refresh_months: number | null
}

/** The person is competent in the module now. A refresher module gets an expiry date. */
export async function recordCompetent(supabase: Client, profileId: string, module: ModuleRules) {
  const expires = module.refresh_months ? DateTime.now().plus({ months: module.refresh_months }).toISODate() : null
  return supabase.from('competencies').upsert(
    {
      profile_id: profileId,
      module_id: module.id,
      status: 'competent',
      module_version: module.version,
      achieved_at: new Date().toISOString(),
      expires_at: expires,
    },
    { onConflict: 'profile_id,module_id' },
  )
}

/** A quiz was passed: competent straight away, or waiting for a manager's sign-off. */
export async function recordQuizPassed(supabase: Client, profileId: string, module: ModuleRules): Promise<'competent' | 'quiz_passed'> {
  if (!module.requires_signoff) {
    await recordCompetent(supabase, profileId, module)
    return 'competent'
  }
  await supabase.from('competencies').upsert(
    {
      profile_id: profileId,
      module_id: module.id,
      status: 'quiz_passed',
      module_version: module.version,
      achieved_at: null,
      expires_at: null,
    },
    { onConflict: 'profile_id,module_id' },
  )
  return 'quiz_passed'
}

/** Makes sure a started module has a row, without disturbing one that exists. */
export async function ensureInProgress(supabase: Client, profileId: string, moduleId: string, version: number) {
  await supabase
    .from('competencies')
    .upsert({ profile_id: profileId, module_id: moduleId, status: 'in_progress', module_version: version }, { onConflict: 'profile_id,module_id', ignoreDuplicates: true })
}
