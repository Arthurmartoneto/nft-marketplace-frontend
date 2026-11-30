import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { tanstackRouter } from '@tanstack/router-plugin/vite'
import { fileURLToPath, URL } from 'node:url'

/**
 * Com mocks ativos, o chunk do MSW é baixado em paralelo ao bundle principal
 * (modulepreload) em vez de ser descoberto só depois que o main executa.
 */
function preloadMocks(enabled: boolean): Plugin {
  return {
    name: 'preload-mocks',
    apply: 'build',
    transformIndexHtml(_html, ctx) {
      if (!enabled || !ctx.bundle) return
      const chunk = Object.values(ctx.bundle).find((c) => c.type === 'chunk' && c.facadeModuleId?.endsWith('src/mocks/browser.ts'))
      if (!chunk) return
      return [{ tag: 'link', attrs: { rel: 'modulepreload', href: `/${chunk.fileName}`, crossorigin: '' }, injectTo: 'head' }]
    },
  }
}

export default defineConfig(({ mode }) => ({
  plugins: [
    preloadMocks(loadEnv(mode, process.cwd()).VITE_ENABLE_MOCKS === 'true' || process.env.VITE_ENABLE_MOCKS === 'true'),
    tanstackRouter({ target: 'react', autoCodeSplitting: true }),
    react(),
    tailwindcss(),
  ],
  resolve: {
    alias: [
      { find: '@', replacement: fileURLToPath(new URL('./src', import.meta.url)) },
      // Cookie store do MSW sem tough-cookie/tldts: a API simulada não usa cookies (ver ARCHITECTURE.md).
      { find: /^tough-cookie$/, replacement: fileURLToPath(new URL('./src/mocks/shims/tough-cookie.ts', import.meta.url)) },
    ],
  },
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true },
  build: { target: 'es2022', sourcemap: true },
}))
