import { createClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;

/** False until .env has the Supabase URL and publishable key; the sign-in screen says so. */
export const isSupabaseConfigured = !!(url && key);

// createClient throws on an empty URL, so an unconfigured build gets a
// placeholder and every call simply fails; the UI checks the flag above.
export const supabase = createClient<Database>(url || 'http://localhost:54321', key || 'not-configured');
