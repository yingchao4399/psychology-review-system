import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
const apiProxyTarget = globalThis.process?.env?.API_PROXY_TARGET || 'http://127.0.0.1:8787';
export default defineConfig({
    plugins: [react()],
    server: {
        proxy: {
            '/api': apiProxyTarget,
        },
    },
});
