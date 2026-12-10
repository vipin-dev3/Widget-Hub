import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

const rawBase =
  process.env.VITE_BASE_PATH ||
  (process.env.GITHUB_ACTIONS ? '/Widget-Hub/' : '/');
const base = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;

export default defineConfig({
  base,
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon-192.png', 'icon-512.png'],
      manifest: {
        name: 'PocketVault — Offline Widget Studio',
        short_name: 'PocketVault',
        description:
          'Museum-grade offline modular micro-app and widget studio with local IndexedDB storage.',
        start_url: base,
        scope: base,
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#f8f9fa',
        theme_color: '#f8f9fa',
        icons: [
          {
            src: `${base}icon-192.png`,
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: `${base}icon-192.png`,
            sizes: '192x192',
            type: 'image/png',
            purpose: 'maskable',
          },
          {
            src: `${base}icon-512.png`,
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: `${base}icon-512.png`,
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
        shortcuts: [
          {
            name: 'New Task & Alarm',
            short_name: 'Task & Alarm',
            description:
              'Open offline to-do list, countdowns, and Android alarm bridge',
            url: `${base}?widget=todo-alarm`,
            icons: [
              {
                src: `${base}icon-192.png`,
                sizes: '192x192',
                type: 'image/png',
              },
            ],
          },
          {
            name: 'Quick Timer',
            short_name: 'Quick Timer',
            description:
              'Launch offline Focus Cadence Pomodoro & interval timer',
            url: `${base}?widget=focus-timer`,
            icons: [
              {
                src: `${base}icon-192.png`,
                sizes: '192x192',
                type: 'image/png',
              },
            ],
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2,woff}'],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        navigateFallback: `${base}index.html`,
      },
      devOptions: {
        enabled: false,
      },
    }),
  ],
});
