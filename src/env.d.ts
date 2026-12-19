/// <reference types="vite/client" />

interface ImportMetaEnv {
    readonly VITE_SUPABASE_URL: string;
    readonly VITE_SUPABASE_ANON_KEY: string;
    readonly VITE_DX_LICENCE: string;
}

interface ImportMeta {
    readonly env: ImportMetaEnv;
}
