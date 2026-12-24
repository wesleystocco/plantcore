import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { RELEVO_PADRAO, SATELITE_PADRAO } from './shared/mapas.ts'

const env = loadEnv('production', '.', 'VITE_')
/** Reconhece as imagens de um mapa, para guardar no aparelho e abrir sem internet. */
const imagensDe = (url: string) =>
  new RegExp(
    '^' +
      url
        .split('?')[0]
        .replace(/[.*+^$()|[\]\\]/g, '\\$&')
        .replace(/\{[^}]*\}/g, '[^/?]*'),
  )

export default defineConfig({
  root: 'web',
  envDir: '..',
  build: { outDir: '../dist', emptyOutDir: true, target: 'es2022' },
  optimizeDeps: { exclude: ['maplibre-gl'] },
  server: { port: 5173, proxy: { '/api': 'http://localhost:8787' } },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'Plantcore, gestão da fazenda',
        short_name: 'Plantcore',
        lang: 'pt-BR',
        start_url: '/',
        display: 'standalone',
        background_color: '#0f2719',
        theme_color: '#0f2719',
        icons: [
          { src: '/icone-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icone-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icone-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,woff2,svg}', 'icone-*.png'],
        globIgnores: ['fotos/**'],
        maximumFileSizeToCacheInBytes: 4_000_000,
        navigateFallbackDenylist: [/^\/api/],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.startsWith('/fotos/'),
            handler: 'CacheFirst',
            options: { cacheName: 'fotos', expiration: { maxEntries: 40 } },
          },
          {
            urlPattern: imagensDe(env.VITE_SATELITE_URL || SATELITE_PADRAO),
            handler: 'CacheFirst',
            options: {
              cacheName: 'satelite',
              expiration: { maxEntries: 1500, maxAgeSeconds: 30 * 86400 },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            urlPattern: imagensDe(env.VITE_RELEVO_URL || RELEVO_PADRAO),
            handler: 'CacheFirst',
            options: {
              cacheName: 'relevo',
              expiration: { maxEntries: 300, maxAgeSeconds: 180 * 86400 },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            urlPattern: ({ url }) => /^\/api\/(clima|fotos|ndvi)/.test(url.pathname),
            method: 'GET',
            handler: 'NetworkFirst',
            options: {
              cacheName: 'dados-externos',
              networkTimeoutSeconds: 8,
              expiration: { maxEntries: 400 },
              cacheableResponse: { statuses: [200] },
            },
          },
        ],
      },
    }),
  ],
})
