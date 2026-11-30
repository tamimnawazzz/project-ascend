/// <reference types="vitest/config" />
import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { cloudflareHeadersFile, securityHeaders } from './security-headers.ts'

/** Emits dist/_headers (Cloudflare Pages) with a CSP that allows exactly this build's Supabase origin. */
function cloudflareHeaders(supabaseUrl: string): Plugin {
  return {
    name: 'ascend-cloudflare-headers',
    apply: 'build',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: '_headers',
        source: cloudflareHeadersFile(supabaseUrl),
      })
    },
  }
}

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  // A production build without database settings produces an app that only shows a setup
  // screen. Fail instead, so a host (e.g. Cloudflare building from GitHub) keeps the last good
  // version. Use `npm run build:hosted` for the live site.
  if (command === 'build' && (!env.VITE_SUPABASE_URL || !env.VITE_SUPABASE_PUBLISHABLE_KEY)) {
    throw new Error(
      'VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY are not set. For the live site run ' +
        '`npm run build:hosted`; for local use create .env.local (see .env.example).',
    )
  }
  const supabaseUrl = env.VITE_SUPABASE_URL || 'http://127.0.0.1:54321'
  return {
    plugins: [
      cloudflareHeaders(supabaseUrl),
      react(),
      tailwindcss(),
      VitePWA({
        strategies: 'injectManifest',
        srcDir: 'src',
        filename: 'sw.ts',
        registerType: 'prompt',
        injectRegister: false,
        manifest: {
          name: 'Project Ascend',
          short_name: 'Ascend',
          description: 'Plan your ambitions. Execute with focus. Measure your progress. Level up.',
          theme_color: '#5b3fd6',
          background_color: '#16161d',
          display: 'standalone',
          start_url: '/',
          scope: '/',
          icons: [
            { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
            { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
            { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
            {
              src: 'maskable-icon-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
          shortcuts: [{ name: 'Start focus', short_name: 'Focus', url: '/focus' }],
        },
        injectManifest: {
          globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}'],
          maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        },
        // Service worker also in `npm run dev`, so push can be tried on localhost.
        devOptions: { enabled: true, type: 'module', navigateFallback: 'index.html' },
      }),
    ],
    resolve: {
      alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    },
    build: {
      rolldownOptions: {
        output: {
          // Libraries change far less often than app code: separate files stay cached across releases.
          codeSplitting: {
            groups: [
              {
                name: 'react',
                test: /node_modules[\\/](react|react-dom|scheduler|react-router)[\\/]/,
              },
              { name: 'supabase', test: /node_modules[\\/](@supabase|iceberg-js|tslib)[\\/]/ },
            ],
          },
        },
      },
    },
    server: { port: 5173, strictPort: true },
    // Preview serves the production headers so E2E tests run under the real CSP.
    preview: { port: 4173, strictPort: true, headers: securityHeaders(supabaseUrl, false) },
    test: {
      globals: true,
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.ts'],
      alias: {
        'virtual:pwa-register/react': fileURLToPath(
          new URL('./src/test/pwa-register-stub.ts', import.meta.url),
        ),
      },
      include: ['src/**/*.test.{ts,tsx}', 'workers/**/*.test.ts'],
      css: false,
    },
  }
})
