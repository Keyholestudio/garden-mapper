# CODE NOTES — Decks
_Last updated: 2026-12-04_

---

## Overview

Decks are closed, filled shapes drawn on the `structLayer`. They live under the **Building** tool (`currentMode === 'building'`), not the Beds tool. They support three sub-tools: curved freeform, straight freeform, and square (rect). Unlike beds, decks use **semi-transparent (`CC`)** hex fills and have a visible dark border stroke.

---

## Colour Palette

**Defined in:** `src/hooks/useGardenState.js`

```js
DECKING_COLOURS = [
  '#C8A96A',               // 1. Light Wood
  '#A0785A',               // 2. Mid Wood
  '#8B6340',               // 3. Brown
  '#D4A96A',               // 4. Golden
  '#6D4C41',               // 5. Dark Wood
  '#TX:deck-medium-brown', // 6. Medium Brown Planks texture
  '#TX:deck-dark-brown',   // 7. Dark Brown Planks texture
  '#TX:deck-cedar',        // 8. Cedar Planks texture
]
```

The `#TX:` tokens are **not CSS colours** — they are lookup keys into `TEXTURE_MAP`. The colour change handler intercepts them and routes through `applyColourOrTexture()`.

---

## Texture Map Entries

**Defined in:** `src/hooks/useGardenState.js` → `TEXTURE_MAP`

| Token | File | Label |
|-------|------|-------|
| `#TX:deck-medium-brown` | `/textures/deck-medium-brown.jpg` | Medium Brown Planks |
| `#TX:deck-dark-brown` | `/textures/deck-dark-brown.jpg` | Dark Brown Planks |
| `#TX:deck-cedar` | `/textures/deck-cedar.jpg` | Cedar Planks |

---

## Sub-Tools & Draw Modes

**State managed in:** `src/hooks/useGardenState.js` → `buildingSubTool`  
**Mode routing in:** `src/utils/drawUtils.js` → `isFreeMode()`

Decks are a sub-tool of the Building mode:

| Sub-tool value | Draw mode | Konva shape | Tension |
|---|---|---|---|
| `'deck-curved'` | Freeform click-to-place | `Konva.Line` (closed) | 0.45 |
| `'deck-straight'` | Freeform click-to-place | `Konva.Line` (closed) | 0 |
| `'deck'` | Click-drag rect | `Konva.Rect` via `addRectStruct()` | n/a |

`isFreeMode()` explicitly checks `buildingSubTool === 'deck-curved' || buildingSubTool === 'deck-straight'` to enable the draw loop.

---

## Shape Creation

### Freeform → `closeFreeShape()` (`drawUtils.js`)

Called when user closes a freeform shape (double-tap, or returning to start point).

**Type assignment:** `isDeckFree` flag is true when `currentMode === 'building'` and sub-tool is `deck-curved` or `deck-straight` → `type = 'deck'`, `label = 'Deck'`

**Style from `getShapeStyle('deck')`:**
- `fillC = DECKING_COLOURS[0] + 'CC'` (Light Wood, semi-transparent)
- `strokeC = '#3A2A10'` (dark brown border), `strokeWidth = 2`, `tension = 0.45`, `closed = true`

**Shape instantiation:**
- If start + end points both snapped to property boundary → `Konva.Path` (SVG hybrid path)
- Otherwise → `Konva.Line` with `points` array, `closed: true`

**Events wired:**
- `click/tap` → `onSelect`
- `dblclick/dbltap` → `onEnterEdit` (enters point-edit mode)
- `dragmove` → grid snap (if grid enabled)

**Stored in `structDataRef`:** `{ type: 'deck', colour, label: 'Deck', tension }`

### Square → `addRectStruct()` (`drawUtils.js`)

Called when user releases a drag in the `deck` square sub-tool.

**Default colour:** `DECKING_COLOURS[0]`

**Initial fill:**
- Hex colour → `colour + 'CC'` (semi-transparent)
- `#TX:` token → `'transparent'` placeholder (texture applied async)

**Konva.Rect config:**
- `stroke: '#3A2A10'`, `strokeWidth: 2` — decks have a visible dark brown border
- `cornerRadius: 0`
- `draggable: true`

**Events wired:**
- `transform` → live roof tile rebuild (no-op for decks)
- `transformend` → bakes scale into width/height, resets scale to 1
- `click/tap` → `onSelect`
- `dragend` → `tryMergeRects()` (merge with adjacent deck rect if close enough)

**Stored in `structDataRef`:** `{ type: 'deck', colour, label: 'Deck', roofRotated: false }`

> Note: both freeform and square decks store `type: 'deck'` (unlike beds which use `'bed'` vs `'bed-square'`).

---

## Colour / Texture Application

### Entry point: `handleColourChange()` in `GardenEditor.jsx` (~L1360)

```
colour starts '#TX:'  → applyColourOrTexture() ← deck texture path
plain hex             → shape.fill(colour + 'CC') directly
```

`alpha = 'CC'` for decks (semi-transparent hex fills).

### `applyColourOrTexture()` (`drawUtils.js` ~L264)

Handles all non-roofStrip `#TX:` textures. All three deck texture tokens go through this path.

```
if #TX: token AND in TEXTURE_MAP:
  if roofStrip flag → applyRoofStripTexture() (not decks)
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
  shape.fill(colour + 'CC')
  shape.opacity(1)           // reset added 2026-12-04
  layer.batchDraw()
```

**Bug fixed 2026-12-04 (commit `f1cd658`, lesson G-047):**
`opacity(0.1)` was set during texture load, making the deck nearly invisible. `opacity()` is a persistent Konva node property — switching back to a hex colour still appeared transparent. Fixed: texture branch → `opacity(1)`; hex branch → `opacity(1)` reset.

---

## Rect Merge System

`deck` (square) participates in `tryMergeRects()`.

**Trigger:** `dragend` on a deck rect.  
**Condition:** Rect is within ~32px of another `deck` rect or existing group.  
**Result:** Both rects wrapped in a `Konva.Group`, up to `MAX_GROUP = 4` per group.  
**Group entry in `structDataRef`:** `{ isGroup: true, type: 'deck', ... }`

Colour picker targets the group's `structDataRef` entry. Whether individual rect fills update on group colour change is **not yet fully traced**.

---

## Save / Load

Saved in standard struct format via `useSaveLoad.js`. `colour` field stores hex or `#TX:` token. On load, `applyColourOrTexture()` is called to restore textures.

**Unknown:** Exact texture-restore path on load not fully traced. If a deck loads with no fill, check whether `applyColourOrTexture` is being called for `type: 'deck'` on load.

---

## Key Files

| File | Role |
|------|------|
| `hooks/useGardenState.js` | `DECKING_COLOURS`, `TEXTURE_MAP`, `buildingSubTool` state |
| `utils/drawUtils.js` | `isFreeMode()`, `closeFreeShape()`, `addRectStruct()`, `applyColourOrTexture()`, `tryMergeRects()`, `getShapeStyle()` |
| `components/GardenEditor.jsx` | `handleColourChange()` |
| `components/MobileSheet.jsx` | Mobile colour picker swatch UI |
| `components/RightPanel.jsx` | Desktop colour picker swatch UI |
| `hooks/useDrawTools.js` | Sub-tool → draw loop wiring |
