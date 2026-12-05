import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import pkg from './package.json' with { type: 'json' };

// Relative base: the same build works at a domain root, under a GitHub Pages
// repository subpath, or on Cloudflare Pages. Routing is hash-based, so the app
// only ever loads index.html and relative asset URLs always resolve.
// Set BASE_PATH (e.g. /daily-reset/) to force an absolute base instead.
const base = process.env.BASE_PATH ?? './';

export default defineConfig({
  base,
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  build: {
    target: 'es2022',
  },
  plugins: [
    VitePWA({
      // Never activate a new service worker on its own: the app offers the
      // update on the home screen, so it can't interrupt a running session.
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['icons/icon.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        id: './',
        name: 'Daily Reset',
        short_name: 'Reset',
        description: 'A moment for yourself. A guided interval timer for short daily routines.',
        lang: 'en',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#101114',
        theme_color: '#101114',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
      },
    }),
  ],
});
