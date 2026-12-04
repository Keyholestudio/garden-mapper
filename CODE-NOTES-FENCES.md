# CODE NOTES — Fences Tool (Borders Menu)
_Authoritative reference. Update whenever fence-related code changes._
_Last updated: 2026-12-04_

---

## 1. What "Fences" Actually Means in This App

The top-level tool button is labelled **"Borders"** in the UI (currentMode = `'fences'`).
Under it are four distinct sub-tools, each completely separate in structure, state, and panel rendering:

| Sub-tool label | `fenceType` | `fenceSubTool` | Placed shape `d.type` |
|---|---|---|---|
| Fences (Picket) | `'picket-fence'` | (not set) | `'picket-fence'` |
| Gates | `'gate'` | (not set) | `'gate'` (via decor placement) |
| Curved Hedge | `'hedge'` | `'curved'` | `'hedge'` |
| Square Hedge | `'hedge'` | `'square'` | `'hedge-sq'` |
| Straight Hedge | `'hedge'` | `'straight'` | `'hedge'` |
| Rock Border Straight | `'rock-border'` | `'rock-border-straight'` | `'rock-border'` |
| Rock Border Curved | `'rock-border'` | `'rock-border-curved'` | `'rock-border'` |
| Paths (Freeform) | `'freeform'` | `'freeform'` | `'path'` |

**Key rule:** `fenceType` is the primary discriminator everywhere. `d.type` (stored in `structDataRef`) is the permanent record once placed.

---

## 2. State Variables (useGardenState.js)

- `currentMode` — `'fences'` when any Borders sub-tool is active
- `fenceType` — discriminates which sub-tool is active (see table above)
- `fenceSubTool` — secondary discriminator for hedges (`'curved'`/`'square'`/`'straight'`) and rock borders (`'rock-border-straight'`/`'rock-border-curved'`)

Set by `handleSubChange()` in `toolMenuData.jsx`:
```js
'picket-fence'           → fenceType='picket-fence',  fenceSubTool unchanged
'gate'                   → fenceType='gate',           decorSubTool='gate-white'
'rock-border-straight'
'rock-border-curved'     → fenceType='rock-border',   fenceSubTool=id
'freeform'               → fenceType='freeform',       fenceSubTool='freeform'
anything else (curved/square/straight hedge) → fenceType='hedge', fenceSubTool=id
```

---

## 3. Draw Flow (how shapes are created)

### Picket Fence (`fenceType='picket-fence'`)
- `isFreeMode()` returns `true` (line 304 drawUtils.js)
- Needs ≥ 2 points, auto-closes after exactly 2 points (`useDrawTools.js` line 111)
- `closeFreeShape()` → `isPicketFence` branch → calls `buildPicketFenceGroup()` + `drawPicketFences()`
- **Stored shape:** `Konva.Group` (id = structId), containing one invisible `Konva.Line` hit target
- **structDataRef entry:** `{ type: 'picket-fence', colour: '#F5F5F5', picketVariant: 'white', tension: 0, label: 'Fences' }`
- `drawPicketFences()` preloads images async, then renders picket tiles synchronously in one pass

### Rock Border (`fenceType='rock-border'`)
- `isFreeMode()` returns `true` (line 303 drawUtils.js)
- Needs ≥ 2 points, closed via double-tap or Enter
- `closeFreeShape()` → `isRockBorder` branch → calls `buildRockBorderGroup()`
- **Stored shape:** `Konva.Group` (id = structId), containing one invisible `Konva.Line` hit target + `Konva.Image` stones
- **structDataRef entry:** `{ type: 'rock-border', colour: '#888888', rockVariant: 'grey-river', rockSpacing: null, tension, label: 'Rock Border' }`
- `drawRockBorders()` loads images async and calls `addStonesToGroup()` to render

### Hedge — curved/straight (`fenceType='hedge'`, fenceSubTool='curved'|'straight'`)
- `isFreeMode()` returns `true` (via `fenceSubTool && fenceSubTool !== 'square'`)
- Needs ≥ 3 points, closes on tap-near-start or double-tap
- `closeFreeShape()` → falls through to generic Line path, `type = 'hedge'`
- **Stored shape:** `Konva.Line` (closed=true)
- **structDataRef entry:** `{ type: 'hedge', colour: 'transparent' ← BUG (should be HEDGE_COLOURS[0]), tension, label: 'Hedge' }`
- `applyHedgeTexture()` called on placement from Konva event context (Android broken)
- `HEDGE_COLOURS = ['#TX:hedge','#388E3C','#2E7D32','#1B5E20','#558B2F']` — first entry is a texture token

### Hedge — square (`fenceType='hedge'`, fenceSubTool='square'`)
- `isFreeMode()` returns `false` (square is excluded)
- Uses rect drag-draw path → `addRectStruct(type='hedge-sq')`
- **Stored shape:** `Konva.Rect`
- **structDataRef entry:** `{ type: 'hedge-sq', colour: '#TX:hedge' }` — stored correctly
- `applyHedgeTexture()` called on placement from Konva event context (Android broken)

---

## 4. Panel Rendering (MobileSheet.jsx `renderStructPanel()`)

Dispatch order — **first match wins:**

1. `d.type === 'picket-fence'` → Picket Fence panel (colour swatches from `PICKET_VARIANTS`, calls `onRockVariantChange`)
2. `d.type === 'rock-border'`  → Rock Border panel (stone image swatches + spacing, calls `onRockVariantChange`)
3. Everything else             → Generic panel: colour row from `TYPE_COLOURS[d.type]`, edit shape, etc.

`TYPE_COLOURS` mapping (MobileSheet.jsx line 27-30):
```js
path: PATH_COLOURS, hedge: HEDGE_COLOURS, 'hedge-sq': HEDGE_COLOURS,
fence: FENCE_COLOURS, gate: FENCE_COLOURS
```
(Note: `'fence'` type is currently dead code — no tool produces it. All line fences are `'hedge'`.)

---

## 5. Colour Change Handler (`GardenEditor.jsx handleColourChange`)

Dispatch by colour value:
1. `isPath` (`d.type === 'path'`) → `applyPathTexture()`
2. `colour === '#TX:hedge'` → manual image load + `fillPriority('pattern')` on the shape
3. `colour.startsWith('#TX:')` (other) → `applyColourOrTexture()` (buildings)
4. Everything else → direct `.fill()` / `.stroke()` on shape

For `d.type === 'hedge'` or `'hedge-sq'`:
- `noFill = false` (not in noFill list)
- Picking a plain colour → `shape.fill(colour + 'CC')`, stroke stays transparent
- Picking `'#TX:hedge'` → texture applied via manual inline image load
- **Issue:** `noFill` list contains `'fence'` and `'gate'` but NOT `'hedge'` — hedges use fill, not stroke

---

## 6. Colour Picker Default Selection Bug (hedge line)

In `closeFreeShape`, the generic else-branch stores:
```js
structDataRef.current[id] = { type, colour: style.strokeC, ... }
```
For `type = 'hedge'`, `style.strokeC = 'transparent'` → `d.colour = 'transparent'`.
But `HEDGE_COLOURS[0] = '#TX:hedge'` — so no swatch highlights as selected.

**Not yet fixed.** Fix: store `colour: HEDGE_COLOURS[0]` for hedge type in `closeFreeShape`.

---

## 7. Android Texture Rendering Bug (hedge)

`applyHedgeTexture()` uses `new Image()` + `img.onload` → `batchDraw()`.
When called from `closeFreeShape()` (which runs inside a Konva touch event handler on Android WebView), the `img.onload` callback's `batchDraw()` silently fails to redraw — same root cause as building textures (L125).

**Not yet fixed.** Fix strategy: apply hedge texture from `onModeChange('select')` React callback, same as building fix in `e357539`. Must NOT touch `structDataRef.colour` for rock-border or picket-fence — only target `d.type === 'hedge'` or `d.type === 'hedge-sq'`. Requires careful isolation — do not add to onModeChange scan without explicit plan review.

---

## 8. `onRockVariantChange` Handler (GardenEditor.jsx line 1466)

Shared handler for both picket fence variant changes AND rock border variant changes.
Dispatches on `d.type`:
- `d.type === 'picket-fence'` → updates `d.picketVariant`, calls `drawPicketFences()`
- `d.type === 'rock-border'` → updates `d.rockVariant`, calls `drawRockBorders()`
- Anything else → no-op (returns early)

---

## 9. Rock Border Image Not Populating (observed 2026-12-03)

`drawRockBorders()` is called from `onModeChange('select')` (line 907 GardenEditor.jsx).
It's async and uses `await loadRockImage(src)`. The images ARE being loaded via the standard `_imgCache` in `rockBorderUtils.js`.
Root cause of the visual failure not yet isolated — not related to the hedge texture bug. Needs dedicated investigation. Suspect: `addStonesToGroup()` returns early if `img` is null (line ~233), which could happen if `getRockImageCached()` returns null before the await resolves. Check whether `drawRockBorders()` awaited correctly at all call sites.

---

## 10. Save/Load

- `picket-fence` and `rock-border` are explicitly excluded from the generic Line/Rect/Path paths in `useSaveLoad.js` and handled by their own `buildPicketFenceGroup()` / `buildRockBorderGroup()` calls
- After load, `drawRockBorders()` and `drawPicketFences()` are called (GardenEditor.jsx line 2099–2100)
- Hedge shapes save/load as regular `Konva.Line` with `type: 'hedge'` — no special case needed

---

## 11. CDN Architecture — Why Sticker Paths Must Use stickerSrc() (Critical)

**How Android asset delivery works:**
- `deploy-android.bat` builds the APK, then **deletes the entire `stickers/` folder** from the APK assets before install (commit `626019b`, Nov 6 2026)
- Stickers are served at runtime from Vercel CDN: `https://app.gardenmapper.ca/stickers/...`
- `cdnUtils.js` exports `stickerSrc(path)`: on native returns `'https://app.gardenmapper.ca' + path`, on web returns `path` unchanged (no-op)
- **Every file that loads sticker images must call `stickerSrc()`** — both for Konva canvas images and HTML `<img>` elements in panels

**The cache key problem:** `_imgCache` in `rockBorderUtils.js` is keyed by the full URL passed to `loadRockImage()`. If you load with a raw path but look up with a CDN path (or vice versa), you get a cache miss every time — images never render even if they technically loaded.

**How to audit:** `Select-String -Path src/**/*.js,src/**/*.jsx -Pattern "'/stickers/"` finds all raw paths that bypass CDN.

**Files that needed fixing (all fixed 2026-12-04):**
- `rockBorderUtils.js` — `getRockSrc()`, `getRockImageCached()`, `getPicketSrc()`, `getPicketImageCached()`, `loadPicketImages()`, mixed variant loaders
- `MobileSheet.jsx` — stone type picker `<img>` thumbnails
- `RightPanel.jsx` — stone type picker `<img>` thumbnails

**How this was diagnosed:** Feature worked 2 weeks prior. Used `git log --oneline -- deploy-android.bat` to find `626019b` added pruning Nov 6. All failures traced back to that commit.

---

## 12. Picket Fence Placement Fix (2026-12-04 commit `2acc533`)

`drawPicketFences()` was called unawaited from `closeFreeShape()` (Konva event context). The async `batchDraw()` inside its Promise chain silently failed on Android WebView (L125 pattern).

**Fix:** Added `drawPicketFences()` call in `onModeChange('select')` in GardenEditor.jsx, directly below the existing `drawRockBorders()` call. Function is self-gating (returns early if no picket-fence entries) so no other tools are affected.

---

## 12. What Caused the Previous Regression (2026-12-04 commit `34c1ad8`, reverted)

The failed fix added a hedge scan inside `onModeChange('select')` and checked `d.colour === '#TX:hedge'`. The bug:
- For a newly placed hedge, `d.colour` was `'transparent'` (not `'#TX:hedge'`), so the scan hit nothing (irrelevant to the regression)
- **The actual regression source:** unknown — the `onModeChange` scan only checked `d.type === 'hedge'` or `'hedge-sq'`, which should not have affected picket-fence or rock-border panels
- **Hypothesis:** The menu confusion (rock border showing fence panel and vice versa) was a pre-existing bug that was present before `34c1ad8`, not introduced by it. Needs reproduction to confirm whether it exists in the current reverted build too.

---

## 12. Files Involved in Fences Tool

| File | Role |
|---|---|
| `app/src/components/toolMenuData.jsx` | Menu structure, `handleSubChange`, state mapping |
| `app/src/hooks/useGardenState.js` | `fenceType`, `fenceSubTool`, `FENCE_COLOURS`, `HEDGE_COLOURS` |
| `app/src/utils/drawUtils.js` | `closeFreeShape` (creates hedge/path shapes), `isFreeMode`, `applyHedgeTexture` |
| `app/src/utils/rockBorderUtils.js` | `buildPicketFenceGroup`, `buildRockBorderGroup`, `drawPicketFences`, `drawRockBorders`, `addStonesToGroup`, `addPicketsToGroup` |
| `app/src/hooks/useDrawTools.js` | `doClose()`, auto-close after 2 pts for picket, `isFenceOrGate` minPts logic |
| `app/src/hooks/useSaveLoad.js` | Save/load for `picket-fence` and `rock-border` groups |
| `app/src/components/GardenEditor.jsx` | `handleRockVariantChange`, `handleColourChange`, `onModeChange` scan, `drawRockBorders`/`drawPicketFences` call sites |
| `app/src/components/MobileSheet.jsx` | `renderStructPanel()` — picket/rock-border/generic dispatch |
| `app/src/components/RightPanel.jsx` | Desktop equivalent of MobileSheet struct panel |
