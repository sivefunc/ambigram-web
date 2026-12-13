import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { readFileSync, readdirSync } from 'node:fs'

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
    name: 'ambiform-notices',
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
      ...(offline ? [viteSingleFile({ outputFileName: 'Ambiform.html' })] : []),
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
      copyPublicDir: false,
    },
  }
})
