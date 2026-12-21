import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa' // NUEVO

// https://vite.dev/config/
export default defineConfig({
  base: '/punto-de-cruz/',
  plugins: [
    react(),
    // NUEVO: convierte la web en una app instalable que funciona sin conexión
    VitePWA({
      registerType: 'autoUpdate', // al publicar una versión nueva, la app se actualiza sola
      includeAssets: ['apple-touch-icon.png'],
      manifest: {
        name: 'Punto de cruz',
        short_name: 'Punto de cruz',
        description: 'Visualiza y marca el progreso de tus labores de punto de cruz',
        lang: 'es',
        theme_color: '#C0283C',
        background_color: '#F6EFE3',
        display: 'standalone', // sin barra del navegador, como una app
        start_url: '/punto-de-cruz/',
        scope: '/punto-de-cruz/',
        icons: [
          { src: 'icono-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icono-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icono-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Qué archivos se guardan en el dispositivo para funcionar sin conexión
        globPatterns: ['**/*.{js,css,html,svg,png}'],
      },
    }),
  ],
})
