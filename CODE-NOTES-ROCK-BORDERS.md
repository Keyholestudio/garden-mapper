# CODE NOTES — Rock Border Tool
_Authoritative reference. Update whenever rock border code changes._
_Last updated: 2026-12-04_

---

## 1. What Rock Border Is

A decorative border drawn as a sequence of stone images tiled along a user-drawn line.
Lives under the **Borders** menu (`currentMode = 'fences'`).

| Sub-tool | `fenceType` | `fenceSubTool` | `d.type` |
|---|---|---|---|
| Straight Border | `'rock-border'` | `'rock-border-straight'` | `'rock-border'` |
| Curved Border | `'rock-border'` | `'rock-border-curved'` | `'rock-border'` |

---

## 2. CDN Architecture — Critical Rule for All Image Loading

**How Android asset delivery works:**
- `deploy-android.bat` **deletes the entire `stickers/` folder** from the APK before install (added Nov 6 2026, commit `626019b`)
- Stickers load at runtime from Vercel CDN: `https://app.gardenmapper.ca/stickers/...`
- `cdnUtils.js` exports `stickerSrc(path)`: prepends CDN base on native, no-op on web
- **All image paths in this file must go through `stickerSrc()`** — both for `loadRockImage()` calls and HTML `<img src=...>` elements in panels
- `_imgCache` keys are the full URL — load path and lookup path must match exactly or you get a silent cache miss

**Audit command:** `Select-String -Path src/utils/rockBorderUtils.js -Pattern "'/stickers/"`
Should return 0 results. Any raw path is a bug.

**Diagnosis technique:** When something works on web but not Android, `git log --oneline -- app/deploy-android.bat` shows when pruning was introduced. That commit is the root cause anchor.

---

## 3. All Source Files Involved

| File | Role |
|---|---|
| `app/src/utils/rockBorderUtils.js` | ALL rock border + picket fence logic lives here |
| `app/src/utils/drawUtils.js` | `closeFreeShape()` → triggers `buildRockBorderGroup()` on placement |
| `app/src/components/GardenEditor.jsx` | `handleRockVariantChange`, `handleRockSpacingChange`, `drawRockBorders` call sites |
| `app/src/components/MobileSheet.jsx` | Rock Border panel (stone type picker + spacing controls) |
| `app/src/components/RightPanel.jsx` | Desktop equivalent |
| `app/src/hooks/useSaveLoad.js` | Save/load: `buildRockBorderGroup()` called on load |
| `app/src/hooks/useDrawTools.js` | Point editing (`onEnterEdit` wires to rock border shape) |

---

## 3. The Konva Shape Structure

**Rock border = `Konva.Group`** (id = structId), containing:
- One invisible `Konva.Line` (hit target, id = same structId, `hitStrokeWidth: 40`, `stroke: rgba(0,0,0,0)`)
- Zero or more `Konva.Image` stones (added/replaced by `addStonesToGroup()`)

The Group is what Konva drags. The hitLine absorbs taps/clicks.
The stone Images have `listening: true` so they bubble clicks up to the Group.

---

## 4. structDataRef Entry

```js
{
  type: 'rock-border',
  label: 'Rock Border',
  colour: '#888888',       // visual guide only — not used for rendering; stones use images
  rockVariant: 'grey-river', // which stone image set to use (see ROCK_SRCS below)
  rockSpacing: null,         // null = use default (-0.15); slider sets this directly
  tension: 0 or 0.4,        // 0 = straight, 0.4 = curved
}
```

---

## 5. Image Cache — `_imgCache` (rockBorderUtils.js)

Single shared `_imgCache` object for ALL images in this file (rock border AND picket fence).
Key = image src URL. Value = HTMLImageElement.

**Variants and their sources (`ROCK_SRCS`):**
```
'grey-river'       → decor_rock-white_L_CA-US-FR-GB-AU.webp     ← DEFAULT
'river-stone'      → decor_rock-small_M_CA-US-FR-GB-AU.webp
'brown-rock'       → decor_rock-medium_L_CA-US-FR-GB-AU.webp
'grey-rock'        → decor_rock-large_XL_CA-US-FR-GB-AU.webp
'stepping-stone'   → decor_rock-brown_L_CA-US-FR-GB-AU.webp
'stepping-stone-2' → decor_rock-flat_L_CA-US-FR-GB-AU.webp
'mixed-natural'    → cycles: rock-small, rock-medium, rock-large, rock-white (4 images)
'mixed-sandstone'  → cycles: rock-brown, rock-flat (2 images)
// Legacy keys (backward compat with old saves):
'grey', 'brown', 'white', 'mixed'
```

**Loading functions:**
- `loadRockImage(src)` — Promise, caches on load. Also has synchronous check (`img.complete`) for already-loaded browser images
- `getRockImageCached(variant)` — synchronous, returns null if not yet loaded
- `loadMixedNaturalImages()` / `loadMixedSandstoneImages()` — load all images for mixed variants

---

## 6. Stone Rendering — `addStonesToGroup(group, flatPoints, tension, variant, id, Konva, spacingOverride)`

**Requires images already in cache.** Returns early (no-op) if `getRockImageCached()` returns null.

Steps:
1. Removes all existing `Konva.Image` children from group (keeps hitLine)
2. Calls `computeStonePositions()` → arc-length sampled positions along the curve
3. Adds one `Konva.Image` per position, randomly rotated (seeded PRNG keyed to structId for stability)
4. For mixed variants: assigns a random rock image to each stone using seeded RNG (deterministic pattern)
5. Moves hitLine to top (so it stays tappable above stone images)

---

## 7. Position Computation — `computeStonePositions(flatPoints, tension, type, spacingOverride)`

Uses Catmull-Rom interpolation to build a dense path, then arc-length samples along it.
Stone spacing = `stoneSize * (1 - overlap)`.

Preset for `'rock-border'`:
```js
{ stoneSize: 28, overlap: -0.15 }  // default spacing
```
`spacingOverride` replaces the overlap value when user has used the spacing slider.

---

## 8. Build Path (Placement)

`closeFreeShape()` in `drawUtils.js`:
```
fenceType === 'rock-border' → isRockBorder = true
→ buildRockBorderGroup({ id, flatPoints, tension, variant: 'grey-river', spacingOverride: null, ... })
→ structLayer.add(group)
→ group.moveToTop()
→ structLayer.batchDraw()
→ onSelect(id, group)      ← selects immediately so panel opens
→ onModeChange('select')   ← triggers drawRockBorders() scan in GardenEditor
```

**On first placement:** `buildRockBorderGroup()` tries to load the image async:
```js
loadRockImage(src).then(img => {
  addStonesToGroup(...)
  group.getLayer()?.batchDraw()
  if (onReady) onReady(group)
})
```
This is an async `img.onload`-equivalent (resolved from `loadRockImage` Promise). `group.getLayer()?.batchDraw()` is called after load. **Potential Android issue:** if this `then()` callback's `batchDraw()` suffers the same Konva-event-context failure as buildings/hedges, stones won't appear on first placement on Android.

Then `onModeChange('select')` fires, which calls `drawRockBorders()`. That function also awaits the image and calls `addStonesToGroup()` + `structLayer.batchDraw()`. This is a React callback context — so if the Promise resolves there, it should work.

---

## 9. `drawRockBorders()` — The Redraw Function

```
async function drawRockBorders(structLayer, structDataRef, Konva)
```
Called from GardenEditor.jsx at:
- `onModeChange('select')` line 907 — after any shape placement
- `handleRockVariantChange` line 1481 — after stone type change
- Garden load line 2099
- `handleLayerMove` line 2173
- `handleDuplicateStruct` line 2206

This is the **authoritative renderer** for rock borders. It:
1. Iterates all `d.type === 'rock-border'` entries
2. `await loadRockImage(src)` for each — image loads or returns from cache
3. Normalizes hitLine position (absorbs x/y drift to 0,0)
4. Calls `addStonesToGroup()` to rebuild stone images
5. `group.moveToTop()`
6. `structLayer.batchDraw()` (once, after all entries processed)

---

## 10. Save/Load

**Save** (useSaveLoad.js): rock border saves as:
```js
{ id, type: 'rock-border', points: flatPoints, lx, ly, tension, rockVariant, rockSpacing, colour }
```
(Group x/y → `lx`/`ly`; hitLine points are in group-local space)

**Load** (useSaveLoad.js line ~513):
```js
buildRockBorderGroup({ id, flatPoints: entry.points, tension, variant: entry.rockVariant || 'grey-river', spacingOverride: entry.rockSpacing ?? null, x: lx+dX, y: ly+dY, ... })
structLayer.add(group)
// NO drawRockBorders call here — that happens in GardenEditor after load (line 2099)
```

---

## 11. Panel Rendering (MobileSheet)

Dispatch: `d.type === 'rock-border'` → dedicated Rock Border panel.
- 8 stone variant swatches (image thumbnails)
- Spacing slider (◀ ↻ ▶ buttons, step 0.1, range -1.5 → 0.25)
- Edit Shape, Copy, Lock, Forward/Back, Transparent, Delete

Variant change → `onRockVariantChange(variant)` → GardenEditor `handleRockVariantChange` →
  `d.rockVariant = variant` → `drawRockBorders()` → redraws all rock borders.

Spacing change → `onRockSpacingChange(spacing)` → GardenEditor `handleRockSpacingChange` →
  `d.rockSpacing = spacing` → `drawRockBorders()`.

---

## 12. Root Cause — Rock Border + Picket Fence Images Not Populating on Android (FIXED 2026-12-04)

**Root cause:** `rockBorderUtils.js` used raw `/stickers/...` paths directly for all image URLs. On Android, the deploy script (`deploy-android.bat`) **prunes the entire stickers folder from the APK** — stickers are served from Vercel CDN at runtime, not bundled. The raw paths resolved to `file:///android_asset/public/stickers/...` which doesn't exist → silent 404 → images never load.

**All other sticker loading** in the app goes through `stickerSrc()` from `cdnUtils.js`, which prepends `https://app.gardenmapper.ca` on native. `rockBorderUtils.js` was the only file that bypassed this.

**Fix (commit `19563d8`):** Import `stickerSrc` from `cdnUtils` and apply it in all 5 functions that construct image URLs: `getRockSrc()`, `getRockImageCached()`, `getPicketSrc()`, `getPicketImageCached()`, `loadMixedNaturalImages/getMixedNaturalImages/loadMixedSandstoneImages/getMixedSandstoneImages`. On web `stickerSrc()` is a no-op.

**Lesson:** Any file that loads sticker images must use `stickerSrc()`. The deploy script prunes stickers — never assume `/stickers/` paths work on Android.

---

## 13. Panel UI Images (Stone Picker Swatches) — Also Needed CDN Fix

The stone type picker in MobileSheet and RightPanel renders `<img>` HTML elements for each variant thumbnail. These also used raw `/stickers/...` paths — same pruned-APK failure.

**Fix (commit `9136a09`):** Applied `stickerSrc()` to all `src` values in both `MobileSheet.jsx` and `RightPanel.jsx` rock border panels. `stickerSrc` was already imported in MobileSheet; added import to RightPanel.

**Picket fence panel:** NOT affected. `PICKET_VARIANTS` in `useGardenState.js` uses plain hex `colour` values for swatches — no image URLs, no CDN issue.

---

## 14. Historical Issue Note (pre-fix)

**Symptom:** Rock border placed but no stones visible. Stone picker swatches may also be missing images.

**Likely root cause:** `buildRockBorderGroup()` calls `loadRockImage(src).then(...)` from inside `closeFreeShape()`, which is called from a Konva touch/mouseup event handler. The `.then()` callback calls `group.getLayer()?.batchDraw()`. On Android WebView, this may be the same failure mode as L125 (async callback from Konva-event context, batchDraw silently fails).

**However:** `onModeChange('select')` immediately follows and calls `drawRockBorders()` from React context — which also awaits the image and calls `addStonesToGroup()`. If the image URL is reachable and the webp loads, this React-context redraw should work.

**To investigate:** Whether `drawRockBorders()` in `onModeChange` is actually completing. The images are `.webp` stickers served from Vercel CDN (not local `file:///android_asset/`), so loading them on Android requires network. If the device is offline or the CDN call is slow, images won't be in cache when `drawRockBorders` runs.

**Stone picker images not showing:** These are `<img src=...>` HTML elements in MobileSheet — same sticker webp paths. If those are missing on Android too, the CDN path is the issue (images not loading from Vercel). If the stone picker images ARE there but the canvas stones aren't, it's a batchDraw issue.

---

## 13. Shared Code with Picket Fence (Important)

Both rock border AND picket fence live entirely in `rockBorderUtils.js` and share:
- `_imgCache` — same cache object
- `loadRockImage()` — used by picket fence (`loadPicketImage` is an alias)
- `computeStonePositions()` — used by both (different presets)
- `buildDensePath()`, `buildArcLengthTable()`, `sampleAtDist()` — shared geometry

**They do NOT share:**
- `buildRockBorderGroup()` vs `buildPicketFenceGroup()` — separate builders
- `addStonesToGroup()` vs `addPicketsToGroup()` — separate renderers
- `drawRockBorders()` vs `drawPicketFences()` — separate async draw functions
- `structDataRef` fields: rock uses `rockVariant`/`rockSpacing`, picket uses `picketVariant`
- Panel rendering: separate `d.type` checks in MobileSheet (`'rock-border'` vs `'picket-fence'`)

---

## 14. What Does NOT Touch Rock Borders

- `handleColourChange` — has no rock-border case; colour is decorative only
- `applyHedgeTexture`, `applyRoofStripTexture`, `applyPathTexture` — none of these touch rock borders
- The `onModeChange` building/hedge scan — only checks `d.type === 'building'` (and in the failed fix, `d.type === 'hedge'`). Never checks rock-border.
- `FENCE_COLOURS`, `HEDGE_COLOURS`, `PATH_COLOURS` — not used by rock borders at all
