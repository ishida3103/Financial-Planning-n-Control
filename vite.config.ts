/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import { fileURLToPath, URL } from 'node:url'

/**
 * Production-only Content-Security-Policy (dev needs inline HMR scripts). Scripts only from the app itself;
 * network only to Supabase and the market-data APIs the app calls. Limits what an injected script could do or
 * where it could send a stolen session token. frame-ancestors/HSTS need real HTTP headers on the host (SECURITY.md).
 */
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://api.bcb.gov.br https://api.coingecko.com https://brapi.dev https://economia.awesomeapi.com.br",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  'upgrade-insecure-requests',
].join('; ')

function securityMeta(): Plugin {
  return {
    name: 'trilha-security-meta',
    apply: 'build',
    transformIndexHtml: () => [
      { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' },
      { tag: 'meta', attrs: { name: 'referrer', content: 'no-referrer' }, injectTo: 'head-prepend' },
    ],
  }
}

/**
 * On Netlify, refuse to build a site that cannot work or would be unsafe: missing Supabase settings,
 * the local (no-password) backend, or a service_role key in the bundle. A failed deploy keeps the last good one live.
 */
function deployGuard(mode: string): Plugin {
  return {
    name: 'trilha-deploy-guard',
    apply: 'build',
    configResolved() {
      if (!process.env.NETLIFY) return
      const env = { ...loadEnv(mode, process.cwd(), 'VITE_'), ...process.env }
      const problems: string[] = []
      if (env.VITE_DATA_BACKEND === 'local') problems.push('VITE_DATA_BACKEND=local não pode ir para produção (dados sem senha no navegador).')
      if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(env.VITE_SUPABASE_URL ?? '')) problems.push('VITE_SUPABASE_URL ausente ou inválida.')
      const key = env.VITE_SUPABASE_ANON_KEY ?? ''
      if (!key) problems.push('VITE_SUPABASE_ANON_KEY ausente.')
      else if (!/^sb_(publishable|secret)_[A-Za-z0-9_-]{10,}$/.test(key) && !/^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(key))
        problems.push('VITE_SUPABASE_ANON_KEY não parece uma chave do Supabase (esperado sb_publishable_… ou eyJ…). Confira se colou a chave, e não um texto de exemplo.')
      let role = ''
      try {
        role = JSON.parse(Buffer.from(key.split('.')[1] ?? '', 'base64url').toString()).role ?? ''
      } catch {
        /* new-style keys are not JWTs */
      }
      if (key.startsWith('sb_secret_') || role === 'service_role') problems.push('VITE_SUPABASE_ANON_KEY contém a chave service_role/secret. Use a anon/publishable e troque a secret no Supabase.')
      if (problems.length)
        throw new Error(['Deploy bloqueado:', ...problems.map((p) => `- ${p}`), 'Configure em Netlify → Project configuration → Environment variables.'].join('\n'))
    },
  }
}

/**
 * Two pages (docs/landing.md): the landing at "/" (index.html) and the app at "/app" (app/index.html).
 * In dev, any /app/... route without a file serves the app's HTML, as public/_redirects does on Netlify.
 */
function appRoutesInDev(): Plugin {
  return {
    name: 'trilha-app-routes-dev',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        const path = (req.url ?? '').split('?')[0]
        if (req.method === 'GET' && (path === '/app' || (path.startsWith('/app/') && !path.slice(5).includes('.'))))
          req.url = '/app/index.html'
        next()
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), securityMeta(), deployGuard(mode), appRoutesInDev()],
  build: {
    rollupOptions: {
      input: {
        landing: fileURLToPath(new URL('./index.html', import.meta.url)),
        app: fileURLToPath(new URL('./app/index.html', import.meta.url)),
      },
    },
  },
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    // Proxies for market data APIs (System-Design §12). Filled in during Fase 3.
    proxy: {},
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}', 'supabase/tests/**/*.test.ts'],
    env: { VITE_DATA_BACKEND: 'local' },
  },
}))
