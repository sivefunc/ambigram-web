# Ambigram contributor guide

Ambigram is a browser editor for two perpendicular readings of one printable solid. Keep the web and offline versions working from the same source. See [README.md](README.md) for user controls, export formats and print assumptions.

Preserve AMOR / LOVE as the default and VIVA / VENEZUELA as its own example.

## Local development

- Use Bun with `bun install --frozen-lockfile`. Keep Node available for Vite tooling and the Chromium harness. CI also runs `npm ci`, so update both lockfiles when dependencies change.
- Check whether the project is already listening on port 5173. To start it locally, use `bun run dev --host 127.0.0.1 --port 5173 --strictPort`. Vite stays running to serve the editor. Reuse an existing project server when possible.
- For a blank page, verify the exact URL and check browser errors. Local storage is separate for `localhost`, `127.0.0.1` and the offline file. Test migrations in a separate browser context. Preserve the user's saved design.
- Edit source files in `src/`. Generate `dist/` and `standalone/Ambigram.html` through the build scripts.

## Where to make changes

- The web showcase lives at `/` in `index.html` and `src/site/`. The web editor lives at `/editor/` and shares `editor/index.html` with the offline build. Regenerate gallery meshes with `bun scripts/previews.ts` after geometry or example changes. `src/samples.ts` defines the new design and the website examples. Keep existing example indices stable for their saved drafts.
- Use `src/symbols.ts` and `src/symbolPath.ts` for printable symbols. `src/placement.ts` constrains the rotated label ink to the bevel. `src/perimeter.ts` supplies rim coordinates for labels and the modeled finishes in `src/texture.ts`. Preserve the bed footprint and leave room around all rim labels.

- `src/model.ts` defines the design and worker data. Keep saved designs compatible in `src/savedDesign.ts` when settings change. A retired option should fall back individually. Add a regression for the previous value.
- `src/main.tsx`, `src/editor.tsx` and `src/inspection.tsx` contain the workspace, settings and dialogs. `src/scene.ts` renders the mesh with Three.js.
- `src/layout.ts` reads OpenType outlines and sets gaps between ink bounds. `src/distribution.ts` assigns ordered pairs. Preserve both readings, repeated internal spaces and the identity of repeated letters. The exhaustive search assumes a 12-character cap.
- `src/geometry.worker.ts` owns the Manifold WebAssembly kernel. Keep expensive geometry off the UI thread, release kernel objects and ignore stale worker results. Keep color-only edits independent of geometry generation.
- `src/geometry.ts`, `src/supports.ts`, `src/print.ts` and `src/export.ts` handle solids, permanent posts, print checks and serialization. Preserve millimeters, Z up, face materials and the shared geometry used for previews and exports. Treat print checks as estimates. Connected meshes can still have unsupported layer starts.
- `src/sections.ts` measures the pre-union supports and supplies slices to `src/layers.tsx`. Dispose retained solids when replacing a model. Keep the cutaway in `src/cutaway.ts` aligned with the centered export mesh. In `src/drag.ts`, preview pointer motion without changing mesh data used for export and commit a single history entry at release. Keep `src/paint.ts` shared by preview, 3MF and OBJ so edits to repeated pairs remain distinct. Test cuts from `src/engraving.ts` on all base shapes and surfaces.
- `src/project.ts` handles file import and export. Preserve older version 1 projects when adding optional fields. Use the example JSON files for regression checks.
- `src/typefaces.tsx`, `src/fontCatalog.ts` and `src/fontFiles.ts` handle virtualized previews and font downloads. Keep online fonts on demand, use the same bytes for previews and geometry, and keep user words local. The offline editor must work with its included fonts.

## Verification

Run the checks relevant to the change from the project root.

- `bun test` runs the curated tests. Add cases to `tests/cases.ts` or the focused test files for regressions. Review geometry changes before updating `tests/golden.json`.
- `bunx oxlint@1.97.0 --deny-warnings src tests vite.config.ts` checks lint rules. `bun run prettier --check 'src/**/*.{ts,tsx,css}' 'tests/**/*.{ts,mjs}' vite.config.ts` checks formatting. These are separate from the build scripts.
- `bun run build` type-checks and builds the web app. `bun run offline` builds the single-file editor. Run both before `bun run e2e`. Set `CHROMIUM_PATH` when Chromium is outside the paths in `tests/browser.mjs`.
- `bun run check:bun` runs the unit tests, full font and glyph sweep, both builds and browser checks. The npm counterpart is `npm run check`.
- For export changes, run `uv run tests/roundtrip.py` after the browser tests. This independently checks the generated downloads with trimesh and lib3mf.

## Publishing

- GitHub `ambigram-web` tracks `main`. Use Cloudflare Workers Builds with the `ambigram-web` Worker to publish `dist/` on pushes to `main`. Keep local deployments to dry runs. Follow [Deployment](README.md#deployment) for dry runs, publishing and rollback.
- After sample changes, regenerate the download bundle with `bun scripts/studio.ts` and rebuild the affected renders. Run `blender -b --factory-startup -t 6 -P scripts/studio.py -- share` to refresh only the social preview.
