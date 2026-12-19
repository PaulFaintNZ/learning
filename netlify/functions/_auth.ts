// Caller verification for every function that uses the service key, Microsoft
// Graph or Mux.
//
// The browser sends its Supabase access token as `Authorization: Bearer <jwt>`.
// The function validates it with Supabase, loads the caller's profile, and
// checks the roles. A request without a valid, active session is rejected
// before anything else happens.
//
// Env: VITE_SUPABASE_URL (shared with the app), SUPABASE_SECRET_KEY (service key; bypasses RLS, server only).

import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '../../src/types/database'
import { json, type NetlifyEvent, type NetlifyResponse } from './_types'

export type AppRole = Database['public']['Enums']['app_role']

let client: SupabaseClient<Database> | null = null

/** The service-key client. Never return its results to the browser unfiltered. */
export function serviceClient(): SupabaseClient<Database> {
  if (client) return client
  const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL
  const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) throw new Error('VITE_SUPABASE_URL and SUPABASE_SECRET_KEY are required.')
  client = createClient<Database>(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
  return client
}

export interface Caller {
  id: string
  email: string
  fullName: string
  roles: AppRole[]
}

/** Authors and admins write content. */
export const AUTHORS: AppRole[] = ['author', 'admin']

/**
 * Resolve the caller, or return the error response to send instead.
 * Usage: `const who = await requireUser(event, ['admin']); if ('statusCode' in who) return who`
 * With roles given, the caller must hold at least one of them; with none, any active user passes.
 */
export async function requireUser(event: NetlifyEvent, anyOf: AppRole[] = []): Promise<Caller | NetlifyResponse> {
  const header = event.headers.authorization || event.headers.Authorization || ''
  const jwt = header.startsWith('Bearer ') ? header.slice(7).trim() : ''
  if (!jwt) return json(401, { error: 'Sign in required.' })

  let supabase: SupabaseClient<Database>
  try {
    supabase = serviceClient()
  } catch (e) {
    return json(500, { error: (e as Error).message })
  }

  const { data, error } = await supabase.auth.getUser(jwt)
  if (error || !data.user) return json(401, { error: 'Your session has expired. Sign in again.' })

  const { data: profile } = await supabase
    .from('profiles')
    .select('id, email, full_name, roles, active')
    .eq('id', data.user.id)
    .maybeSingle()
  if (!profile || !profile.active) return json(403, { error: 'This account is not active.' })
  if (anyOf.length && !anyOf.some((role) => profile.roles.includes(role))) {
    return json(403, { error: 'Your account is not allowed to do this.' })
  }

  return { id: profile.id, email: profile.email, fullName: profile.full_name, roles: profile.roles }
}

/**
 * A client that acts as the caller, so row-level security and the SQL rule functions see their session.
 * The service client cannot answer "who is the caller?" questions such as can_manage_person.
 */
export function userClient(event: NetlifyEvent): SupabaseClient<Database> | null {
  const header = event.headers.authorization || event.headers.Authorization || ''
  const jwt = header.startsWith('Bearer ') ? header.slice(7).trim() : ''
  const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL
  const key = process.env.VITE_SUPABASE_ANON_KEY
  if (!jwt || !url || !key) return null
  return createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${jwt}` } },
  })
}

/** Whether the caller may sign this person off for this module (the can_sign_off rule, asked as the caller). */
export async function canSignOff(event: NetlifyEvent, person: string, module: string): Promise<boolean> {
  const client = userClient(event)
  if (!client) return false
  const { data, error } = await client.rpc('can_sign_off', { person, module })
  return !error && data === true
}

/** Parse a JSON request body; an empty or malformed body becomes {}. */
export function readBody(event: NetlifyEvent): Record<string, unknown> {
  if (!event.body) return {}
  try {
    const text = event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString('utf8') : event.body
    const parsed = JSON.parse(text)
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

/**
 * The site's own address, for links in emails. Netlify sets URL; APP_URL overrides it.
 * Never taken from the request alone in production, so a forged Origin cannot point a link elsewhere.
 */
export function appUrl(event: NetlifyEvent): string {
  const configured = process.env.APP_URL || process.env.URL || ''
  return (configured || event.headers.origin || '').replace(/\/+$/, '')
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** The value as a uuid string, or null when it is not one. */
export const asUuid = (value: unknown): string | null => (typeof value === 'string' && UUID.test(value) ? value : null)
