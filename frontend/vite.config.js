import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// The two fonts every page uses are preloaded, so text appears in its real typeface sooner.
// The other font files are fetched when first needed. (Budget: at most two preloads.)
const PRELOADED_FONTS = ['space-grotesk-latin-wght-normal', 'inter-latin-wght-normal']

function preloadFonts() {
  return {
    name: 'skilldna-preload-fonts',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        if (!ctx.bundle) return html // dev server: nothing to preload
        const base = process.env.VITE_BASE_PATH || '/'
        return Object.keys(ctx.bundle)
          .filter((file) => file.endsWith('.woff2') && PRELOADED_FONTS.some((name) => file.includes(name)))
          .map((file) => ({
            tag: 'link',
            attrs: { rel: 'preload', as: 'font', type: 'font/woff2', href: `${base}${file}`, crossorigin: '' },
            injectTo: 'head-prepend',
          }))
      },
    },
  }
}

export default defineConfig({
  base: process.env.VITE_BASE_PATH || '/',
  plugins: [react(), tailwindcss(), preloadFonts()],
  server: {
    port: 5173,
    host: true,
    proxy: Object.fromEntries(
      // Every backend route prefix. A missing prefix sends the request to the Vite server,
      // which answers with index.html, so the page shows a JSON parse error instead of data.
      ['/health', '/auth', '/users', '/resume', '/github', '/ocr', '/report', '/mock', '/plan', '/daily', '/reminders', '/interview', '/assistant', '/profile', '/admin']
        .map((prefix) => [prefix, 'http://localhost:8000']),
    ),
  },
})
