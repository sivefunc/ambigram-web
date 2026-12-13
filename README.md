# Ambigram

[Showcase](https://ambigram.joan.engineer/) · [Open editor](https://ambigram.joan.engineer/editor/) · [AMOR / LOVE](https://ambigram.joan.engineer/editor/?example=amor) · [Print examples](https://ambigram.joan.engineer/Ambigram-collection.zip)

Make a two-word sculpture with perpendicular readings. Run `bun run offline` and open **standalone/Ambigram.html** in a modern browser for a self-contained offline editor. The web build can also run from any static host. Geometry generation, design settings and export processing stay on this device. The optional online font library uses Fontsource and jsDelivr. WebGL 2 enables orbiting. The two vector projections and exports also work without WebGL.

## Website and editor

The web build serves the showcase at `/` and the editor at `/editor/`. **Open editor** resumes your last draft. **Edit example** and **Use this finish** keep a separate draft for each example. Scroll to turn AMOR into LOVE, drag the sculpture or press the turn button. Choose a studio render to open its exact model in the editor. Scroll through the final section to build L♥VE in simulated 0.2 mm layers. The site respects reduced motion preferences.

[Download all five designs](https://ambigram.joan.engineer/Ambigram-collection.zip) for AMOR / LOVE, VIVA / VENEZUELA and three studio models. The archive pairs each editable JSON project with a 3MF for your slicer.

New designs start with **AMOR / LOVE** in Barlow Condensed ExtraBold, with poppy red and forest green letters on a cream capsule. VIVA / VENEZUELA and L♥VE / AMOR are still available in the gallery. **Help → Restore example** loads AMOR / LOVE into the current draft. Undo restores the previous one.

## Make a design

1. Set the front and side words. Each accepts up to 12 characters including repeated internal spaces. Six built-in Google Fonts cover uppercase A–Z and 0–9. Lowercase input is capitalized. Use the smile button to insert ♥ ★ ⚡ ✿ ◆ ☾ in a word or label. Common emoji variants such as ❤️ map to those same printable outlines. Each symbol occupies one position and works offline.
2. Select a color inside each text field. For a first two-color try, use A and B. Open **Typeface** to preview both words in your colors, search by family or style, and select a font. Inter Black and IBM Plex Sans Bold appear first. Use the Google Fonts tab to browse the online catalog or filter by weight. Adjust the letter height or gap in millimetres. Choose Rectangle, Ellipse, Circle, Capsule or Octagon for a shared base. None leaves individual intersections separate.
3. Drag empty space to orbit. Click the hand icon to pan, or use Shift-drag, right-drag, middle-drag or a two-finger drag. Scroll or pinch to zoom. The view cards snap to either reading. **Fit model** appears when zooming crops the object. It fits the entire model without changing the angle. **Reset view** restores the starting angle. Neither control changes the printed size. **2D View** shows both silhouettes of the built solid, including holes, feet and the base. This version targets 90° dual-view sculptures. It does not generate 180° rotational calligraphy.
4. Open **Distribution** to compare groupings. Toggle **Letter supports** to add permanent posts or pads. Choose a placement, then click a letter and use **Edit → Support** to override just that intersection. Try C and 6 in Archivo Black to see the floating piece warning and the fix. Check both readings after changing supports.
5. Open **Print checks** at the bottom right or from the export dialog. Set the intended layer height and extrusion line width. Inspect the first flagged layer from above. Orange marks regions starting over air and blue shows the preceding layer.
6. Export the model. Check it in a slicer for bed fit, minimum feature thickness and removable overhang supports. A connected mesh alone cannot guarantee a successful print. Save separate downloads for each design you want to keep. The last settings persist locally when browser storage is available.

| Export | Contents |
| --- | --- |
| 3MF | One mesh in millimetres with per-triangle base material assignments. Slicers vary in how they import surface colors. Verify filament mapping or paint the surfaces in the slicer. |
| Project JSON | A small, editable Ambigram project with the design, camera and print check parameters. |
| Binary STL | Triangle coordinates intended as millimetres. STL has no unit or color metadata. |
| OBJ + MTL | ZIP containing millimetre coordinates and material colors. Extract both files into the same folder. |
| SVG views | ZIP with true-size front and side silhouettes for inspection or flat artwork. Each is a single-color compound path. |

These are surface colors. The app does not split the object into separate filament volumes or generate printer-specific G-code.

## Personalize a sculpture

With Pan off, drag a letter directly on the 3D model. Its paired reading and permanent supports move together. In a straight front or side view you can move horizontally. Tilt the view to reach both directions on the base. Travel is limited to 40 mm per direction along each base axis. Press Escape during a drag to cancel. Releasing commits one undo step and rebuilds the printable solid.

Click a letter to open the floating inspector on the right, or below the preview on small screens. Pull any corner of the selection to resize the pair around its base, from 40% to 180%. In **Edit**, choose a precise scale or independent front and side colors. The inspector shows the position in millimetres and lets you reset that pair. The base fits the edited bounds. Check both readings after moving a letter, especially when two positions share one glyph. Each repeated pair has its own settings. Changing either word clears individual edits and support overrides. Changing the distribution can hide edits for pairs that are no longer in use.

Choose a palette under **Words** or edit the colors individually. The palette sets both readings and the base. Per-pair colors stay in place. The post and cut swatches inherit the base color until changed.

**Textures** models physical relief before the final union. Choose Ripple, Pleats or Reeds for the letters and separately for round posts. Select Lines, Across or Grid for shallow cuts across the base top. The top grooves leave space around top inscriptions and stop at 0.2 mm deep to preserve contact with the letters. The underside stays flat unless engraved. **Repeat** sets target spacing from 3 to 10 mm. **Relief** sets a target from 0.15 to 0.65 mm. Each pattern adjusts to fit the available space. Letter relief moves both sides of each stroke together. Verify the silhouettes and small details after applying it.

**Textures → Rim texture** offers Smooth, Fluted, Dots and Diamonds. The worker subtracts real shapes around the perimeter of any base. Cuts are up to 0.65 mm deep, shallower on thin bases. They leave the contact face intact and skip the span of each rim inscription. Inspect the result in **3D layers** and in the slicer. These features carry through to STL, 3MF and OBJ. Filament, line width and layer height affect how much detail survives.

Try the [fluted L♥VE project](examples/Love.ambiform.json) or open its 3MF. It has a 12 mm capsule base with “For you ♥” on the rim.

**Engraving** cuts up to eight labels into the actual base. Enter up to 48 printable ASCII characters or supported symbols per label. Use **Add label** and choose the label in the list or select it on the model. Each has its own face, size, depth and position. Choose **Outer rim**, **Top** or **Bottom**. Use **View surface**, then grab the inscription directly on the base. The moving text appears in blue. The top placement view temporarily hides the letters so you can grab a covered inscription. Orbit or use **Return to 3D** to check the actual cut and its clearance. On the rim the horizontal position follows the perimeter. On flat surfaces the text can rotate. The rotated outline can move up to the bevel with 0.12 mm clearance. Existing projects keep their old positions until a label is dragged. Keep labels clear of one another and check opposite cuts on thin plates. The bottom reads from below. Text shrinks to fit the usable area, so check the fitted height, add base margin or increase thickness if needed. Avoid cutting into anchors on the top face. The preview darkens inscriptions by default. Choose **Cuts & engraving** for a separate accent in the preview, 3MF and OBJ.

Try [Studio](examples/Studio.ambiform.json) to see two copies of A × B with separate colors, sizes and positions on a signed capsule base. Download the Studio 3MF for a slicer preview.

## Share or restore a project

Use **Export → Project JSON → Download JSON**. New files end in `.ambigram.json`. Earlier `.ambiform.json` projects still import. To save a draft even when the mesh cannot be generated, use **Import → Save current project as JSON**. You can attach this file to a support request to reproduce the settings. It contains the project name, words and signature in plain text. Review those before sharing.

Choose **Import** and select a file or drop it in the dialog. Check the preview and click **Open project**. Undo restores the previous project. Opening a file loads the referenced typeface, so a first use of an online font may need internet access. Neither the font file nor the mesh is embedded. Geometry and print checks are recalculated by the current app. Version 1 stores millimetre dimensions, colors, font ID and weight, distribution, per-pair post choices, individual transforms and colors, inscriptions, support sizing and color, surface textures, repeat, relief, accent color, base margin, layer height, line width, 2D or 3D mode, grid, pan, zoom and view angles in radians. A rotating model opens paused at the captured angle.

Try [ESIS / ELEC](examples/ESIS-ELEC.ambiform.json) in Advent Pro Black. At 0.2 mm layers and a 0.4 mm line width the current scan finds four thin spots across S × L and S × C. The first is on layer 118, 23.5 mm above the bed. The count includes repeated occurrences across layers. Orange on the thin-region map highlights features that the slicer may omit. Changing line width here changes the estimate only. Match your slicer's settings and inspect its extrusion preview. The [Barlow Condensed ExtraBold variant](examples/ESIS-ELEC-Barlow.ambiform.json) uses an included font and clears the four thin spots at those settings. Review overhangs in both designs.

## Typeface library

Inter Black, IBM Plex Sans Bold, Archivo Black, Montserrat Black, Poppins Black and Barlow Condensed ExtraBold work without a connection.

The picker fetches the [Fontsource catalog](https://fontsource.org/docs/api/fonts) only when browsing Google Fonts or searching. The query requests Google's upright Latin families. The default weight is the heaviest offered by each family. Choosing a weight filters out families that lack it. Search and word rendering happen locally. The list reserves the full scroll height and mounts the visible rows plus a small buffer. Skeletons hold the card positions. Up to six previews load concurrently. Scrolling past an unfinished request cancels it unless another reader still needs it. External services receive the catalog request and requests for selected or nearby font files. The [jsDelivr CDN](https://fontsource.org/docs/getting-started/cdn) supplies static WOFF files. Preview and mesh generation use the same bytes. Some families lack useful outlines for individual characters or need additional supports. Check both readings before printing.

The app keeps up to eight recently applied online faces in browser storage when available. It skips files over 300,000 encoded characters. First use of other fonts requires internet access. Previously saved choices outside the six built-in faces load through the CDN. The remaining WOFFs in tests/fixtures are pinned regression inputs and stay out of both builds. Font licenses for shipped assets are embedded in both distributions.

## Geometry

The TypeScript editor passes shape changes to an isolated Web Worker. Manifold's C++ kernel runs as WebAssembly. OpenType outlines are flattened adaptively with a 0.035 mm control-point tolerance. Each glyph uses its own visible height and width. A gap is measured between neighboring ink bounds. Each internal space contributes an extra 0.55 times the letter height. Leading and trailing spaces are trimmed.

### Distribution

Every method maps the longer word, in order, to nonempty consecutive groups in the shorter word. Shared letters remain at their original coordinates. The chooser displays the actual groups and estimated padded area, using a rectangle when no base is selected. The area estimate precedes individual pair edits and excludes bevels and small corner fillets.

| Mode | Selection rule |
| --- | --- |
| Auto (default) | Minimize the number of unanchored pieces in the raw intersections, then padded base area, then the center alignment error. |
| By width | Minimize squared differences between the ink centers normalized by each word’s span. |
| Balanced | Use the previous midpoint formula, floor((i + 0.5) k / n) for zero-based position i, short length k and long length n. |
| Classic | Give each group floor(n/k) letters and add one to each of the first n mod k groups. |

For HOLA and MEXICO in Archivo Black with the initial dimensions, Auto groups M · EX · IC · O. Classic groups ME · XI · C · O. Balanced groups M · EX · I · CO. Changing font, spacing or base can change the Auto result.

The 12-character cap limits the search to 462 contiguous partitions. The worker ranks candidates by area and alignment, then checks for disconnected pieces until a zero-penalty layout is found or the list is exhausted. It skips common endpoints during ranking and reuses intersections by pair of positions. The Auto score precedes support overrides, so editing a post keeps the layout stable. See [distribution.ts](src/distribution.ts) and [geometry.ts](src/geometry.ts).

### Inspect a joint

Click a letter and choose **3D layers** in the floating inspector, or click a post to inspect its joint directly. The toolbar **Layers** button also opens the inspector. Use the menus to choose a pair and a foot, inner post or pad. Under **Jump to joint**, select the letter stroke or base to see that connection. **Zoom to joint** brings it closer.

The cutaway rotates when you drag. Move the layer slider or step with the arrows. Blue is letter material, teal is support, gray is the base and orange marks the selected overlap at the cut. Toggle **Show above cut** to hide the translucent upper half. **Isolate pair** keeps a cropped section of the real base under the selected letter and hides its neighbors. **Whole model** shows the full base and all letters. **Edit** and **Done** restore the normal view. The cutaway does not modify the exported object.

The worker retains copies of the solids before union. It measures each support's intersection with its own letter and the base in mm³. Overlap height is the distance from the lowest to highest point of a joint. Depth varies across curved strokes. **Joint measurements** shows volumes and the percentage of the support cross section inside the letter or base. The cut normally samples the middle of a layer. When that would miss a thin joint, the jump uses its exact midpoint. These measurements describe geometry only. Actual bonding depends on the print.

Try [ESIS / ELEC at 59 mm](examples/ESIS-ELEC-59mm.ambiform.json). For S × C in position 4, choose Inner post 1. At layer 302 with 0.2 mm layers, 60.3 mm above the bed, about 2.364 mm² of this post intersects the letter. Scrub down to see the gap and jump to the lower joint. The exported 3MF contains no duplicate material at the overlap.

In the [SESISDSD / ELEC example](examples/SESISDSD-ELEC.ambiform.json), inspect the first S × E and select **Inner post**. The post joins two strokes. The lower overlap spans 2.81 mm vertically and the upper spans 1.65 mm. Scrub above both to see why the top layer has no overlap. Switch to **Foot** and choose **Base** to see where the post enters the plate. These actions change only the inspection view.

### Permanent supports and print checks

New designs start with **Auto** and **0 mm lift**. Letters sit directly on the base or bed. Auto skips feet on seated components and still adds permanent posts under raised strokes or detached pieces. When a detached piece has a suitable lower stroke, a downward ray finds it so the post can stop there. At 59 mm in Advent Pro Black, S × E uses one internal post at zero lift. At 0.2 mm layers and 0.4 mm line width this removes an unsupported layer start. Thin features and overhangs still need review.

**Size to each letter** targets 7.5% of each scaled height, rounded to 0.1 mm and limited to 1.2–5 mm. This is a starting estimate. Changing the diameter switches to a manual value for all pairs. Posts inherit the base color until you choose a support color. 3MF and OBJ carry the selected surface colors.

For lifted letters **Auto** samples each component near its lowest point and places a post under each separate footprint. It also checks the mesh for branches that first appear above the feet. It groups adjacent vertices at the same height and looks for groups with no downhill edge. An extra permanent post reaches from a branch to material directly beneath it, or to the base or bed. Auto looks for enough room to bury the circular ends while keeping the first point of the branch supported. Very narrow strokes may still expose a post end. **Feet only** skips those additional posts. **Center post** aims at the middle of the bounding box. **Left corner** and **Right corner** target the front corners of low material. Vertical ray casts locate the actual underside. A missed center falls back to a low foot. **Full pad** uses a rounded plinth and posts for disconnected upper pieces. **No support** seats just that pair directly on the bed or base, lowering its baseline. Mixed heights can alter a shared letter. Inspect both 2D views before exporting. Overrides use the two original letter positions and clear when either word changes.

The worker measures bed contact area and estimates the uniform-density center of mass against the convex hull of contact points for a single part. It flags a margin under 1 mm, contact under 1 mm² and downward faces less than 45° from horizontal totaling over 1 mm². These thresholds are screening heuristics. Print checks also slices the current solid at layer centers. Each region is compared with the previous layer and inset by half the selected line width. A passing inset only means a line fits somewhere within that region. The scan can miss thin tips, partial overhangs and features smaller than a layer.

For a reproducible check, enable supports on A / B in Archivo Black at 32 mm with a 4 mm lift and 2.4 mm posts. With 0.2 mm layers and a 0.4 mm line width, Center leaves both legs starting over air. A corner leaves one. Auto places two posts and removes both unsupported starts. Overhangs still need review. The analysis assumes a flat bed and upright orientation. It does not simulate material strength, cooling, adhesion, infill, bridging or toolpaths. Inspect the exported mesh in your slicer and check printer fit. See [Prusa’s guide to removable support material](https://help.prusa3d.com/article/support-material_1698).

Two supported 3MF examples are included. A / B uses the settings above. HOLA / MEXICO uses 22 mm letters, 2 mm gaps, Archivo Black and Auto supports. Both still have overhangs to check in the slicer.

### Solid construction

The builder extrudes each front outline through Y and the matching side outline through X, intersects both solids and unions the results with the selected foundation. The object uses Z up. A letter enters the base or foot by up to 0.34 mm so curved bottoms have a joint. The height setting is the glyph height before this overlap. The app measures the final mesh. The elliptical footprint encloses all pair bounds with padding. The opposing solid cuts the faces visible in each view, which determines material assignment. Horizontal faces inherit the generating surface.

Both 2D silhouettes come from projecting the final geometry. Three.js renders the same triangle mesh, with a low-resolution occupancy texture for soft shading only. Color edits bypass the geometry worker. The renderer sleeps while idle, caches shadow maps between rotations and transfers typed arrays out of the worker without copying their buffers.

## Development

Bun 1.4.5 is verified for installation, native tests and script execution. Keep Node 24 or newer available for the Node-based tools, including the browser harness. From the project directory run

```sh
bun install --frozen-lockfile
bun run dev
bun test
bun run check:bun
```

For ambigram.joan.engineer, serve the contents of `dist/` at the domain root, including the `editor/` directory and shared `assets/`. The public directory contains the sitemap, robots file, social card, llms.txt and Markdown guides. After changing a sample or its geometry, run `bun scripts/previews.ts` before building. The small preview meshes are generated from the same shapes as the editor. Only the showcase uses the landscape and gallery assets.

Run `bun scripts/studio.ts` to regenerate the download archive and render inputs. For the product stills, follow it with `blender -b --factory-startup -t 6 -P scripts/studio.py`. The Cycles scenes use the mesh and surface colors from the editor. Run `node scripts/demo.mjs` with the development server running, Chromium and FFmpeg installed to refresh the walkthrough.

The complete Bun check includes the pair sweep, web and offline builds, and Chromium tests. Existing npm and CI workflows remain available. The offline build also writes an identical copy at the old `standalone/Ambiform.html` path to retain access to browser drafts saved there.

```sh
npm ci
npm run dev
```

| Command | Purpose |
| --- | --- |
| npm run build | Type-check and create the static web app in dist |
| npm run offline | Produce standalone/Ambigram.html with fonts, worker, engine and license notices embedded |
| npm test | Run the curated geometry and export suite |
| npm run test:watch | Re-run tests during development |
| npm run sweep | Check all 13,986 unordered character/font combinations at 32 mm against known disconnected pairs |
| npm run check | Run both test suites, both builds and browser checks. Set CHROMIUM_PATH if Chrome or Chromium is installed elsewhere. |
| uv run tests/roundtrip.py | After the browser checks, validate the A/B downloads and all five 3MF models in the showcase ZIP using trimesh and strict lib3mf |
| npm run bench | Measure 70 warm geometry builds including projections, excluding rendering, startup and editor debounce |

The regression workflow checks Oxlint and Prettier in addition to the test suites. It runs on pushes and pull requests in GitHub repositories with Actions enabled. Cases in tests/cases.ts cover the 21 pinned font fixtures, unlike lengths, spaces, counters, extremes, bases and all known floating islands. Tests compare silhouettes with the intended outlines using symmetric area difference. They also check oriented edges, nonzero triangles, visibility by material and serialized topology. The original Balanced layout and pad dimension and volume baselines in tests/golden.json allow 0.02 mm and 0.1% respectively. Only regenerate them with `npx tsx tests/golden.ts` following an intentional geometry change and inspect the diff.

## Deployment

Use [Cloudflare Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/) with the existing GitHub repository. [wrangler.jsonc](wrangler.jsonc) defines the static assets and custom domain. The GitHub Actions regression workflow runs separately.

### Connect once

1. In [GitHub installed apps](https://github.com/settings/installations), open **Cloudflare Workers and Pages → Configure**. If repository access is restricted, add **ambigram-web** without removing existing repositories.
2. In [Cloudflare Workers & Pages](https://dash.cloudflare.com/?to=/:account/workers-and-pages), create an application and import that GitHub repository. For an existing Worker, use **Settings → Build → Connect** instead.
3. Enter these settings and select **Save and Deploy**.

| Setting | Value |
| --- | --- |
| Worker name | `ambigram-web` |
| Production branch | `main` |
| Root directory | `/` |
| Build command | `bun install --frozen-lockfile && bun run build:cloudflare` |
| Deploy command | `npx wrangler@4.173.1 deploy` |
| Build variable | `SKIP_DEPENDENCY_INSTALL=1` |

The [build image](https://developers.cloudflare.com/workers/ci-cd/builds/build-image/) supplies Bun. The explicit install selects the Bun lockfile even though npm CI also has a lockfile. Linting, type checking and the Vite build must succeed before Cloudflare runs the deploy command. Only `dist/` is served. Keep credentials out of Git.

### Publish and verify

Once connected, push to `main`. Check for **Workers Builds: ambigram-web** on the pushed commit and inspect the build in Cloudflare. If only GitHub Actions appears, check the app's repository access and the Worker's build connection. Use `bun run deploy:check` for a local dry run. Production releases go through Workers Builds.

Verify the [showcase](https://ambigram.joan.engineer/), [editor](https://ambigram.joan.engineer/editor/), [examples ZIP](https://ambigram.joan.engineer/Ambigram-collection.zip) and [crawler guide](https://ambigram.joan.engineer/llms.txt). Use a fresh browser context to check AMOR / LOVE and a working 3D model. Keep existing drafts intact.

To recover a previous release, check Cloudflare's deployment history for `ambigram-web` and roll back to the last verified version. Recheck both pages and the ZIP.
