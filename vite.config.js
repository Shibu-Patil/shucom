import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import react from '@vitejs/plugin-react'
import * as vite from 'vite'

const { defineConfig } = vite

/**
 * Emits robots.txt and sitemap.xml using the deployed site URL so they stay
 * correct for both the GitHub Pages and a custom-domain (e.g. Hostinger) build.
 */
function seoFiles() {
  let outDir = 'dist'
  return {
    name: 'seo-files',
    apply: 'build',
    configResolved(config) {
      outDir = config.build.outDir
    },
    closeBundle() {
      const site = (
        process.env.VITE_SITE_URL || 'https://shibu-patil.github.io/shucom/'
      ).replace(/\/+$/, '')
      const dir = resolve(process.cwd(), outDir)
      const today = new Date().toISOString().slice(0, 10)

      writeFileSync(
        resolve(dir, 'robots.txt'),
        `User-agent: *\nAllow: /\n\nSitemap: ${site}/sitemap.xml\n`,
      )
      writeFileSync(
        resolve(dir, 'sitemap.xml'),
        `<?xml version="1.0" encoding="UTF-8"?>\n` +
          `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
          `  <url>\n    <loc>${site}/</loc>\n    <lastmod>${today}</lastmod>\n` +
          `    <changefreq>monthly</changefreq>\n    <priority>1.0</priority>\n` +
          `  </url>\n</urlset>\n`,
      )
    },
  }
}

/**
 * Renders the React tree into index.html at build time. The browser can paint
 * the real hero content before the JS bundle runs, which removes the render
 * delay that otherwise dominates LCP on a client-only SPA.
 */
function prerender() {
  let outDir = 'dist'
  return {
    name: 'prerender',
    apply: 'build',
    configResolved(config) {
      outDir = config.build.outDir
    },
    async closeBundle() {
      const server = await vite.createServer({
        server: { middlewareMode: true },
        appType: 'custom',
        logLevel: 'silent',
      })
      try {
        const { default: App } = await server.ssrLoadModule('/src/App.jsx')
        const markup = renderToString(createElement(App))
        const file = resolve(process.cwd(), outDir, 'index.html')
        const source = await readFile(file, 'utf8')
        const next = source.replace(
          '<div id="root"></div>',
          `<div id="root">${markup}</div>`,
        )
        if (next !== source) await writeFile(file, next)
      } finally {
        await server.close()
      }
    },
  }
}

/**
 * Inlines the built stylesheet into index.html so the first paint does not
 * wait on a separate render-blocking CSS request.
 */
function inlineCss() {
  let outDir = 'dist'
  return {
    name: 'inline-css',
    apply: 'build',
    configResolved(config) {
      outDir = config.build.outDir
    },
    closeBundle() {
      const dir = resolve(process.cwd(), outDir)
      const assetsDir = resolve(dir, 'assets')
      const cssFiles = readdirSync(assetsDir).filter((file) => file.endsWith('.css'))
      if (!cssFiles.length) return
      const css = cssFiles
        .map((file) => readFileSync(resolve(assetsDir, file), 'utf8'))
        .join('\n')
      const htmlPath = resolve(dir, 'index.html')
      let html = readFileSync(htmlPath, 'utf8')
      if (/<link rel="stylesheet"[^>]*>/.test(html)) {
        html = html.replace(/<link rel="stylesheet"[^>]*>/, `<style>${css}</style>`)
      } else {
        // No stylesheet link was emitted; inject before </head>.
        html = html.replace('</head>', `<style>${css}</style></head>`)
      }

      // Vite's preload helper references the CSS chunk as a dependency of the
      // lazy main bundle. Since the CSS is inlined in <head>, drop those
      // references so the browser never fetches it a second time.
      for (const file of readdirSync(assetsDir).filter((f) => f.endsWith('.js'))) {
        const path = resolve(assetsDir, file)
        const js = readFileSync(path, 'utf8')
        let next = js
          .replace(/,\s*["']assets\/[^"']+\.css["']/g, '')
          .replace(/["']assets\/[^"']+\.css["'],\s*/g, '')
          .replace(/["'][^"']*\.css["']/g, '""')
        // If the lazy main chunk imported the CSS, remove that import too.
        next = next.replace(/import\s*["'][^"']+\.css["'];?/g, '')
        if (next !== js) writeFileSync(path, next)
      }

      writeFileSync(htmlPath, html)
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  // GitHub Pages serves project sites from /<repo>/. Keep local dev at root.
  base: process.env.BASE_PATH || (process.env.GITHUB_ACTIONS === 'true' ? '/shucom/' : '/'),
  plugins: [react(), seoFiles(), prerender(), inlineCss()],
})
