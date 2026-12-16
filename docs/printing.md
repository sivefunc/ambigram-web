[Documentation](README.md) / Printing

# Prepare a print

Start with **Auto** supports and **0 mm lift**. Select **Print checks** at the bottom right or in the export dialog. Match the layer height and line width to your slicer. After export, review the actual toolpaths, bed fit and overhangs.

## Choose a support

Posts and pads stay in the finished print. At zero lift, seated letters touch the base or bed. Auto can still insert a short post between two strokes. It traces downward to the nearest suitable stroke, base or bed. In Advent Pro Black at 59 mm, S × E uses one internal post at zero lift. At 0.2 mm layers and 0.4 mm line width this removes an unsupported start.

For lifted letters, Auto samples each component near its lowest point, then checks branches with no downhill edge. A thin stroke can expose the end of a post.

| Placement            | Use                                                                                 |
| -------------------- | ----------------------------------------------------------------------------------- |
| Auto                 | Support separate footprints and raised strokes.                                     |
| Feet only            | Keep the feet and check raised strokes in the slicer.                               |
| Center post          | Aim for the middle of the bounding box. A miss falls back to a low foot.            |
| Left or right corner | Target the front corner of low material.                                            |
| Full pad             | Use a rounded plinth and posts for disconnected upper pieces.                       |
| No support           | Seat the pair directly on the bed or base. Check its new baseline in both readings. |

Select a pair and choose **Edit → Support** for an override. The two letter positions identify that override. Editing a word clears it. **Size to each letter** targets 7.5% of the scaled height, rounded to 0.1 mm and limited to 1.2–5 mm. Entering a diameter switches to a shared manual size.

Auto keeps each inner post inside the strokes it joins, ridges included. At zero lift this also covers each post under a detached piece. With lift, the feet keep the selected diameter. Where a stroke is too thin, that post narrows, down to 1.2 mm, and the pair reports its smallest diameter. If the stroke below cannot hold even that, the post passes it and stands on a lower stroke or the base. A start narrower than 1.2 mm can still leave part of the post exposed.

## Inspect a joint

Click a post, or select a letter and open **3D layers**. Pick a pair and a foot, inner post or pad. Use **Jump to joint** and **Zoom to joint** to find a connection. Drag to orbit. Step through layers with the arrows or slider.

Blue shows the letters, teal the supports and gray the base. Orange marks overlap at the cut. Toggle **Show above cut** to hide the translucent upper half. **Isolate pair** retains a cropped section of the base. **Whole model** shows every letter. Inspection leaves the export unchanged.

The worker measures intersections before merging the solids. **Joint measurements** reports the shared volume in mm³ and the percentage of the post cross section inside the letter or base. Overlap height spans the lowest and highest points of the joint. On curves, depth varies across the post. Cuts normally sample layer centers. A jump to a thin joint can use its exact midpoint.

- [S × C at 59 mm](../tests/fixtures/projects/inner-posts.ambigram.json) · Select pair 4 and Inner post 1. At layer 302 with 0.2 mm layers, about 2.364 mm² overlaps the letter at 60.3 mm.
- [STARDUST / ECHO · S × E with two joints](../tests/fixtures/projects/unequal-words.ambigram.json) · Select the first pair and its inner post. Its lower overlap spans 2.81 mm vertically and its upper overlap spans 1.65 mm. Switch to **Foot → Base** to inspect the plate connection.

## Read the checks

| Warning                | What to check                                                                                                                                               |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Separate parts         | Look for a floating piece. Try C / 6 in Archivo Black with and without Auto.                                                                                |
| Bed contact or balance | The check flags contact below 1 mm² or a tipping margin below 1 mm. It assumes uniform density and uses the convex hull of contact points.                  |
| Overhangs              | More than 1 mm² faces down at less than 45° to horizontal. Review bridges and [removable supports](https://help.prusa3d.com/article/support-material_1698). |
| Unsupported starts     | Orange marks a region starting over air. Blue shows the previous layer. A connected model can still fail here.                                              |
| Thin regions           | The region disappears when inset by half the line width. Try a heavier face or thicker post.                                                                |

The scan assumes an upright print on a flat bed. It can miss narrow tips, partial overhangs and details smaller than a layer. Joint measurements cannot predict bonding, strength, cooling, adhesion or infill.

**Try it.** For A / B in Archivo Black at 32 mm, set 4 mm lift and 2.4 mm posts. With 0.2 mm layers and 0.4 mm lines, Center leaves both legs starting in air. A corner leaves one. Auto adds two posts and clears both starts.

With the same profile, [OSOS / BLOC](../tests/fixtures/projects/thin-strokes.ambigram.json) has four thin regions across S × L and S × C, starting at layer 118, 23.5 mm above the bed. The count includes repeated occurrences across layers. The [Barlow version](../tests/fixtures/projects/thick-strokes.ambigram.json) clears them. Changing the line width in the editor changes the estimate only.

## Export formats

| Format                                    | Contents                                                                                     |
| ----------------------------------------- | -------------------------------------------------------------------------------------------- |
| 3MF                                       | Millimeter mesh with per-triangle surface materials. Verify filament mapping in your slicer. |
| Binary STL                                | Coordinates intended as millimeters. The format omits units and colors.                      |
| OBJ + MTL                                 | Mesh and material colors. Extract both files into one directory.                             |
| SVG                                       | Two true-size, single-color compound paths for front and side views.                         |
| [Project JSON](editor.md#save-and-reopen) | Editable settings, camera and print profile.                                                 |

Colors describe surfaces. For multicolor printing, check how the slicer maps them to filament or paint them there. Use the slicer to generate printer-specific G-code.
