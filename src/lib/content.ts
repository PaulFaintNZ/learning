import DOMPurify from 'dompurify';
import { supabase } from './supabase';

/** SOP text is written by authors in the editor; it is still cleaned before it is shown, so a pasted script cannot run. */
export const cleanHtml = (html: string): string => DOMPurify.sanitize(html, { USE_PROFILES: { html: true } });

/** Short-lived links for files in the private `content` bucket, keyed by storage path. */
export async function signedUrls(paths: string[]): Promise<Record<string, string>> {
    if (!paths.length) return {};
    const { data } = await supabase.storage.from('content').createSignedUrls(paths, 60 * 60);
    const out: Record<string, string> = {};
    for (const item of data ?? []) if (item.path && item.signedUrl) out[item.path] = item.signedUrl;
    return out;
}

/**
 * A phone photo scaled down to at most `max` pixels on its long side, as a JPEG.
 * Photos straight off a phone are several megabytes each; a lesson of ten would be slow to open on mobile data.
 * A picture that cannot be read (an unusual format) is uploaded as it is.
 */
export async function shrinkImage(file: File, max = 1600): Promise<Blob> {
    try {
        const bitmap = await createImageBitmap(file);
        const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
        if (scale === 1 && file.size < 600_000) return file;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(bitmap.width * scale);
        canvas.height = Math.round(bitmap.height * scale);
        canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        return await new Promise<Blob>((resolve) => canvas.toBlob((blob) => resolve(blob ?? file), 'image/jpeg', 0.85));
    } catch {
        return file;
    }
}

/** "4 min" or "1 h 05 min" for a video's length. */
export function durationLabel(seconds: number | null | undefined): string {
    if (!seconds) return '';
    const minutes = Math.max(1, Math.round(seconds / 60));
    return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')} min`;
}

/** The YouTube video id in a watch, short, embed or shorts link, or '' when the text is not one (from Reports' helpVideos). */
export function youtubeId(url: string): string {
    const m = /^(?:https?:\/\/)?(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/.exec(url.trim());
    return m?.[1] ?? '';
}

/** The address a YouTube video plays from inside the app, or '' when the link is not a YouTube one. */
export function youtubeEmbedUrl(url: string | null | undefined): string {
    const id = youtubeId(url ?? '');
    return id ? `https://www.youtube-nocookie.com/embed/${id}?rel=0` : '';
}
