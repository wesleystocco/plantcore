import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  root: 'web',
  build: { outDir: '../dist', emptyOutDir: true, target: 'es2022' },
  optimizeDeps: { exclude: ['maplibre-gl'] },
  server: { port: 5173, proxy: { '/api': 'http://localhost:8787' } },
  plugins: [react(), VitePWA({
    registerType: 'autoUpdate',
    manifest: {
      name: 'Plantcore, gestão da fazenda', short_name: 'Plantcore', lang: 'pt-BR', start_url: '/', display: 'standalone', background_color: '#0f2719', theme_color: '#0f2719',
      icons: [{ src: '/icone-192.png', sizes: '192x192', type: 'image/png' }, { src: '/icone-512.png', sizes: '512x512', type: 'image/png' }, { src: '/icone-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }],
    },
    workbox: {
      globPatterns: ['**/*.{js,css,html,woff2,svg}', 'icone-*.png'], globIgnores: ['fotos/**'], maximumFileSizeToCacheInBytes: 4_000_000, navigateFallbackDenylist: [/^\/api/],
      runtimeCaching: [
        { urlPattern: ({ url }) => url.pathname.startsWith('/fotos/'), handler: 'CacheFirst', options: { cacheName: 'fotos', expiration: { maxEntries: 40 } } },
        { urlPattern: ({ url }) => url.hostname === 'server.arcgisonline.com', handler: 'CacheFirst', options: { cacheName: 'satelite', expiration: { maxEntries: 1500, maxAgeSeconds: 30 * 86400 }, cacheableResponse: { statuses: [200] } } },
        { urlPattern: ({ url }) => url.pathname.includes('/elevation-tiles-prod/'), handler: 'CacheFirst', options: { cacheName: 'relevo', expiration: { maxEntries: 300, maxAgeSeconds: 180 * 86400 }, cacheableResponse: { statuses: [200] } } },
        { urlPattern: ({ url }) => /^\/api\/(clima|fotos|ndvi)/.test(url.pathname), method: 'GET', handler: 'NetworkFirst', options: { cacheName: 'dados-externos', networkTimeoutSeconds: 8, expiration: { maxEntries: 400 }, cacheableResponse: { statuses: [200] } } },
      ],
    },
  })],
})
