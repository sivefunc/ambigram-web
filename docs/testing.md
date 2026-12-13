[Documentation](README.md) / Testing

# Testing

Run commands from the repository root after `bun install --frozen-lockfile`. Use Bun 1.4.5 and Node.js 24+. Browser checks need Chromium or Chrome. Set `CHROMIUM_PATH` if [the harness](../tests/browser.mjs) cannot find it.

## Quick checks

```sh
bun fmt --check
bun run lint
bun run typecheck
bun test
```

Use `bun fmt` to apply formatting. Run one file with `bun test tests/print.test.ts`. Use `bun run test:watch` while iterating.

## Full verification

```sh
bun run check:bun
uv run tests/roundtrip.py
```

The Bun command checks lint and formatting, runs the curated tests and the glyph sweep, builds both targets and runs Chromium. The second command uses uv to install isolated Python dependencies and validate the files downloaded by the browser tests. Run it after changes to geometry or exports.

| Focus               | Run separately                                     | What to check                                                                                |
| ------------------- | -------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Layout and geometry | `bun test tests/model.test.ts tests/print.test.ts` | Both silhouettes, repeated positions, spacing, triangle orientation and supports             |
| Font coverage       | `bun run sweep`                                    | 13,986 unordered pairs across 21 pinned font fixtures at 32 mm                               |
| Browser             | `bun run build && bun run offline && bun run e2e`  | Clean contexts, legacy drafts, mobile controls, offline behavior and downloads               |
| Export              | `uv run tests/roundtrip.py`                        | A/B dimensions, volume, topology and materials plus strict import of all five gallery models |
| Performance         | `bun run bench`                                    | Warm geometry builds including projections, excluding rendering, startup and editor debounce |

[GitHub Actions](../.github/workflows/regression.yml) uses `npm ci`, Oxlint, Bun formatting, `npm run check` and the independent validators. The browser suite mocks online font responses for repeatability. A passing test does not certify a physical print.

## Check a release

After the full local run, use `URL=https://ambigram.joan.engineer/ bun run e2e` to test the deployed site in a fresh browser context. Run `uv run tests/roundtrip.py` again. It checks the newly downloaded gallery archive alongside the A/B exports from the offline run. Separate builds can order triangles differently, so the release check validates each project and mesh independently.

## Manual smoke test

1. In a fresh context, open the editor. Verify AMOR from the front and LOVE from the side.
2. Drag and resize one letter. Undo once per action. Check the two projections.
3. Apply a texture, inspect a support joint and reopen an exported JSON project.
4. Open the offline build with networking disabled. Verify that a bundled font and 3MF export work.

## Regression data

The glyph sweep uses six offline fonts and 15 Google Fonts from pinned Fontsource development packages. Advent Pro adds a separate case for thin strokes and support joints. After installation, the tests read these files locally. The editor loads [online fonts](editor.md#fonts-and-privacy) on demand.

Add a small case to [cases.ts](../tests/cases.ts) or a focused test. Put anonymized versioned projects in [fixtures/projects](../tests/fixtures/projects/). Tests compare intended outlines to projected areas and check triangle orientation, material visibility and serialized topology.

The [geometry baselines](../tests/golden.json) allow 0.02 mm dimensional and 0.1% volume variation. Inspect the change in both views before intentionally regenerating them with `bun tests/golden.ts`. Review the diff before committing.
