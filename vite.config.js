import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
// base './' keeps the build path-independent (works locally and on any
// static host, including GitHub Pages under /racine/).
export default defineConfig({
    base: './',
    plugins: [
        react(),
        VitePWA({
            registerType: 'autoUpdate',
            // App-shell caching only — all data lives in Dexie, not the SW cache.
            workbox: {
                globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}'],
                maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
            },
            manifest: {
                name: 'Racine',
                short_name: 'Racine',
                description: 'Personal relationship manager — remember everyone, never lose touch.',
                theme_color: '#111827',
                background_color: '#111827',
                display: 'standalone',
                start_url: './',
                icons: [
                    { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
                    { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
                    { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
                ],
            },
        }),
    ],
    test: {
        environment: 'node',
        include: ['src/**/*.test.ts'],
    },
});
