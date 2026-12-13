[Documentation](README.md) / Editor

# Make your first sculpture

Open the [editor](https://ambigram.joan.engineer/editor/) and select **Front view**, then **Side view**. A new draft reads AMOR in red and LOVE in green. The letters use Barlow Condensed ExtraBold on a cream capsule. **Help → Restore example** loads this design. Undo returns to your previous draft.

The [showcase](https://ambigram.joan.engineer/) lets you scroll or drag to turn the model. **Open editor** resumes your last draft. **Edit example** and **Use this finish** keep separate drafts for each example.

## Words and fonts

1. Enter up to 12 characters per word. Words can have different lengths. Repeated internal spaces count. The editor capitalizes lowercase letters.
2. Use the smile button for ♥ ★ ⚡ ✿ ◆ ☾. Common emoji variants such as ❤️ map to those printable outlines. Each occupies one position and works offline.
3. Pick **Typeface** to preview both words in their colors. Search by family or style. Inter Black and IBM Plex Sans Bold appear first. The Google Fonts tab lets you filter by weight.
4. Adjust height and spacing in millimeters. **Distribution** compares the [letter groupings](geometry.md#distribution). Check both readings after changing the layout.

## Move around

| Action               | Control                                                                           |
| -------------------- | --------------------------------------------------------------------------------- |
| Orbit                | Drag empty space.                                                                 |
| Pan                  | Select the hand, Shift-drag, right-drag, middle-drag or drag with two fingers.    |
| Zoom                 | Scroll or pinch.                                                                  |
| Recenter             | Use **Fit model** when the view is cropped. **Reset view** also resets the angle. |
| Check the silhouette | Select **2D View** to see both projections, including holes, feet and the base.   |

The camera changes only your view. WebGL 2 enables 3D orbiting. The two projections and exports also work without WebGL.

## Edit a letter

Turn off Pan and drag a letter. Its paired reading and permanent supports move together. Tilt the view to move along both base axes. Travel is limited to 40 mm per direction along each axis. Escape cancels a drag. Releasing commits one undo step.

Click a letter to open its inspector. Pull any corner to resize the pair around its base, from 40% to 180%. **Edit** gives you a precise scale, independent front and side colors, support placement and a reset. The base fits the edited bounds.

Repeated letters have separate settings. When two positions share one glyph, moving one can change the other reading. Changing a word clears individual edits and support overrides. Changing the distribution can hide edits for pairs that are no longer in use.

## Finish the surface

Choose a palette under **Words** or edit the colors individually. The palette sets both readings and the base while preserving pair overrides. Posts and cuts inherit the base color until you change their swatches.

Choose Rectangle, Ellipse, Circle, Capsule or Octagon for a shared base. **None** leaves individual intersections separate.

| Surface                 | Patterns               | Effect                                                                              |
| ----------------------- | ---------------------- | ----------------------------------------------------------------------------------- |
| Letters and round posts | Ripple, Pleats, Reeds  | Set each surface independently. Both sides of a letter stroke move together.        |
| Base top                | Lines, Across, Grid    | Grooves stop at 0.2 mm and leave space around top inscriptions.                     |
| Rim                     | Fluted, Dots, Diamonds | Cuts follow the perimeter and skip each inscription. Thin bases get shallower cuts. |

**Smooth** removes a pattern. **Repeat** sets spacing from 3 to 10 mm. **Relief** targets 0.15 to 0.65 mm of depth, adjusted to fit. The geometry carries through to STL, 3MF and OBJ. Check both readings and the sliced detail.

## Engrave the base

Use **Add label** for up to eight labels. Each holds up to 48 printable ASCII characters or supported symbols and has its own face, size, depth and position.

- Choose **Outer rim**, **Top** or **Bottom**. Select **View surface** and drag the blue inscription. The top view temporarily hides the letters.
- Rim labels follow the perimeter. Flat labels can rotate and move to within 0.12 mm of the bevel. Bottom labels read from below.
- Text shrinks to fit. If it gets too small, add base margin or thickness. Check that labels avoid each other, opposite cuts and letter anchors.
- Use **Return to 3D** to inspect the cut. **Cuts & engraving** sets the accent color for the preview, 3MF and OBJ.

Try the [engraved heart](../tests/fixtures/projects/Love.ambiform.json) or [two independently edited pairs](../tests/fixtures/projects/Studio.ambiform.json).

## Save and reopen

**Export → Project JSON → Download JSON** saves an editable `.ambigram.json` file. If geometry fails, use **Import → Save current project as JSON**. Check the project name, words and labels before sharing the file.

Drop a project into **Import**, review it and choose **Open project**. Undo restores the previous design. Older `.ambiform.json` files still work. Version 1 stores the design, font reference, pair edits, inscriptions, support and texture controls, print profile and camera. A rotating model opens paused. The app rebuilds the mesh and print checks on import.

## Fonts and privacy

Drafts stay in the current browser and origin. Save JSON to move between domains or the offline file. Geometry and export processing happen locally.

Inter Black, IBM Plex Sans Bold, Archivo Black, Montserrat Black, Poppins Black and Barlow Condensed ExtraBold are bundled. All cover A–Z and 0–9.

Browsing or searching Google Fonts requests upright Latin families from [Fontsource](https://fontsource.org/docs/api/fonts). The picker defaults to each family's heaviest weight. Search and word rendering happen locally. The virtualized list shows placeholders while loading up to six previews concurrently. It cancels obsolete requests when no other reader needs them.

[jsDelivr](https://fontsource.org/docs/getting-started/cdn) supplies WOFF files for selected and nearby fonts. Preview and mesh generation use the same bytes. The browser caches up to eight recent online faces, skipping files over 300,000 encoded characters. A project stores a font reference, so reopening it may need a connection.

Next, [inspect supports and prepare an export](printing.md).
