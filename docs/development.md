[Documentation](README.md) / Development

# Development

Use Bun 1.4.5 and Node.js 24 or newer. From the repository root, run

```sh
bun install --frozen-lockfile
bun run dev
```

The [showcase](http://localhost:5173/) and [editor](http://localhost:5173/editor/) share a Vite server. Use the URL printed by Vite if the default port is busy. Drafts are local to the browser and origin.

## Dependencies

[package.json](../package.json) defines the versions. Bun and npm resolve them through [bun.lock](../bun.lock) and [package-lock.json](../package-lock.json).

| Package                                 | Role                                                      |
| --------------------------------------- | --------------------------------------------------------- |
| React, React DOM                        | Editor controls and dialogs                               |
| Three.js                                | WebGL models, camera controls and cutaways                |
| Manifold 3D                             | WebAssembly solid operations in a worker                  |
| opentype.js                             | Glyph outlines from font files                            |
| fflate                                  | 3MF packaging, OBJ and SVG archives and gallery downloads |
| Lucide React, Fontsource Variable Inter | Interface icons and typography                            |

TypeScript checks application and build code. Vite, its React plugin and vite-plugin-singlefile build the web and offline versions. The build uses tsx for TypeScript utilities. Bun formats the repository with its Prettier configuration. Oxlint checks code, Playwright drives a local Chromium browser and uv installs the independent mesh validators. See [testing](testing.md).

## Source map

| Area                                 | Entry points                                                                                                                         |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| Showcase and examples                | [index.html](../index.html), [site](../src/site/), [samples](../src/samples.ts)                                                      |
| Workspace and controls               | [main](../src/main.tsx), [editor](../src/editor.tsx), [inspection](../src/inspection.tsx)                                            |
| Design, migrations and project files | [model](../src/model.ts), [savedDesign](../src/savedDesign.ts), [project](../src/project.ts)                                         |
| Font catalog and downloads           | [typefaces](../src/typefaces.tsx), [fontCatalog](../src/fontCatalog.ts), [fontFiles](../src/fontFiles.ts)                            |
| Outlines and pairing                 | [layout](../src/layout.ts), [distribution](../src/distribution.ts), [symbols](../src/symbols.ts), [symbolPath](../src/symbolPath.ts) |
| Solid modeling and supports          | [worker](../src/geometry.worker.ts), [geometry](../src/geometry.ts), [supports](../src/supports.ts)                                  |
| Texture and engraving                | [texture](../src/texture.ts), [engraving](../src/engraving.ts), [placement](../src/placement.ts), [perimeter](../src/perimeter.ts)   |
| Interaction and output               | [scene](../src/scene.ts), [drag](../src/drag.ts), [paint](../src/paint.ts), [export](../src/export.ts)                               |
| Print analysis                       | [print](../src/print.ts), [sections](../src/sections.ts), [layers](../src/layers.tsx), [cutaway](../src/cutaway.ts)                  |

## Build targets

- `bun run build` writes the static website to `dist/`. [The gallery generator](../scripts/collection.ts) builds the five editable JSON and 3MF pairs from the same models used for studio renders. Vite packages them at `/Ambigram-collection.zip` during the web build and generates them on request in development.
- `bun run offline` writes `standalone/Ambigram.html` with its worker, engine, fonts and licenses embedded. An identical copy at the old `Ambiform.html` path preserves access to previous file-based drafts.
- `bun run preview` serves an existing web build locally. For production, see [deployment](deployment.md).

## Refresh the showcase

After changing a sample or its geometry, run `bun scripts/previews.ts` to refresh the small preview meshes. Preserve example IDs so saved drafts keep their meaning.

For studio stills, run the following commands with Blender installed.

```sh
bun scripts/studio.ts
blender -b --factory-startup -t 6 -P scripts/studio.py
```

Append `-- share` to the Blender command for only the social preview. Run `node scripts/demo.mjs` with Chromium, FFmpeg and the development server available to refresh the silent walkthrough. Keep intermediate render files in `test-results/`.
