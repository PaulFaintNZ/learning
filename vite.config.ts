import { fileURLToPath, URL } from 'node:url';
import path from 'node:path';
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

const root = fileURLToPath(new URL('.', import.meta.url));

// Same aliases as VendPortal and Reports so their SCSS and imports copy across unchanged.
export default defineConfig({
    // <mux-player> is a web component, not a Vue component.
    plugins: [vue({ template: { compilerOptions: { isCustomElement: (tag) => tag.startsWith('mux-') } } })],
    // All addresses, both stacks: netlify dev's proxy resolves "localhost" to ::1 or
    // 127.0.0.1 per request, so an IPv4-only (or IPv6-only) bind drops some requests
    // with "Could not proxy request".
    server: { port: 8093, strictPort: true, host: true },
    resolve: {
        alias: [
            { find: '@', replacement: path.resolve(root, 'src') },
            { find: '~bootstrap-icons', replacement: path.resolve(root, 'node_modules/bootstrap-icons') },
            { find: '~bootstrap', replacement: path.resolve(root, 'node_modules/bootstrap') },
        ],
    },
    css: {
        preprocessorOptions: {
            scss: { quietDeps: true },
        },
    },
});
