// Email delivery through Microsoft Graph: sendMail as a Microsoft 365 mailbox
// (learning@vendingdirect.co.nz). Mail leaves from Microsoft's own
// infrastructure, and the mailbox's Sent Items doubles as an audit trail.
// The Graph client is ported from Reports' _mail.ts; there is no SMTP fallback.
//
// Env: GRAPH_TENANT_ID, GRAPH_CLIENT_ID, GRAPH_CLIENT_SECRET, GRAPH_SENDER

import { LOGO_HEIGHT, LOGO_PNG_BASE64, LOGO_WIDTH } from './_logo'

export const BRAND = { name: 'Vending Direct Learning', primary: '#00ADD8', text: '#0A0A0A' }

export interface Mail {
  to: string[]
  subject: string
  /** Plain-text version, for clients that do not show HTML. */
  text: string
  /** Branded HTML body, from brandedHtml(). */
  html: string
}

const escapeHtml = (text: string): string =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/**
 * The branded HTML body for an email: logo, a heading, paragraphs and an
 * optional button. Inline styles only: email clients ignore stylesheets.
 */
export function brandedHtml(d: { heading: string; paragraphs: string[]; button?: { label: string; url: string }; footer?: string }): string {
  const logoHeight = 34
  const logoWidth = Math.round((LOGO_WIDTH / LOGO_HEIGHT) * logoHeight)
  const paragraphs = d.paragraphs
    .map((p) => `<p style="margin:12px 0 0;color:${BRAND.text};font-size:15px;line-height:1.5;">${escapeHtml(p)}</p>`)
    .join('')
  const button = d.button
    ? `<p style="margin:24px 0 0;"><a href="${escapeHtml(d.button.url)}"
        style="display:inline-block;background-color:${BRAND.primary};color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:11px 26px;border-radius:999px;">${escapeHtml(d.button.label)}</a></p>
       <p style="margin:16px 0 0;color:#6c757d;font-size:12px;line-height:1.5;">If the button does not work, copy this address into your browser:<br>${escapeHtml(d.button.url)}</p>`
    : ''
  return `<!DOCTYPE html>
<html>
<body style="margin:0;padding:0;background-color:#f4f6f8;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f4f6f8;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="560" cellpadding="0" cellspacing="0"
          style="max-width:560px;width:100%;background-color:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e3e6ea;font-family:'Nunito Sans','Segoe UI',Arial,sans-serif;">
          <tr>
            <td style="border-bottom:3px solid ${BRAND.primary};padding:16px 24px;">
              <img src="cid:brand-logo" width="${logoWidth}" height="${logoHeight}" alt="Vending Direct" style="display:block;">
            </td>
          </tr>
          <tr>
            <td style="padding:24px;">
              <div style="font-size:20px;font-weight:600;color:${BRAND.text};">${escapeHtml(d.heading)}</div>
              ${paragraphs}
              ${button}
            </td>
          </tr>
          <tr>
            <td style="background-color:#fafafa;border-top:1px solid #e9ecef;padding:12px 24px;color:#6c757d;font-size:12px;">
              ${escapeHtml(d.footer ?? `Sent by ${BRAND.name}.`)}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`
}

export const graphConfigured = (): boolean =>
  !!(process.env.GRAPH_TENANT_ID && process.env.GRAPH_CLIENT_ID && process.env.GRAPH_CLIENT_SECRET && process.env.GRAPH_SENDER)

let graphToken: { value: string; expires: number } | null = null

/** Pauses before each retry of a send Graph answered with 429 or 503; short, so the caller still returns promptly. */
const GRAPH_RETRY_DELAYS_MS = [1500, 3000]

async function getGraphToken(): Promise<string> {
  if (graphToken && Date.now() < graphToken.expires) return graphToken.value
  const tenant = process.env.GRAPH_TENANT_ID
  const res = await fetch(`https://login.microsoftonline.com/${tenant}/oauth2/v2.0/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: process.env.GRAPH_CLIENT_ID ?? '',
      client_secret: process.env.GRAPH_CLIENT_SECRET ?? '',
      scope: 'https://graph.microsoft.com/.default',
      grant_type: 'client_credentials',
    }),
  })
  if (!res.ok) {
    const text = await res.text().catch(() => '')
    throw new Error(`Graph sign-in failed: ${res.status} — ${text.slice(0, 200)}`)
  }
  const data = (await res.json()) as { access_token: string; expires_in?: number }
  graphToken = { value: data.access_token, expires: Date.now() + ((data.expires_in ?? 3600) - 60) * 1000 }
  return graphToken.value
}

/** Send one email. Returns Graph's request-id, for the log. */
export async function sendMail(mail: Mail): Promise<string> {
  if (!graphConfigured()) throw new Error('Email is not configured: set the GRAPH_* variables.')
  const sender = process.env.GRAPH_SENDER ?? ''
  const bearer = await getGraphToken()
  const body = JSON.stringify({
    message: {
      subject: mail.subject,
      body: { contentType: 'HTML', content: mail.html },
      toRecipients: mail.to.map((address) => ({ emailAddress: { address } })),
      attachments: mail.html.includes('cid:brand-logo')
        ? [
            {
              '@odata.type': '#microsoft.graph.fileAttachment',
              name: 'logo.png',
              contentType: 'image/png',
              contentBytes: LOGO_PNG_BASE64,
              contentId: 'brand-logo',
              isInline: true,
            },
          ]
        : [],
    },
    saveToSentItems: true,
  })
  // Graph sometimes answers 429/503 for a moment; the message was not accepted, so trying again is safe.
  const request = () =>
    fetch(`https://graph.microsoft.com/v1.0/users/${encodeURIComponent(sender)}/sendMail`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${bearer}`, 'Content-Type': 'application/json' },
      body,
    })
  let res = await request()
  for (const wait of GRAPH_RETRY_DELAYS_MS) {
    if (res.status !== 429 && res.status !== 503) break
    await new Promise((resolve) => setTimeout(resolve, wait))
    res = await request()
  }
  if (!res.ok) {
    const text = await res.text().catch(() => '')
    throw new Error(`Graph sendMail failed: ${res.status} — ${text.slice(0, 300)}`)
  }
  return res.headers.get('request-id') ?? 'graph'
}
