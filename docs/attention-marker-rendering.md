# Attention markers: how they are drawn

For plugins that read `getAttentionMarkersV1()` ([API.md](../API.md)) and want
marks that look similar to the Visit History heatmap. Sections 1–3 make marks
recognizable: keep those. Section 4 (exact sizes) is a starting point: adapt it
to your UI.

## 1. Which markers a note gets

- A note gets a marker when it carries **any** of the marker's `tags`.
- Compare case-insensitively and exactly: `#Decision` matches `#decision`;
  `#decision/done` does not.
- Tags = Obsidian's `getAllTags(cache)` (frontmatter + inline, `#`-prefixed).
  Only plain Markdown notes count: skip Excalidraw drawings (`*.excalidraw.md`).
  `getAllTags` returns tags for them too, but the heatmap never marks them.
- A note can match several markers. Each matched marker is drawn **once**.
- A tile that stands for many notes (a collapsed folder) gets every marker that
  **any** of its notes matches.

## 2. Order

- The API list is already in stacking order: **first = outermost**.
- Filter the list to the matched markers and keep its order. Do not re-sort.
- All marks share one center. Each mark sits inside the previous one.
- The outermost mark has the highest priority. When space is short, drop marks
  from the **innermost** end, never from the middle.

```ts
const isDrawing = file.name.endsWith('.excalidraw.md'); // drawings never get marks
const noteTags = new Set((isDrawing ? [] : getAllTags(cache) ?? []).map((tag) => tag.toLowerCase()));
const marks = api.getAttentionMarkersV1() // outermost first
  .filter((marker) => marker.tags.some((tag) => noteTags.has(tag.toLowerCase())));
```

## 3. Shapes

| Mark | Drawn as |
|------|----------|
| `circle` | Always a **ring** (a stroke, no fill), also when nothing is inside it |
| `square`, innermost | **Filled** square, slightly rounded corners |
| `square` with a mark inside | **Frame** (a stroke, no fill), slightly rounded corners |

"Innermost" means after dropping marks that do not fit.

Every mark has a dark **halo**, `rgba(0, 0, 0, 0.55)` in light and dark themes, so
it stays readable on any background:

- Ring and frame: draw a wider halo stroke first, then the colored stroke on the
  same path. The halo shows on both sides of the color.
- Filled square: fill with the color and stroke the outline with the halo.

Paint outermost first. Text on the tile is painted over the marks.

## 4. Sizes

Sizes are on-screen pixels (zoom does not scale them) and **include the halo**.

**Base size `B`** = size of the innermost mark, and of a mark that is alone:
38% of the tile's shorter side, at least 20 px, at most 64 px.

**The stack grows outward.** All widths are shares of `B`, the same for the whole
stack, so outer marks do not get thicker:

| Width | Share of `B` |
|-------|--------------|
| Ring: colored stroke / halo stroke | 0.12 / 0.24 |
| Frame: colored stroke / halo stroke | 0.08 / 0.12 |
| Filled square: halo stroke | 0.06 |
| Gap between a mark and the one inside it | 0.02 |

The corner radius of a square is 10% of that square's own size.

**Size of an outer mark** = size of the mark inside it + gap + 2 × its own halo
stroke. When a **ring** holds a **square**, first multiply the square's size by √2,
so that its corners fit.

A stroke is centered on its path. To draw a mark of size `S` with halo stroke `H`:
ring radius = `(S − H) / 2`; square side = `S − H`.

**When the stack does not fit** the shorter side minus 3 px padding on each side:

1. Reduce `B` until it fits, but not below 20 px.
2. Still too large: drop the innermost mark and start again with the full `B`.
3. Even the outermost mark alone does not fit (shorter side under 26 px): draw
   nothing.

## 5. Worked examples

Use these to check your implementation (px, square tiles, marks outermost first).
A unit test keeps this table equal to the real layout code.

| Tile | Marks | Drawn | Size | Colored stroke | Halo stroke |
|------|-------|-------|------|----------------|-------------|
| 100 | circle | ring | 38.0 | 4.6 | 9.1 |
| 100 | square | filled square | 38.0 | — | 2.3 |
| 100 | circle ⊃ square | ring | 72.7 | 4.6 | 9.1 |
| 100 | circle ⊃ square | filled square | 38.0 | — | 2.3 |
| 200 | square ⊃ circle ⊃ circle | frame | 112.6 | 5.1 | 7.7 |
| 200 | square ⊃ circle ⊃ circle | ring | 96.0 | 7.7 | 15.4 |
| 200 | square ⊃ circle ⊃ circle | ring | 64.0 | 7.7 | 15.4 |
| 100 | circle ⊃ circle ⊃ circle ⊃ circle ⊃ circle | ring | 94.0 | 3.8 | 7.5 |
| 100 | circle ⊃ circle ⊃ circle ⊃ circle ⊃ circle | ring | 78.3 | 3.8 | 7.5 |
| 100 | circle ⊃ circle ⊃ circle ⊃ circle ⊃ circle | ring | 62.7 | 3.8 | 7.5 |
| 100 | circle ⊃ circle ⊃ circle ⊃ circle ⊃ circle | ring | 47.0 | 3.8 | 7.5 |
| 100 | circle ⊃ circle ⊃ circle ⊃ circle ⊃ circle | ring | 31.3 | 3.8 | 7.5 |
| 40 | square ⊃ circle ⊃ circle | frame | 25.2 | 1.6 | 2.4 |
| 40 | square ⊃ circle ⊃ circle | ring | 20.0 | 2.4 | 4.8 |

`A ⊃ B` = B is inside A. The five-ring example shows a reduced `B`. The last example matches three marks but draws two: the innermost did not fit.
The code behind this page: `AttentionMarkerRule` (matching, order),
`AttentionMarkerLayout` (sizes), `AttentionMarker` (drawing).
