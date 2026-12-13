import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { copyFileSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { tsImport } from 'tsx/esm/api'

// Keep generated downloads out of Git and the standalone editor.
function galleryDownload(): Plugin {
  const fileName = 'Ambigram-collection.zip'
  return {
    name: 'ambigram-gallery-download',
    async generateBundle() {
      const { buildCollection } = await tsImport('./scripts/collection.ts', import.meta.url)
      this.emitFile({ type: 'asset', fileName, source: await buildCollection() })
    },
    configureServer(server) {
      server.middlewares.use('/' + fileName, async (_req, res, next) => {
        try {
          const { buildCollection } = await server.ssrLoadModule('/scripts/collection.ts')
          const bytes = await buildCollection()
          res.setHeader('Content-Type', 'application/zip')
          res.end(bytes)
        } catch (error) {
          next(error)
        }
      })
    },
  }
}

function notices(): Plugin {
  const packages = [
    'three',
    'lucide-react',
    'react',
    'react-dom',
    'scheduler',
    'opentype.js',
    'manifold-3d',
    'fflate',
    'tiny-inflate',
    'string.prototype.codepointat',
  ]
  const files = packages.map(
    (name) =>
      'node_modules/' +
      name +
      '/' +
      (name === 'string.prototype.codepointat' ? 'LICENSE-MIT.txt' : 'LICENSE'),
  )
  for (const name of readdirSync('public/fonts'))
    if (name.endsWith('LICENSE.txt')) files.push('public/fonts/' + name)
  const text = files.map((file) => file + '\n' + readFileSync(file, 'utf8')).join('\n\n')
  return {
    name: 'ambigram-notices',
    apply: 'build',
    transformIndexHtml(html) {
      return html.replace(
        '</body>',
        () =>
          '<template id="third-party-licenses">' +
          text.replaceAll('&', '&amp;').replaceAll('<', '&lt;') +
          '</template></body>',
      )
    },
  }
}

export default defineConfig(({ mode }) => {
  const offline = mode === 'offline'
  return {
    plugins: [
      react(),
      notices(),
      ...(offline
        ? [
            viteSingleFile({ outputFileName: 'Ambigram.html' }),
            {
              // Browsers can keep file:// drafts separate for each file path.
              name: 'legacy-offline-path',
              writeBundle({ dir }) {
                if (dir) copyFileSync(join(dir, 'Ambigram.html'), join(dir, 'Ambiform.html'))
              },
            } satisfies Plugin,
          ]
        : [galleryDownload()]),
    ],
    base: './',
    resolve: {
      alias: offline
        ? [{ find: './geometry.worker?worker', replacement: './geometry.worker?worker&inline' }]
        : [],
    },
    // A classic, inline Blob worker also works under file:// in Chromium.
    worker: { format: offline ? 'iife' : 'es' },
    optimizeDeps: { exclude: ['manifold-3d'] },
    build: {
      rolldownOptions: { input: offline ? 'editor/index.html' : ['index.html', 'editor/index.html'] },
      outDir: offline ? 'standalone' : 'dist',
      copyPublicDir: !offline,
    },
  }
})
