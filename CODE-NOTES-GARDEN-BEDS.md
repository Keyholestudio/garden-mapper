# CODE NOTES — Garden Beds
_Last updated: 2026-12-04_

---

## Overview

Garden Beds are closed, filled shapes drawn on the `structLayer`. They are one of the core drawing tools and support three sub-tools: curved freeform, straight freeform, and square (rect). Beds use **full opacity (`FF`)** for hex colour fills — they are meant to look solid, not translucent.

---

## Colour Palette

**Defined in:** `src/hooks/useGardenState.js`

```js
BED_COLOURS = [
  '#8B6340',        // 1. Brown
  '#6D4C1F',        // 2. Dark Brown
  '#C8A96A',        // 3. Sand
  '#9E9E9E',        // 4. Grey
  '#BDBDBD',        // 5. Light Grey
  '#78909C',        // 6. Blue-Grey
  '#TX:soil-brown', // 7. Brown Soil texture
]
```

The `#TX:soil-brown` token is **not a CSS colour** — it's a lookup key into `TEXTURE_MAP`. Konva would render it black if passed raw; the colour change handler intercepts it and routes it through `applyColourOrTexture()` instead.

**Stale TEXTURE_MAP entries** (defined but not in `BED_COLOURS`, removed from picker):
`soil-dark-brown`, `soil-red-mulch`, `soil-cedar-mulch`, `soil-hay` — harmless dead code, no impact.

---

## Texture Map Entry

**Defined in:** `src/hooks/useGardenState.js` → `TEXTURE_MAP`

| Token | File | Label |
|-------|------|-------|
| `#TX:soil-brown` | `/textures/soil-brown.jpg` | Brown Soil |

---

## Sub-Tools & Draw Modes

**State managed in:** `src/hooks/useGardenState.js` → `bedSubTool`  
**Mode routing in:** `src/utils/drawUtils.js` → `isFreeMode()`

| Sub-tool value | Draw mode | Konva shape | Tension |
|---|---|---|---|
| `'curved'` | Freeform click-to-place | `Konva.Line` (closed) | 0.45 |
| `'straight'` | Freeform click-to-place | `Konva.Line` (closed) | 0 |
| `'square'` | Click-drag rect | `Konva.Rect` via `addRectStruct()` | n/a |

`isFreeMode()` returns `true` for `curved` and `straight`, `false` for `square`. This toggles the draw loop in `useDrawTools.js`.

---

## Shape Creation

### Freeform → `closeFreeShape()` (`drawUtils.js`)

Called when user closes a freeform shape (double-tap, or returning to start point).

**Style from `getShapeStyle('bed')`:**
- `fillC = BED_COLOURS[0] + 'FF'` (Brown, fully opaque)
- `strokeC = 'transparent'`, `strokeWidth = 2`, `tension = 0.45`, `closed = true`

**Shape instantiation:**
- If start + end points both snapped to property boundary → `Konva.Path` (SVG hybrid path: curved user points + straight boundary edges via `buildHybridSvgPath()`)
- Otherwise → `Konva.Line` with `points` array, `closed: true`

**Events wired:**
- `click/tap` → `onSelect`
- `dblclick/dbltap` → `onEnterEdit` (enters point-edit mode)
- `dragmove` → grid snap (if grid enabled)

**Stored in `structDataRef`:** `{ type: 'bed', colour, label: 'Garden Bed', tension }`

### Square → `addRectStruct()` (`drawUtils.js`)

Called when user releases a drag in square sub-tool mode.

**Default colour:** `BED_COLOURS[0]`

**Initial fill:**
- Hex colour → `colour + 'FF'` (fully opaque)
- `#TX:` token → `'transparent'` placeholder (Konva can't render token strings; texture applied async)

**Konva.Rect config:**
- `stroke: 'transparent'`, `strokeWidth: 0` — beds have no visible border
- `cornerRadius: 0`
- `draggable: true`

**Events wired:**
- `transform` → live roof tile rebuild (no-op for beds, only relevant for buildings)
- `transformend` → bakes scale into width/height, resets scale to 1
- `click/tap` → `onSelect`
- `dragend` → `tryMergeRects()` (merge with adjacent bed-square if close enough)

**Stored in `structDataRef`:** `{ type: 'bed-square', colour, label: 'Garden Bed', roofRotated: false }`

> Note: freeform beds store `type: 'bed'`; square beds store `type: 'bed-square'`. Both are treated as beds throughout the UI (colour picker, panel labels, etc.).

---

## Colour / Texture Application

### Entry point: `handleColourChange()` in `GardenEditor.jsx` (~L1360)

```
colour === '#TX:hedge'   → applyHedgeTexture()   (hedge only, not beds)
colour starts '#TX:'     → applyColourOrTexture() ← bed texture path
plain hex                → shape.fill(colour + 'FF') directly
```

`alpha = 'FF'` for beds (fully opaque hex fills).

### `applyColourOrTexture()` (`drawUtils.js` ~L264)

Handles all non-roofStrip `#TX:` textures. For beds, only `#TX:soil-brown` currently uses this path.

```
if #TX: token AND in TEXTURE_MAP:
  if roofStrip flag → applyRoofStripTexture() (not beds)
  else:
    load image async
    onload:
      shape.fill(null)
      shape.fillPriority('pattern')
      shape.fillPatternImage(img)
      shape.fillPatternRepeat('repeat')
      shape.opacity(1)       // fixed 2026-12-04: was 0.1
      layer.batchDraw()
else (plain hex):
  shape.fillPriority('color')
  shape.fillPatternImage(null)
  shape.fill(colour + 'FF')
  shape.opacity(1)           // reset added 2026-12-04
  layer.batchDraw()
```

**Bug fixed 2026-12-04 (commit `f1cd658`, lesson G-047):**
`opacity(0.1)` was set during texture load — making the bed 90% transparent. Because `opacity()` is a persistent Konva node property, switching back to a hex colour still appeared transparent. Fixed: texture branch → `opacity(1)`; hex branch → `opacity(1)` reset.

---

## Rect Merge System

`bed-square` participates in `tryMergeRects()`.

**Trigger:** `dragend` on a `bed-square` rect.  
**Condition:** Rect is within ~32px of another `bed-square` rect or existing group.  
**Result:** Both rects wrapped in a `Konva.Group`, up to `MAX_GROUP = 4` per group.  
**Group entry in `structDataRef`:** `{ isGroup: true, type: 'bed-square', ... }`

Colour picker targets the group's `structDataRef` entry. Whether individual rect fills update on group colour change is **not yet fully traced**.

---

## Save / Load

Saved in standard struct format via `useSaveLoad.js`. `colour` field stores hex or `#TX:` token. On load, `applyColourOrTexture()` is called to restore textures.

**Unknown:** Exact texture-restore path on load not fully traced. If a bed loads with no fill, check whether `applyColourOrTexture` is being called on load for `bed` and `bed-square` types.

---

## Key Files

| File | Role |
|------|------|
| `hooks/useGardenState.js` | `BED_COLOURS`, `TEXTURE_MAP`, `bedSubTool` state |
| `utils/drawUtils.js` | `isFreeMode()`, `closeFreeShape()`, `addRectStruct()`, `applyColourOrTexture()`, `tryMergeRects()`, `getShapeStyle()` |
| `components/GardenEditor.jsx` | `handleColourChange()` |
| `components/MobileSheet.jsx` | Mobile colour picker swatch UI |
| `components/RightPanel.jsx` | Desktop colour picker swatch UI |
| `hooks/useDrawTools.js` | Sub-tool → draw loop wiring |
