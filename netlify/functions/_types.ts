// Minimal Netlify Functions (Lambda-compatible) contract.
//
// Declared locally rather than pulling in `@netlify/functions` — these five
// handlers only ever touch the query string, method and body.

export interface NetlifyEvent {
  httpMethod: string
  path: string
  queryStringParameters: Record<string, string | undefined> | null
  headers: Record<string, string | undefined>
  body: string | null
  isBase64Encoded?: boolean
}

export interface NetlifyResponse {
  statusCode: number
  headers?: Record<string, string>
  body: string
  isBase64Encoded?: boolean
}

export type NetlifyHandler = (event: NetlifyEvent) => Promise<NetlifyResponse>

/** JSON response helper shared by every function. */
export const json = (statusCode: number, body: unknown): NetlifyResponse => ({
  statusCode,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})

/** An upstream HTTP failure, carrying the status and a truncated body. */
export interface UpstreamError extends Error {
  status?: number
  detail?: string
}

export const asError = (e: unknown): UpstreamError =>
  e instanceof Error ? (e as UpstreamError) : (new Error(String(e)) as UpstreamError)
