# Ambigram agent guide

This is the shared source of project decisions for coding agents. See [Contributing](CONTRIBUTING.md) for the development workflow and [the documentation](docs/README.md) for user controls, geometry and print assumptions.

## Product decisions

- The showcase lives at `/`. Keep the editor at `/editor/` one click away. The web and offline builds share the same React editor.
- Start new drafts with **AMOR / LOVE**, using a regular O. Keep VIVA / VENEZUELA and L♥VE / AMOR as separate examples. Preserve the `amor` and `viva` query keys and numeric example IDs.
- The showcase uses drag and scroll to turn real models, an editor walkthrough and studio renders of editable designs. Respect reduced motion and keep the presentation free of mascots.
- Prefer direct manipulation for letter pairs and inscriptions. Keep 3D layer inspection with the selected pair. At zero lift, Auto may add posts inside a letter. Treat print checks as estimates.
- Keep words and geometry on the device. Fetch Google Fonts through Fontsource on demand. The six bundled fonts must work offline. For additional test fonts, pin Fontsource development packages and keep their binaries out of Git.

## Before editing

Read the relevant code and [source map](docs/development.md#source-map). Check the working tree. Use `bun install --frozen-lockfile` and keep Node 24+ available. When dependencies change, update both lockfiles for Bun and npm CI.

Check port 5173 first. Reuse an existing project server or start it with `bun run dev --host 127.0.0.1 --port 5173 --strictPort`. If a page is blank, check the exact URL and browser errors. Localhost, 127.0.0.1 and offline files have separate storage. Use a fresh browser context for migration tests. Preserve the user's drafts.

## Invariants

- **Saved projects.** Keep the `ambiform:` storage keys, original offline filename alias and version 1 JSON reader. Recover retired settings individually and add a regression for the old value.
- **Layout.** Preserve both projections, ink gaps, repeated internal spaces and letter position IDs. Exhaustive distribution relies on the 12-character cap.
- **Geometry.** Keep expensive work in the worker. Release Manifold objects and retained inspection solids. Ignore stale results. Use millimeters, Z up and the same centered mesh for preview and export.
- **Editing.** Keep drag previews separate from export data. Commit one undo entry on release. Color-only edits bypass geometry. Share face ownership between the viewer, OBJ and 3MF.
- **Printing.** Align cuts with the exported mesh. Retain the bed footprint when texturing. Leave clearance for inscriptions and test every base shape and face after engraving changes. A connected solid may have unsupported layer starts.
- **Assets.** Edit source files. Generate the web, offline and download artifacts through the build. Follow [asset regeneration](docs/development.md#refresh-the-showcase) after changing geometry or examples.

## Verify and publish

- Run [checks appropriate to the change](docs/testing.md). Use `bun fmt`, `bun run lint` and `bun run typecheck`. The full suite is `bun run check:bun`. Run `uv run tests/roundtrip.py` after browser checks for export changes.
- Follow the [commit and privacy guidelines](CONTRIBUTING.md#commits-and-privacy). Use Conventional Commits and include the Codex co-author trailer for Codex work.
- GitHub tracks `main`. Cloudflare Workers Builds publishes `dist/` through the `ambigram-web` Worker on pushes to `main`. Keep local deployments to dry runs. Verify the [production deployment](docs/deployment.md) separately from GitHub Actions.
