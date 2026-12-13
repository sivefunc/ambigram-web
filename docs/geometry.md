[Documentation](README.md) / Geometry

# Geometry

The TypeScript editor passes shape changes to an isolated Web Worker. Manifold's C++ kernel runs as WebAssembly. OpenType outlines are flattened adaptively with a 0.035 mm control-point tolerance. Each glyph uses its own visible height and width. A gap is measured between neighboring ink bounds. Each internal space contributes an extra 0.55 times the letter height. Leading and trailing spaces are trimmed.

## Distribution

Every method maps the longer word, in order, to nonempty consecutive groups in the shorter word. Shared letters remain at their original coordinates. The chooser displays the actual groups and estimated padded area, using a rectangle when no base is selected. The area estimate precedes individual pair edits and excludes bevels and small corner fillets.

| Mode           | Selection rule                                                                                                             |
| -------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Auto (default) | Minimize the number of unanchored pieces in the raw intersections, then padded base area, then the center alignment error. |
| By width       | Minimize squared differences between the ink centers normalized by each word’s span.                                       |
| Balanced       | Use the previous midpoint formula, floor((i + 0.5) k / n) for zero-based position i, short length k and long length n.     |
| Classic        | Give each group floor(n/k) letters and add one to each of the first n mod k groups.                                        |

For HOLA and MEXICO in Archivo Black at 32 mm with 3 mm spacing and a rectangular base, read each column as the side letters that share a front letter.

| Method   | H   | O   | L   | A   |
| -------- | --- | --- | --- | --- |
| Auto     | M   | EX  | IC  | O   |
| Classic  | ME  | XI  | C   | O   |
| Balanced | M   | EX  | I   | CO  |

In Auto, O appears once from the front. It contributes two intersections, O × E and O × X, at different depths. Changing the font, spacing or base can change the winning layout.

The 12-character cap limits the search to 462 contiguous partitions. The worker ranks candidates by area and alignment, then checks for disconnected pieces until a zero-penalty layout is found or the list is exhausted. It skips common endpoints during ranking and reuses intersections by pair of positions. The Auto score precedes support overrides, so editing a post keeps the layout stable. See [distribution.ts](../src/distribution.ts) and [geometry.ts](../src/geometry.ts).

## Solid construction

The builder extrudes each front outline through Y and the matching side outline through X, intersects both solids and unions the results with the selected foundation. The object uses Z up. A letter enters the base or foot by up to 0.34 mm so curved bottoms have a joint. The height setting is the glyph height before this overlap. The app measures the final mesh. The elliptical footprint encloses all pair bounds with padding. The opposing solid cuts the faces visible in each view, which determines material assignment. Horizontal faces inherit the generating surface.

Both 2D silhouettes come from projecting the final geometry. Three.js renders the same triangle mesh, with a low-resolution occupancy texture for soft shading only. Color edits bypass the geometry worker. The renderer sleeps while idle, caches shadow maps between rotations and transfers typed arrays out of the worker without copying their buffers.
