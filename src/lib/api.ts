import { supabase } from './supabase';

/** An error returned by one of the /api server functions. */
export class ApiError extends Error {
    status: number;
    detail?: string;
    constructor(message: string, status: number, detail?: string) {
        super(message);
        this.status = status;
        this.detail = detail;
    }
}

/**
 * Call a server function with the caller's Supabase session attached.
 * Anything that needs the service key, Microsoft Graph or Mux goes through here.
 */
export async function callApi<T>(name: string, body?: unknown, signal?: AbortSignal): Promise<T> {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    const res = await fetch(`/api/${name}`, {
        method: body === undefined ? 'GET' : 'POST',
        headers: {
            Accept: 'application/json',
            ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal,
    });
    const text = await res.text();
    let payload: Record<string, unknown> = {};
    try {
        payload = text ? JSON.parse(text) : {};
    } catch {
        // A non-JSON reply means the functions aren't running (plain `npm run dev`).
        throw new ApiError('The server functions are not running. Start the app with "npm run dev:netlify".', res.status);
    }
    if (!res.ok) {
        throw new ApiError(String(payload.error ?? `Request failed (${res.status})`), res.status, payload.detail as string | undefined);
    }
    return payload as T;
}

/**
 * Call a server function that replies with a file instead of JSON.
 * Returns the blob and the filename from Content-Disposition.
 */
export async function downloadApi(name: string, body: unknown, signal?: AbortSignal): Promise<{ blob: Blob; filename: string }> {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    const res = await fetch(`/api/${name}`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(body),
        signal,
    });
    if (!res.ok) {
        let payload: Record<string, unknown> = {};
        try {
            payload = await res.json();
        } catch {
            throw new ApiError('The server functions are not running. Start the app with "npm run dev:netlify".', res.status);
        }
        throw new ApiError(String(payload.error ?? `Request failed (${res.status})`), res.status, payload.detail as string | undefined);
    }
    const match = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') ?? '');
    return { blob: await res.blob(), filename: match?.[1] ?? `${name}.dat` };
}
