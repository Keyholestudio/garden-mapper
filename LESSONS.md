# Garden Planner — Project Lessons
_L001–L009, L016–L019, L020, L026–L028, L030–L053 archived at: `memory/deep/garden-planner/lessons-archive.md`_

## G-053 — Validator workflow: run before every deploy, treat warnings as cleanup tasks (2026-12-06)

**Rule:** Run `pwsh tools/validate-tray.ps1` before every web deploy or AAB build.
- **0 errors = safe to deploy.** Errors mean missing stickers that will show broken in the app.
- **Warnings = orphan files** (stickers on disk with no catalog/pack/variant reference). These are wasted deploy bytes, not broken functionality. Clean them up opportunistically, not as a blocker.
- **Validator now scans 3 sources:** `usePlantCatalog.js`, all `pack-*.js`, and `useGardenState.js` DECOR_VARIANTS/PLANT_VARIANTS. If a new sticker source is added (e.g. a new hook), update the validator to include it.

**Common orphan causes:**
1. Key-as-filename pack entry uses `bulb-spring_tulip_x` but file on disk is `bulb-spring_tulip_x_S_CA-US-FR-GB-AU.webp` — region-suffix mismatch.
2. Pack `src:` points to `_M_` size but a `_L_` version also exists on disk from an earlier generation run.
3. Old PNGs superseded by WebP equivalents (e.g. `Logo.png`, `fountain.png`).

**Cleanup:** Safe to delete confirmed orphans. Grep for the filename across all JS before deleting — if zero hits, it's safe.

---

## G-051 — Never use `100vw` on `#app` or top-level containers in Capacitor (2026-12-05)

**Problem:** Right panel invisible in landscape on Android — layout wider than screen.

**Root cause:** `100vw` on Android Capacitor WebView includes system chrome (nav bar, status bar insets), making the container a few px wider than the actual visible viewport. All flex children overflow off the right edge.

**Fix:** Use `width: 100%` on both `#app` (index.css) and `.editor-layout` (GardenEditor.css). `100%` fills the parent's available space — which is the actual WebView area, not the theoretical viewport.

**Applies to:** All Android users universally. This is a Capacitor WebView behaviour, not device-specific.

---

## G-052 — Any `flex: 1` child containing a Konva canvas MUST have `min-width: 0` (2026-12-05)

**Problem:** Right panel still off-screen even after fixing `100vw`. Canvas ends well before screen edge, but right panel nowhere to be seen.

**Root cause:** Konva renders a `<canvas>` element with a fixed intrinsic pixel width. A `flex: 1` child will NOT shrink below its content's intrinsic size unless `min-width: 0` is set. Without it, `.canvas-wrap` holds at the canvas's natural pixel width, consuming all available space and pushing `.right-panel` off screen.

**Fix:** Add `min-width: 0` to `.canvas-wrap` in GardenEditor.css.

**General rule:** In any horizontal flex row, if one child is `flex: 1` and contains content with an intrinsic size (canvas, image, table), add `min-width: 0` to that child. Same applies vertically: use `min-height: 0`.

**Diagnosis shortcut:** If a flex sibling is off-screen and the `flex: 1` child visually ends before the screen edge — `min-width: 0` is missing.

---

## G-048 — Installing new npm packages requires .npmrc + verify Vercel before pushing (2026-12-04)

**Problem:** Installing `@capacitor/share` with `--legacy-peer-deps` locally wrote a `package-lock.json` that Vercel couldn't resolve — `npm install` exited with 1, causing 3 consecutive Vercel production build failures.

**Root cause:** Vercel runs plain `npm install` with no flags. When a package requires `--legacy-peer-deps` locally, that constraint must be committed to the repo via `.npmrc` before pushing, otherwise Vercel fails.

**Fix:** Create `app/.npmrc` with `legacy-peer-deps=true` and commit it alongside the `package.json` / `package-lock.json` changes.

**Rule — mandatory checklist before pushing any new npm install:**
1. If `npm install <pkg>` required `--legacy-peer-deps`, immediately create/update `app/.npmrc` with `legacy-peer-deps=true`
2. Run `npm run build` locally — confirm it passes before pushing
3. Push `.npmrc` + `package.json` + `package-lock.json` in the same commit as the feature
4. Never push a package-lock.json change without confirming the local build is clean first

**Cost of getting this wrong:** Every push triggers a Vercel deploy. A broken `package-lock.json` cascades — every subsequent commit also fails until `.npmrc` is added.

---

## G-050 — Landscape layout: DO NOT touch without debug overlay on physical device first (2026-12-04)

**What happened:** Rob reported the right tool panel was missing in landscape after `db7e393`. I made 3 consecutive fix attempts without understanding the actual cause, each one breaking something new:
1. Added `.landscape-mobile` CSS class + accidentally narrowed the plant tray
2. Changed `flex-shrink: 1` → `flex-shrink: 0` on `.right-panel` — panel then pushed off-screen in PORTRAIT
3. Switched landscape to use MobileSheet (hid plant tray + right panel) — wrong UX entirely

All 3 reverted. Total damage: 5 Vercel failures, 4 bad Android deploys, Rob's time wasted.

**Root rule:** Before ANY landscape layout fix — add a temporary debug overlay showing `innerWidth`, `innerHeight`, `isMobile`, `isLandscapeMobile`, and `logoBar.clientHeight` on the device. Confirm actual values. THEN write one targeted fix. Never chain layout changes without physical device confirmation between each one.

**What landscape is supposed to be:** Tablet layout (plant tray LEFT + canvas CENTER + right panel RIGHT). NOT mobile layout. MobileSheet does NOT render in landscape. See `CODE-NOTES-LANDSCAPE.md` for full reference.

---

## G-049 — flex-shrink:1 on a flex child with competing flex:1 sibling can collapse it to zero (2026-12-04)

**Problem:** RightPanel disappeared in landscape on Android. `canvas-wrap` has `flex: 1` (greedy), `right-panel` had `flex-shrink: 1` — canvas consumed all available space, squeezing the panel off-screen.

**Rule:** Any panel/sidebar that must always be visible in a flex row layout should use `flex-shrink: 0`. Only the main content area (canvas) should have `flex: 1`. Sidebars with `flex-shrink: 1` are invisible failure modes waiting for a narrower viewport.

**Fix:** `flex-shrink: 0` on `.right-panel` (commit `989eeea`).

---

## L126 — Android CDN: all sticker image paths must use stickerSrc() — deploy script prunes the sticker folder (2026-12-04)

**Problem:** Rock border stones, picket fence tiles, and stone picker thumbnail images in the panel were invisible on Android but worked fine on web.

**Root cause:** `deploy-android.bat` (added Nov 6 2026, commit `626019b`) deletes the entire `stickers/` folder from the APK before install. Stickers are intentionally served from Vercel CDN at runtime (`https://app.gardenmapper.ca/stickers/...`). `cdnUtils.js` exports `stickerSrc(path)` which prepends the CDN base on native — but `rockBorderUtils.js`, `MobileSheet.jsx`, and `RightPanel.jsx` used raw `/stickers/...` paths directly, bypassing `stickerSrc()`. These paths resolved to `file:///android_asset/public/stickers/...` which no longer exists → silent 404 → images never load.

**Additional subtlety:** `loadPicketImages()` loaded images under raw path keys while `getPicketImageCached()` looked them up under CDN-prefixed keys → cache miss every time even after the first fix pass.

**How to find this in future:** When images work on web but not Android, immediately check: (1) Is the file in the pruned sticker folder? (2) Does the code use `stickerSrc()` or raw `/stickers/` paths? Run `Select-String -Path src/**/*.js,src/**/*.jsx -Pattern "'/stickers/"` to find all raw paths.

**Rule:** Any file that constructs sticker image URLs — utility files, components, hooks — must use `stickerSrc()`. Never hardcode `/stickers/...` paths directly. This includes both Konva canvas image loading AND HTML `<img src=...>` elements in panels.

**Reference technique:** When a feature breaks after a specific commit, use `git log --oneline -- <file>` to find what changed, then `git show <commit>` to read the diff. The deploy script pruning was introduced in `626019b` — that commit was the root cause anchor.

**Files fixed:** `rockBorderUtils.js`, `MobileSheet.jsx`, `RightPanel.jsx` (commits `19563d8`, `9136a09`, `964d704`)

---

## L125 — Konva texture placement: React event context vs Konva event context (2026-12-03)

**Problem:** Building texture patterns (`#TX:` colours) appeared transparent on first placement but worked immediately when the colour picker was tapped.

**Root cause:** `img.onload` callbacks initiated from inside a **Konva stage event handler** (mouseup/touchend) silently fail to trigger a visible canvas redraw on Android WebView. The same `applyRoofStripTexture` call works fine when triggered from a **React synthetic event** (colour picker tap). The `layer.batchDraw()` runs but Konva does not visually update when the image load originates inside a Konva event context.

**What didn't work:**
- `shape.getLayer().batchDraw()` instead of `layer.batchDraw()` — same context, same failure
- `setTimeout(0)` around `applyRoofStripTexture` — not long enough / still Konva-adjacent
- `preloadAllTextures` + synchronous `_cachedImg` path — introduced new bugs (placeholder fill, `fillPatternOpacity` crash)
- Placeholder fill (`#C8A882CC`) instead of `transparent` — visual regression, texture still didn't load

**What works (the fix — commit `e357539`):**
In `GardenEditor.jsx`, inside the `onModeChange('select')` callback (which runs in React context, not Konva event context), scan `structDataRef` for any building with a `#TX:` colour whose shape has `fillPriority !== 'pattern'` and call `applyColourOrTexture` using `layersRef.current.structLayer` (the live ref):
```js
const sl = layersRef.current.structLayer
Object.entries(state.structDataRef.current).forEach(([sid, d]) => {
  if (d?.type === 'building' && d.colour?.startsWith('#TX:')) {
    const sh = sl.findOne('#' + sid)
    if (sh && sh.fillPriority() !== 'pattern') {
      applyColourOrTexture(sh, d.colour, sl, TEXTURE_MAP, false, d.roofRotated || false)
    }
  }
})
```
`onModeChange('select')` fires immediately after placement, is a React callback, and uses the always-live `layersRef.current.structLayer` ref.

**Standing rules:**
1. **Never call `applyRoofStripTexture` or start `new Image()` loads directly inside a Konva event handler on Android** — `onload` may fire but canvas won't update.
2. The working path for texture application is always: React synthetic event → `layersRef.current.structLayer` → `applyColourOrTexture`.
3. If you need to apply a texture after a Konva-driven action (placement, dragend), schedule it via a React callback or `onModeChange`, never inline in the Konva handler.
4. `transparent` is the correct initial fill for `#TX:` tokens — not a placeholder colour. The placeholder colour (`#C8A882CC`) creates a visual regression and was never needed.
5. Don't layer complexity (preloaders, caches, timeouts, fallbacks) on top of a simple async pattern. When something breaks, strip back to the original clean code first, then find the one real difference.

---

## L124 — Android deploy command and testing target (2026-12-02)
**What happened:** Suggested testing on localhost:5200 when Rob was explicitly testing a mobile-only change. Then ran `deploy-android.bat` without `.\ prefix` in pwsh, causing "not recognized" error.
**Rules:**
1. When a change is mobile-specific (MobileSheet, Capacitor, Android layout), the test target is always the **physical device via USB deploy**, not localhost.
2. Android deploy command in pwsh: `cd C:\Users\RG\.openclaw\workspace\projects\garden-planner\app && .\deploy-android.bat`
3. Never suggest localhost for mobile-only changes — it wastes Rob's time.

---

## L123 — Always reference attached screenshots before acting (2026-11-20)
**What happened:** Rob said "remove the garlic on the right" with a screenshot attached showing two files side by side. I acted on the text alone without reading the image, deleted the correct file instead of the wrong one.
**Rule:** When Rob attaches an image, treat it as the authoritative context — not the text alone. Read the image first, confirm what it shows, then act. Spatial references like "the one on the left/right", "this file", "that image" always refer to the attached screenshot. Never act on ambiguous text without cross-referencing the visual.

---

## L122 — Answer the question before acting (2026-11-20)
**What happened:** Rob asked "where did the dead space come from?" multiple times. Each time I launched into another fix attempt instead of stopping to investigate and answer. Rob had to repeat the question several times.
**Rule:** When Rob asks a question mid-task, stop and answer it before doing anything else. Don't treat a question as a signal to try again. If the answer requires investigation, investigate → answer → then act. A question unanswered costs Rob tokens and trust. If you genuinely don't know the answer yet, say so and explain what you need to check.

---

## L121 — stickers-backup/ is the safety net — check it before regenerating (2026-11-16)

**What happened:** Multiple stickers were thought to be lost (deleted by --force regen, not in pending folder). All were recoverable from `stickers-backup/stickers/`.

**Rule:** Before regenerating any sticker from scratch, always check:
1. `stickers-backup/stickers/` — original versions
2. `stickers/generated/pending/` — regens awaiting approval
3. `C:\Users\RG\webp-stickers\output\replacement\` — Nov 7 regens as WebP
4. `C:\Users\RG\webp-stickers\output\` — full batch WebP conversion

If a PNG is missing from `app/public/stickers/` but present in backup — restore from backup. Only regenerate if it's missing from ALL four locations.

**Also:** When a sticker is deleted accidentally, restore from backup before committing anything. Never commit a deletion without confirming the file is genuinely unwanted.

---

## L120 — Two catalog systems exist — always check both before any plant operation (2026-11-16)

**What happened:** Plants were appearing twice in the tray because they existed in BOTH `usePlantCatalog.js` (core, old system) AND a pack file (new system). Removing from one left the other still active.

**The two systems:**
- `usePlantCatalog.js` — original ~190 entries, explicit `src:` fields, loaded statically via `PLANT_CATALOG_TRAY`
- `pack-*.js` files — newer entries, richer metadata, loaded via `ALL_PACK_ENTRIES` (static) + `useLazyPacks` (runtime)

**Rule:** Before ANY plant operation (replace image, remove, rename), grep BOTH sources:
```
Select-String -Path app/src/hooks/usePlantCatalog.js, app/src/data/packs/*.js -Pattern "<plantname>"
```
If two entries exist — stop. Identify which is the keeper (pack = preferred, richer metadata). Flag to Rob before proceeding. Removing the wrong one breaks saved gardens.

**Also check `pack-core.js`:** This file re-exports all of `PLANT_CATALOG` via the lazy pack system. If pack-core is in `PACK_REGISTRY`, every core catalog plant appears twice. As of 2026-11-16, pack-core was removed from PACK_REGISTRY (commit `404d663`) — do not re-add without understanding the dedup implications.

**When removing a core duplicate (L119 flow):**
1. Confirm the pack entry has richer metadata (latin name, search terms, traits)
2. Confirm the pack PNG exists on disk
3. Remove the core catalog line from `usePlantCatalog.js`
4. Delete the core PNG (different filename from pack PNG)
5. Run validator — 0 errors required
6. Commit + push

---

## L119 — Removing a plant from the catalog (2026-11-16)

**See also L120** — always grep both catalog systems before proceeding.

**⚠️ HIGH RISK — requires explicit approval from Rob before proceeding.**

**Why it's risky:** Any user with a saved garden containing the removed plant key will get an unresolvable image — a broken/grey placeholder — permanently. There is no migration path once it's deployed. This cannot be undone for affected users.

**When it's acceptable:**
- The plant is a confirmed duplicate of another catalog entry (same species, different key)
- The app has not yet launched publicly (pre-production)
- Rob has explicitly said "go ahead, remove it"
- The duplicate was never the primary entry shown to users (e.g. it was always shadowed by a pack entry)

**When it is NOT acceptable:**
- App is live with real users who may have placed this plant
- Any doubt about whether the key appears in real saved gardens
- Rob has not explicitly approved the removal

**Process:**
1. **Flag to Rob** — state exactly: which key is being removed, why it's a duplicate, and the broken-garden risk for any users who placed it
2. **Wait for explicit go-ahead**
3. **Find all references** — grep entire `src/` for the key. Must appear only in `usePlantCatalog.js` (or the target pack). If found in `useSaveLoad.js`, `GardenEditor.jsx`, `PLANT_VARIANTS`, or any migration code — stop.
4. **Remove catalog entry** — delete the single line from `usePlantCatalog.js` or pack file
5. **Delete PNG files** — remove from `app/public/stickers/` and `stickers/` mirror
6. **Run validator** — confirm 0 errors
7. **Commit + push**

**See also:** L118 (replacing a sticker image). L118 is for updating an image in place — no catalog changes, no file deletions. Use L118 first. Only use L119 when a true duplicate entry needs to be eliminated entirely.

---

## L118 — Replacing a sticker image (2026-11-16)

**Goal:** Update the image a plant shows in the app without creating duplicates, broken links, or new catalog entries.

**Rule:** You are replacing an image, not adding a plant. Touch zero catalog/pack files. Touch zero filenames. Only overwrite the pixel content of the existing file.

**Process:**
1. **Find the live filename** — grep catalog + packs for the plant name. The `src:` field (or key-as-filename fallback) tells you the exact path the app loads.
2. **Confirm the replacement image exists** — verify the new PNG is on disk and is the right plant.
3. **Overwrite only** — `Copy-Item <new-image> <live-filename> -Force`. One file in, one file out. No new files created.
4. **Run validator** — confirm 0 errors before committing.
5. **Commit + push** — single commit, message like `stickers: update ajuga image to Sept 2026 regen`.

**What NOT to do:**
- Never copy to a different filename than what the catalog uses
- Never delete the original before copying the replacement
- Never touch `usePlantCatalog.js`, `pack-*.js`, or any JS file
- Never create a second file for the same plant

**Trigger phrase:** "Update the [plant] sticker — replace the existing image with [version]. Don't create new files, don't touch the catalog."

**Related:** L119 (removing a plant). L118 is image-only — never creates or deletes catalog entries or filenames. If the pre-flight reveals a duplicate catalog entry, that is an L119 situation — flag it, do not proceed with L118 alone.

**Pre-flight check (mandatory):** Before any sticker replacement, run:
```
Select-String -Path app/src/hooks/usePlantCatalog.js, app/src/data/packs/*.js -Pattern "<plantname>"
```
Confirm exactly ONE entry exists and note its `src:` or key filename. If two entries exist for the same plant — **stop and flag it** before proceeding. Do not proceed with a replacement that would leave one entry broken.

**Additional check — lazy pack duplication (added 2026-11-16):** Even if only one catalog entry exists, plants can appear twice if `pack-core` is in `PACK_REGISTRY` (it re-exports all of PLANT_CATALOG via useLazyPacks). After any image replacement on a core catalog plant, confirm the plant appears only once in the web tray. If it appears twice, see the pack-core standing watch item in PROJECT.md.

---

## L117 — Roof-strip texture system: how to add a new repeating roof pattern (2026-11-05)

**What it is:** A special texture mode for building rects where the image tiles in one direction only (left-right or top-bottom) and the locked edges always fill the bounding box exactly. Used for roofs with tiles, shingles, etc.

**How it works (code):**
- `roofStrip: true` flag in `TEXTURE_MAP` entry (useGardenState.js) activates the mode
- `applyRoofStripTexture()` in drawUtils.js draws the image to an offscreen canvas tile at exact shape dimensions, then sets it as `fillPatternImage` with scale=1 and no rotation tricks
- Unrotated: tile = `(imgW * shapeH/imgH) × shapeH` → `repeat-x` → top/bottom locked
- Rotated 90°: image drawn rotated CW onto `shapeW × (imgW * shapeW/imgH)` canvas → `repeat-y` → left/right locked
- `refreshRoofStripTexture()` rebuilds the tile at current shape dimensions — called on `transformend` (drag resize), `Apply Dimensions`, and the Rotate button
- `shape._roofTileImg`, `shape._roofColour`, `shape._roofRotated` are stored on the Konva shape for refresh

**To add a new roof texture:**
1. Generate image in Gemini: landscape orientation (wider than tall), magenta (#FF00FF) background
2. Process with Python:
   ```python
   from PIL import Image
   import numpy as np
   img = Image.open('raw.jpg').convert('RGBA')
   arr = np.array(img)
   r,g,b,a = arr[:,:,0],arr[:,:,1],arr[:,:,2],arr[:,:,3]
   mask = (r.astype(int)>160)&(b.astype(int)>160)&(g.astype(int)<100)&\
          (r.astype(int)-g.astype(int)>60)&(b.astype(int)-g.astype(int)>60)
   arr[mask]=[0,0,0,0]
   out = Image.fromarray(arr)
   # Scale to 512px tall, preserve aspect ratio
   w,h = out.size
   out = out.resize((round(w*512/h), 512), Image.LANCZOS)
   out.save('roof-name.png', optimize=True)
   ```
3. Drop PNG in `app/public/textures/`
4. Add to `TEXTURE_MAP` in useGardenState.js: `'#TX:roof-name': { src: '/textures/roof-name.png', label: 'Label', roofStrip: true }`
5. Add token to `BUILDING_COLOURS` array

**Rotate button** shows in RightPanel below Apply Dimensions only when selected building has a roofStrip texture. Toggles direction, persists through save/load via `d.roofRotated` in structData.

**Key bug history:**
- Do NOT use `fillPatternRotation` for this — Konva's pattern rotation coordinate system causes edge misalignment. Use offscreen canvas rotation instead.
- `transformend` handlers in BOTH `addRectStruct` (drawUtils) and the load-restore path (useSaveLoad) must call `refreshRoofStripTexture` or drag-resize won't re-lock edges.
- Set `shape._roofColour` synchronously (before `img.onload`) so `refreshRoofStripTexture` fallback works even if Apply Dimensions is hit before the image finishes loading.

## L116 — Texture scaling rules: output size controls visual brick/stone density (2026-11-05)

**Context:** Adding clay brick + grey brick path textures from Gemini-generated 2048×2048 sources.

**How texture tile size controls visual scale:**
- The app tiles textures at 1:1 pixel density. A 128px tile repeats more frequently than a 256px tile at the same path width.
- Smaller output size = more tiles across the path = smaller-looking bricks/stones.
- **Reference sizes:**
  - `path-brick.jpg` → 128×128 (tan brick, small bricks)
  - `path-brick-red.jpg` → 256×256 (red brick, medium bricks — this was the visual scale reference Rob approved)
  - `path-flagstone-beige.png` → 128×128 (small stones, dense mosaic)
  - Clay/grey brick → **128×128** (smaller than red brick, appropriate for path bricks)
  - Woodchips → **128×128 canvas, 2×2 tile of 64px** (fine scatter; full downscale to 64px for density, then tiled 2×2 for quality)
  - Straw → **256×256 canvas, 2×2 tile of 128px** (same approach)

**Tiling trick for dense fine-grain textures:** If a full downscale gives the right density but looks pixelated/low-quality, downscale to half the target size then tile 2×2. Result: same visual density as the small tile, file size and quality of the larger canvas. Seamless tiling is preserved because the tile is repeated exactly.

**Seamless tiling rule — NEVER crop a sub-region from the source:**
- Gemini generates seamless images as a full square. The seamless property is in the full image — edges match across the full width/height.
- Cropping any sub-region (e.g. centre 512×512 from a 2048 source) breaks the seamless edges because the cropped edges no longer correspond to each other.
- **Always downscale the full source image.** Never crop first.
- If you need smaller bricks: reduce the output size (e.g. 128px instead of 256px), do NOT crop.

**Magenta chroma-key removal:**
- Gemini path textures use `#FF00FF` magenta as the gap/mortar colour.
- Detection threshold that works: `R > 140 AND B > 120 AND R > G+40 AND B > G+20`
- Replace with warm neutral mortar: `[205, 198, 188]`
- Run on full source BEFORE downscaling for cleanest result.

**What broke today:**
- Tried 512px centre crop → 256px output → bricks misaligned and seam visible. Reverted to full downscale.
- Mirror-tiling (flip + stitch) creates obvious symmetry artifacts. Don't use it.

**Correct pipeline for new path textures:**
1. Open raw (e.g. 2048×2048)
2. Replace magenta on full image
3. Downscale full image to 128px (for small bricks) or 256px (for larger pavers)
4. Save as JPG Q85–90, RGB
5. Drop in `app/public/textures/`, add `#TX:` token to `TEXTURE_MAP` + `PATH_COLOURS` in `useGardenState.js`

---

## L115 — Audio system architecture (2026-11-04)

**Hook:** `src/hooks/useAudio.js` — Web Audio API only, zero deps. Works on web + Capacitor Android.
**Files:** `app/public/sounds/sfx/` (SFX) + `app/public/sounds/music/free/` + `app/public/sounds/music/premium/`
**Format:** MP3, 128kbps. Compressed from originals via ffmpeg: `ffmpeg -i <in> -b:a 128k -y <out>`

**Playlist:** Defined in `PLAYLIST` const at top of useAudio.js. Edit labels/order there only.
**Premium gate:** `PLAYLIST_PREMIUM` array — entries only resolve if `isSubscribed === true`. Empty placeholder for now.

**Key design decisions:**
- `playGenRef` — increments on every play request. Async buffer loads check gen before starting; stale loads self-cancel. This prevents multiple tracks playing simultaneously when next/prev is tapped quickly.
- `stopMusic()` nulls `musicNodeRef` immediately (before fade completes) so the generation check works correctly.
- `src.onended` calls `playTrackAtIndex` directly (not via setTrackIndex) to avoid the React useEffect double-advance bug.
- No `useEffect([trackIndex])` watcher — removing it fixed the every-other-song skip bug.
- Autoplay gate: music only starts after first user gesture (click/touch/keydown). Web Audio API is blocked by browsers until then.

**Shuffle:** Exhausting queue in `shuffleQueueRef`. Fills with all track indexes except current, Fisher-Yates shuffles, drains one per advance. Refills when empty. No repeats until all songs play.

**Wired into:**
- `GardenEditor.jsx` — `audio = useAudio({ isSubscribed })`, passed as prop to LogoBar + MoreModal
- `LogoBar.jsx` — sound controls in profile dropdown (both desktop + mobile instances), below account section
- `GardenEditor.jsx` handleCanvasClick + handleCanvasDrop — calls `audio.playSfx('plant-place')` or `'decor-place'`

**SFX registry:** Top of useAudio.js in `SFX_FILES` object. Add new sounds there + drop MP3 in `public/sounds/sfx/`.
**SFX files:** Currently registered but not yet sourced (silent fail = no crash, just no sound).

**⚠️ CDN delivery note:** Sound files in `app/public/sounds/` are CDN-delivered like stickers. See L114 — do not rename/delete without coordinating an AAB upload.

---

## L113 — Build + delivery architecture: read this before making any claims (2026-10-28)

**APK contains:** App shell, compiled JS/CSS, Capacitor runtime, splash assets. ~28 MB.
**APK does NOT contain:** Plant sticker PNGs. These were moved to CDN (Vercel) delivery.

**Sticker delivery chain:**
- Stickers live in `app/public/stickers/` locally and deploy to Vercel with the web app
- Web: browser downloads stickers from Vercel CDN on first visit, cached 1 year (immutable)
- Android: Capacitor WebView fetches stickers from Vercel CDN on first launch, WebView cache persists across app sessions
- Neither web nor Android re-downloads stickers unless cache is cleared / app reinstalled

**What this means in practice:**
- APK size is small (~28 MB) regardless of how many stickers exist
- First launch on a fresh install = stickers download from Vercel (slow until WebP compression done)
- Subsequent launches = WebView cache hit, near-instant
- Uninstall wipes the WebView cache → next install is a fresh CDN download again

**Do not confuse:** Baked-in assets (splash.png, app icon, textures) vs CDN-delivered assets (stickers). Only stickers are CDN-delivered. Everything in `android/app/src/main/res/` is baked in.

**Before making any claim about what's in the APK or how assets are delivered — check this note first.**

---

## L112 — Image loading system: full architecture map + WebP migration guide (2026-10-28)

### How image loading works (as of commit c7bf739)

**Two catalog types:**
- `PLANT_CATALOG` (`usePlantCatalog.js`) — legacy core ~198 entries. All have explicit `src` fields. Kept for backward compat and canvas lookup (`baseSrc`).
- `PLANT_CATALOG_TRAY` — what the tray actually renders. = `PLANT_CATALOG` (filtered) + `ALL_PACK_ENTRIES` (all 41 packs, statically imported). ~684 entries total.

**Two src conventions — this is the critical one:**
- `PLANT_CATALOG` entries: always have explicit `src: '/stickers/filename.png'`
- Pack entries (`pack-*.js`): **223 of 527 omit `src` entirely.** They rely on the convention: image is at `/stickers/<key>.png`. Any loader that uses `p.src` directly will silently skip these 223 entries (no error, just permanent grey placeholder).
- **Always use:** `p.src || \`/stickers/${p.key}.png\`` when constructing image URLs from any catalog.
- For native/CDN: `stickerSrc(p.src || \`/stickers/${p.key}.png\`)`

**The loader (`GardenEditor.jsx`):**
- `imgQueueRef` — shared mutable array. Populated once at mount with `buildImgLoadOrder()` output.
- `buildImgLoadOrder()` — reads saved garden from localStorage, promotes those plant keys to the front, appends the rest. Garden loads fast, tray follows.
- Web: `loadBatchedImgs(imgQueueRef, getSrc, onBatch)` — drains queue in batches of 10, 50ms gap between batches. `onBatch` receives only the new keys per batch (not cumulative).
- Native: `loadSequentialImgs(imgQueueRef, getSrc, onEach)` — drains one at a time (Capacitor thread pool constraint).
- Retry pass: after main queue drains, sweeps `PLANT_CATALOG_TRAY` for anything still missing and requeues.
- `prioritizeImages(keys)` — prepends keys to `imgQueueRef` so search results load immediately. Called by PlantTray and MobileSheet on search input.
- The `useEffect` dep array is intentionally `[]` — re-running would reset `imgQueueRef` and restart from scratch mid-load.

**What NOT to do:**
- Do not pass a plain array where a `{ current: [] }` ref is expected — the while loop checks `.current.length`, not `.length`. Silent no-op.
- Do not use `p.src` without the `|| key fallback` — 223 pack entries will silently fail.
- Do not add deps to the main load `useEffect` — stable callbacks + module constant, adding deps risks re-triggering.

### WebP migration map (for when we do the compression sprint)

**Every place that constructs or references a sticker path — all must be updated:**
1. `src/hooks/usePlantCatalog.js` — `PLANT_CATALOG` entries: change `.png` → `.webp` in all `src:` fields
2. `src/data/packs/pack-*.js` — 41 files. Entries WITH explicit src: change `.png` → `.webp`. Entries WITHOUT src: no change needed (they use key-based fallback — update the fallback string instead)
3. `src/components/GardenEditor.jsx` — `getSrc` fallback: change `` `/stickers/${p.key}.png` `` → `` `/stickers/${p.key}.webp` ``
4. `src/utils/cdnUtils.js` — check `stickerSrc()` for any hardcoded `.png` extension
5. `src/components/toolMenuData.jsx` — decor/tool icon `src` paths
6. `src/hooks/useSaveLoad.js` — `baseSrc` lookup at line ~1672: `PLANT_CATALOG.find(p => p.key === d.key)?.src || d.src` — src reconstruction for placed plants
7. `src/hooks/useGardenState.js` — `DECOR_VARIANTS`, `PLANT_VARIANTS` entries with explicit `src` fields
8. Android APK — rebuilt automatically on next `deploy-android.bat` run (picks up new files from public/)
9. Delete original PNGs from `public/stickers/` after confirming WebP delivery

**Batch conversion command (node script):**
See `projects/garden-planner/app/public/stickers-test/compress-test.cjs` — adapt for full folder.
Settings: `sharp(inp).webp({ quality: 85 })` → 81–86% size reduction, visually identical.

**Safe because:** Gardens store plant `key`, not `src`. Existing saves unaffected. Only the delivery format changes.

---

## L111 — Stripe sandbox subscriptions auto-expire; lifetime webhook guard required (2026-10-27)
**What happened:** Rob's test account (manually granted `subscription_flag = TRUE`) lost access on Oct 14. A Stripe sandbox `customer.subscription.deleted` event fired and our webhook set the flag to FALSE. Stripe sandbox treats even one-time purchases as expiring subscriptions after ~3 months.
**Root cause:** `revokeSubscription()` in `stripe-webhook/index.ts` had no guard — it revoked any user regardless of their plan type.
**Fix:** Added plan check before revoking — if `plan = 'lifetime'`, skip the revoke and log. Deployed 2026-10-27.
**Rob's test account:** user_id `8d873a54-a9b8-43ae-b632-505c457336ad`, plan `lifetime`, manually granted (no real Stripe/RC purchase). Restore with `UPDATE user_subscriptions SET subscription_flag = TRUE, expires_at = NULL WHERE user_id = '8d873a54-...'` in Supabase SQL Editor.
**Production safety:** Confirmed Stripe lifetime price (`price_1TttCpQlAMq7rOt83v0Vs9LD`) is `one_time` — real customers won't trigger `subscription.deleted`. Sandbox behaviour does not replicate in production.
**RevenueCat:** Web purchases go through Stripe only. RC has zero purchase history for Rob's account. RC is wired for future Android Play billing only.

---

## L110 — Decor pipeline gate: flag any plant trying to enter the decor pipeline (2026-10-22)
**Rule:** Before wiring ANY new item into `DECOR_VARIANTS`, `DECOR_CATALOG` (GardenEditor), or `DECOR_ITEMS` (toolMenuData), check the sticker key prefix:
- `decor_*` → decor pipeline ✅
- `water-feature_*` → decor pipeline ✅
- Anything else (`bulb-*`, `flower-*`, `herb-*`, `tree-*`, `shrub-*`, `vegetable-*`, etc.) → **STOP. This is a plant. Use the plant pipeline (PLANT_VARIANTS + pack entry). Never wire a plant key into decor objects.**

**Decor pipeline = 4 files, all required:**
1. `usePlantCatalog.js` — catalog entry with `family:'Decor'`
2. `useGardenState.js` → `DECOR_VARIANTS` — colour/size swatches (uses `subtitle`, keyed by `decorGroup`)
3. `toolMenuData.jsx` → `DECOR_ITEMS` — menu entry with `decorGroup`
4. `GardenEditor.jsx` → `DECOR_CATALOG` — placement entry

**Plant colour picker pipeline = 2 files:**
1. Pack file (e.g. `pack-bulbs-summer.js`) — tray entry with `key`, `src`, `label`
2. `useGardenState.js` → `PLANT_VARIANTS` — colour swatches (uses `name`, keyed by plant `key`, `src: null` on default)

**If you're ever unsure which pipeline:** look at the sticker key prefix. `decor_` = decor. Everything else = plant.

---

## L109 — PLANT_VARIANTS placement in useGardenState.js: always verify object boundary before editing (2026-10-22)
**What happened:** Adding Gladiolus colour variants to PLANT_VARIANTS failed 3 times. The entry landed in DECOR_VARIANTS, then GATE_VARIANTS, then GATE_VARIANTS again. Each time, proximity-based anchor text (the last gate entry) was used without verifying which object it was actually inside. The build always succeeded because the syntax was valid — the error was purely logical.
**Root cause:** `useGardenState.js` has 5+ large objects defined sequentially. Using a nearby line as an edit anchor without checking the enclosing object boundary causes silent misplacement. The validator and build don't catch it.
**Mandatory checklist before any `PLANT_VARIANTS` edit:**
1. Read the target file section — confirm `export const PLANT_VARIANTS = {` is the enclosing block (not `GATE_VARIANTS`, `DECOR_VARIANTS`, `PICKET_VARIANTS`)
2. Count the closing `}` — PLANT_VARIANTS closes at the line immediately before `export const ELEC_COLOURS`
3. Insert the new entry **before that closing `}`**, not after any gate/decor entry
4. After editing: run `Select-String -Pattern "gladiolus|<new key>" useGardenState.js` and confirm the line number is between 47 (PLANT_VARIANTS start) and ~165 (PLANT_VARIANTS end)
5. Build and check the debug log (`PLANT_VARIANTS has it: true`) before removing the log
**How to distinguish plant variants from decor variants:**
- `PLANT_VARIANTS` — keyed by plant `key` field (e.g. `bulb-summer_gladiolus_L_CA-US-FR-GB-AU`). Used for plants with colour swatches. `src: null` on default swatch. Uses `name` field (not `subtitle`).
- `DECOR_VARIANTS` — keyed by `decorGroup` string (e.g. `gazebos`, `fountains`). Used for decor items. Uses `subtitle` field.
- `GATE_VARIANTS` — keyed by full sticker key of gate decor items only.
**Never add a plant entry to GATE_VARIANTS or DECOR_VARIANTS. Never add a decor entry to PLANT_VARIANTS.**
**Standing rule:** After any `useGardenState.js` edit, run `Select-String -Pattern "export const" useGardenState.js` to see all object boundaries and confirm placement is correct.

## L106 — addPlant `autoSelect` flag: always pass `onSelect`, use `autoSelect: false` to suppress post-placement call (2026-10-22)
**What happened:** Passed `onSelect: null` to suppress premature auto-select during copy. This permanently broke the `click tap` closure on the Konva group — the plant could never be re-selected without a page refresh.
**Rule:** Never pass `onSelect: null` to `addPlant`. The click handler captures `onSelect` in a closure at creation time. Use `autoSelect: false` to suppress the automatic post-placement call while keeping the click handler wired.

## L107 — `defaultChecked` vs `checked`: uncontrolled inputs don't update on prop change (2026-10-22)
**What happened:** Season checkboxes used `defaultChecked={d.seasons?.includes(s)}`. Switching between plants didn't update the checkboxes because React only reads `defaultChecked` on mount.
**Rule:** Any checkbox that needs to reflect external state changes must use controlled `checked` + `onChange`. `defaultChecked` is only safe for truly fire-and-forget forms that never need to reset.

## L108 — Season opacity useEffect doesn't re-fire on load; call `applySeasonOpacity` explicitly after every load path (2026-10-22)
**What happened:** On page refresh, plants loaded at full opacity. The `useEffect([state.currentSeason, stageReady])` didn't re-fire because neither value changed after load completed.
**Rule:** Any time plants are placed onto the canvas (load, garden switch, cloud restore), call `applySeasonOpacity(plantLayer)` explicitly immediately after. Don't rely on the season useEffect to catch it.

---

## L105 — Always verify browser state before running sticker-generate-one.py (2026-10-21)
**What happened:** Script failed with "account not signed in" even though Gemini /u/1/app was open in Brave. Root cause: `ROB_ACCOUNT` config string was stale (pointed to wrong account substring). Instead of checking the browser directly, the error was accepted at face value and escalated to Rob.
**Pre-flight checklist (mandatory before any sticker generation run):**
1. `browser tabs` → confirm `gemini.google.com/u/1/` tab exists
2. `browser snapshot` on that tab → confirm "R G Plus" visible in sidebar
3. *Then* run the script
**When script errors "account not signed in":** Never accept at face value. Always verify with browser tool first. Check `ROB_ACCOUNT` config string against what the page actually shows.
**Standing fix:** `ROB_ACCOUNT` now checks for `contactsunsetpoetvintage` OR `R G Plus`. `GEMINI_URL` and `navigate_fresh` now use `/u/1/app`.

---

## L104 — Always update DECOR-DATABASE.md and PLANT-DATABASE.md when adding new items (2026-10-20)
**What happened:** DECOR-DATABASE.md was not updated when new Trellis stickers were added — it had to be done as a follow-up.
**Rule:** Updating the relevant database is a non-optional part of every add workflow. It doesn't matter whether it happens before or after the commit — it must always happen, every time, no exceptions. Rob should be able to trust these files as accurate without asking.

---

## L103 — Blob grab for icon remixes: always grab the LARGEST blob, verify BG colour before keying (2026-10-20)
**What happened:** Batch icon generator grabbed the small Gemini preview thumbnail (rendered on dark UI card = black BG) instead of the full 1024x1024 image (magenta BG). Black-keying then destroyed art outlines.
**Rule:** Always use grab-gemini-image.py logic (largest blob by naturalWidth). Before ANY pipeline run, sample corner pixel [5,5] and measure distance to magenta vs black. If closer to black, re-grab. Never key black — it destroys outlines. Watermark erase for icon remixes: 30px corners only, no bottom strip.

---

## L102 — Gemini account for sticker/decor/icon work = contactsunsetpoetvintage@gmail.com (2026-10-19)
**Rule:** Always open Gemini at `https://gemini.google.com/u/1/app` (authuser=1). This is Rob's R G Plus account where all sticker history lives. `authuser=0` is the OpenClaw k3yhole account — wrong account for any image generation. Verify bottom-left shows "R G" before uploading or prompting. The `u/1/` URL segment is the reliable way to force the correct account in Brave.

---

## L099 — Rob-provided images: use process-rob-images.py, alpha>128 crop, watermark erase AFTER keying (2026-10-16)
**What happened:** Multiple failed attempts at centering greenhouse stickers from Rob-provided Gemini JPGs.
**Root causes (three separate bugs):**
1. **Watermark erase before keying** — JPEG inputs have no alpha channel until after chroma key. Erasing before had no effect. Always erase AFTER keying.
2. **alpha > 10 crop threshold** — feathered edge pixels (alpha 10-127) at the art boundary were included in the bounding box, pulling the crop top/bottom outward and creating unequal margins. Use `alpha > 128` for crop bounds.
3. **Not verifying output** — was processing and sending without checking margins programmatically or visually. Script now auto-prints margins and warns if top/bottom differ >10px.
**Script:** `tools/process-rob-images.py` — use this for ALL Rob-provided images. Do not improvise a pipeline inline.
**Rule:** When Rob provides images directly, always use `process-rob-images.py`. Check the margin output before sending preview.

## L098 — Decor inventory lives in TWO places — always check DECOR-DATABASE.md (2026-10-16)
**What happened:** Answered "what decor is missing" by checking only `pack-decor.js` — missed all core decor items in `usePlantCatalog.js` (gazebos, arches, loungers, tables, pots, stairs, rocks).
**Fix:** `research/DECOR-DATABASE.md` is now the single source of truth for all decor. Always check it first.
**Rule:** Before answering any question about decor inventory or adding a decor item, read `DECOR-DATABASE.md`. Never grep only one source file.

## L097 — Sticker generator: ROB_ACCOUNT must match the Google account active in Brave debug (2026-10-08)
**What happened:** `sticker-generate-one.py` failed account verification between every run because `ROB_ACCOUNT` was hardcoded to `contactsunsetpoetvintage` but Brave debug was signed into `k3yh0l35tud10@gmail.com`.
**Two bugs found:**
1. `ROB_ACCOUNT` constant was stale — pointed to the old personal Google account, not the OpenClaw account now used in Brave debug.
2. `verify_account()` had `"contactsunsetpoetvintage"` baked directly into the injected JS string — it wasn't using the `ROB_ACCOUNT` variable at all, so updating the constant alone wasn't enough.
**Fix:** Updated `ROB_ACCOUNT = "k3yh0l35tud10"` AND rewrote `verify_account()` to use an f-string so it references `ROB_ACCOUNT` dynamically.
**Standing rule:** The Brave debug session uses `k3yh0l35tud10@gmail.com` (the OpenClaw Google account). If sticker generation fails account verification, check this constant first. Do NOT ask Rob to re-sign-in — fix the constant.

## L096 — scroll-to-item: use DOM querySelector + scrollIntoView, never estimated math (2026-09-21)
**What happened:** Implemented scroll-to-plant on Back using `row * ITEM_H` estimation. Was 11–40 items off depending on how far down the list the plant was.
**Root cause:** Section family headers between plant items add unaccounted height. The further down the list, the more headers have accumulated, so the error compounds.
**Fix:** `gridRef.current.querySelector('[data-plant-key="${key}"]')?.scrollIntoView({ block: 'start' })` — finds the exact DOM node, no math.
**Rule:** For any scroll-to-item feature, always use DOM element lookup + `scrollIntoView`. Never estimate pixel offsets from index — variable row heights, headers, gaps, and CSS changes will all break it.

## L095 — Fence/rock image onload: same cached-image bug as L080, applies to loadRockImage too (2026-09-21)
**What happened:** Picket fences loaded correctly from cloud but were invisible on page load. A colour change made them appear instantly.
**Root cause:** `loadRockImage()` in `rockBorderUtils.js` creates `new Image()` and relies on `onload` to resolve the promise. Browser-cached PNGs don't fire `onload` — promise hangs forever, `drawPicketFences()` never renders.
**Fix:** After `img.src = src`, immediately check: `if (img.complete && img.naturalWidth) { _imgCache[src] = img; resolve(img) }`. Commit: `8801c0a`.
**Rule:** Every `new Image()` + `img.src` pattern must include the `img.complete && img.naturalWidth` guard. L080 established this for decor variants — now confirmed applies to rock/fence images too. Apply universally.

## L094 — Pack system architecture — how it works and how to add new packs correctly (2026-09-20)

### How the pack system works (current architecture)

**Two separate concerns: tray display vs save/load key resolution.**

**Tray display (what users see):**
- `PLANT_CATALOG_TRAY` in `usePlantCatalog.js` is the single source of truth
- Built at module load from: `PLANT_CATALOG` (170 core entries) + `ALL_PACK_ENTRIES` (514 pack entries), filtered by `DECOR_FAMILIES`
- `ALL_PACK_ENTRIES` is a static merge of all 40 pack files, exported from `packs/index.js`
- Both `MobileSheet` and `PlantTray` use `PLANT_CATALOG_TRAY` directly as `allEntries` — no dynamic merging
- Search runs against `allEntries` — covers all 684 plants immediately on load
- `usePlantImages` preloads only core `PLANT_CATALOG` images (170) — pack images load inline on demand

**Save/load key resolution:**
- `useLazyPacks` still exists and `loadPack` is called in `GardenEditor` on mount
- This populates `loadedPacks` state used by `allEntries()` callback in the hook
- Used when a saved garden references a pack plant key — ensures the image can be restored
- Does NOT affect the tray display (tray uses static `PLANT_CATALOG_TRAY`, not `lazyPacks.loaded`)

**Decor/non-plant filtering:**
- `DECOR_FAMILIES = Set(['Decor', 'Water Feature', 'Fern / Groundcover'])`
- Any pack entry with a matching `family` field is excluded from the plant tray
- Decor items are placed via the Decor/Buildings menus, not the plant tray

### Workflow: adding a new plant pack

1. **Create** `app/src/data/packs/pack-<name>.js` with entries (key, label, size, latinName, searchTerms, traits, src)
2. **Add static import** to `packs/index.js`:
   ```js
   import { entries as _mypack } from './pack-<name>.js'
   ```
3. **Add to `ALL_PACK_ENTRIES`** in `packs/index.js`:
   ```js
   export const ALL_PACK_ENTRIES = [ ...existing..., ..._mypack ]
   ```
4. **Add to `PACK_REGISTRY`** in `packs/index.js` (for save/load key resolution):
   ```js
   { id: 'my-pack', label: '...', eager: false, loader: () => import('./pack-<name>.js'), families: ['...'] }
   ```
5. **If non-plant content** (decor, water features): set `family: 'Decor'` or `family: 'Water Feature'` on every entry so it's filtered from the tray
6. **Verify** by running dev server and searching a plant from the new pack — must appear in search results
7. **Commit PNG + pack JS + index.js together** — never commit a pack registration without its PNG files

### What NOT to do
- Never remove `ALL_PACK_ENTRIES` or revert `PLANT_CATALOG_TRAY` to core-only
- Never rebuild `allEntries` in `MobileSheet`/`PlantTray` from `lazyPacks.loaded` — that was the old broken path
- Never make `allEntries` a useMemo that depends on `lazyPacks` — it should just be `const allEntries = PLANT_CATALOG`
- Never push without verifying search works for a plant from a newly added pack
- Never forget to push to GitHub — Vercel only deploys from GitHub, not local commits

## L093 — PLANT_CATALOG_TRAY is the source of truth for the tray — never revert to dynamic-only loading (2026-09-19)
**What happened:** Lazy pack loading (dynamic `import()`) was unreliable on Capacitor/Android. 40 simultaneous dynamic imports on mount failed silently — packs never populated `loadedPacks` state, so the tray stopped at Feverfew (last core catalog entry). Scroll trigger also never fired on mobile.
**Root cause:** Dynamic imports on Capacitor Android are not reliable for 40 packs at boot. The lazy loading architecture worked in browser dev but broke in the native WebView.
**Fix:** Added `ALL_PACK_ENTRIES` static import in `packs/index.js` — all pack JS files are imported statically at module load. `PLANT_CATALOG_TRAY` in `usePlantCatalog.js` now merges core catalog + `ALL_PACK_ENTRIES` (filtered by `DECOR_FAMILIES`) at definition time. No dynamic imports needed for tray rendering.
**Architecture (current — DO NOT REVERT):**
- `packs/index.js` exports `ALL_PACK_ENTRIES` = static merge of all 40 pack entry arrays
- `usePlantCatalog.js` → `PLANT_CATALOG_TRAY` = `PLANT_CATALOG` + `ALL_PACK_ENTRIES` (minus decor families)
- Dynamic lazy loading (`loadPack`) still exists for save/load key resolution — that's fine
- MobileSheet + PlantTray both use `PLANT_CATALOG_TRAY` as the base — full catalog visible immediately
**Rule:** Never remove the static `ALL_PACK_ENTRIES` import or revert `PLANT_CATALOG_TRAY` to core-only. When adding new packs, add their entries to `ALL_PACK_ENTRIES` in `index.js`. Full plant access is non-negotiable.

## L092 — Non-plant packs MUST have family fields matching DECOR_FAMILIES (2026-09-19)
**What happened:** Created `pack-decor.js` without `family` fields on entries. The tray filter (`PLANT_CATALOG_TRAY`) only filters the core catalog by `DECOR_FAMILIES` — lazy pack entries bypassed it entirely and leaked gates, fences, fountain, patio table into the plant tray.
**Root cause:** Two separate filter paths: core catalog filtered at definition time, lazy pack entries merged raw into `allEntries` in PlantTray with no family filter applied.
**Fix:** (1) Add `family: 'Decor'` or `family: 'Water Feature'` to every entry in non-plant packs. (2) Apply `DECOR_FAMILIES` filter to lazy pack entries in PlantTray `allEntries` useMemo.
**Rule:** Any new pack whose content should NOT appear in the plant tray must: (a) set correct `family` fields on all entries, AND (b) confirm those family names are in `DECOR_FAMILIES` in `usePlantCatalog.js`. Verify in the tray before deploying.

## L091 — Lotus / white-flower plants can't use chroma key (2026-09-18)
**What happened:** Lotus petals are white/pale pink — similar to any bright background. Tried magenta, cyan, red, orange — Gemini always generates dark purple BG for lotus regardless. Even rembg (AI removal) ate the white petals.
**Root cause:** Gemini hardcodes a dark/moody background for lotus regardless of prompt. White petals can't be separated from bright backgrounds by colour. rembg treats white petals as background.
**Fix:** Dark purple BG actually works — it's far enough from pink/white petals that chroma key strips it cleanly. Accept that Gemini will use dark purple for lotus and use that as the target colour for stripping.
**Rule:** For plants with white/pale flowers, check the corner colour of the actual raw before assuming the BG is what the prompt specified. Sample corners, use that as chroma target.

## L090 — Dual-tab generation: use from the start (2026-09-18)
**What happened:** Rob pointed out mid-session that we had two Gemini tabs available but were only using one. Could have doubled throughput from the start.
**Fix:** At the beginning of any sticker generation session, navigate both Gemini tabs to fresh sessions via `Page.navigate` to `gemini.google.com/app`, then run two background PowerShell jobs with `--tab 0` and `--tab 1` simultaneously.
**Rule:** Always use dual-tab. Split the plant list in half, assign half to each tab job.

## L089 — Chroma key halo = 3 outer rings of contaminated pixels (2026-09-18)
**What happened:** Italian Cypress and others showed a persistent magenta/purple halo after standard pipeline processing.
**Root cause:** Anti-aliasing at BG/subject boundary creates 3-4 rings of BG-colour-contaminated pixels that the standard `dist < 80` threshold doesn't catch.
**Fix:** After primary removal, iterate 3-4 times: find outermost ring of opaque pixels adjacent to transparent, kill pixels matching BG tint. Confirmed ring RGB values for magenta: Ring1=#B925B1, Ring2=#780E72, Ring3=#4E0B4D.
**Rule:** For any sticker with visible halo, add 3-ring strip post-process. Don't go more than 4 rings or you eat into the plant.

## L088 — Cyan vs red vs magenta background choice (2026-09-18)
**Best background per plant type:**
- Magenta (#FF00FF): default for most plants. Avoid for blue/purple-flowered plants (bleeds into edge).
- Cyan (#00FFFF): good for blue/purple plants (water hyacinth, pickerel weed, etc). Avoid for green plants (bleeds into leaves).
- Red (#FF0000): good for green plants where cyan would bleed, and white-flowered plants. Avoid for red/orange-flowered plants.
- Orange (#FF6600): good for blue/purple and white plants. Avoid for orange/yellow plants.
**Gemini ignores bg colour for certain subjects** (lotus, some aquatics) — check raw corner pixels before assuming the bg matched the prompt.

## L087 — "Plants vs animals" prompt artifact (2026-09-18)
**What happened:** Agave and yucca prompts used the deciduous tree template which has "NO TRUNK, NO STEM, NO BARK VISIBLE" language. Gemini produced Plants-vs-Zombies-style stylized results.
**Fix:** Use the `plant` template for architectural/non-tree plants. Write shape descriptions that are direct and plant-specific without tree-specific negations.
**Rule:** Only use the `deciduous` template for actual trees. Use `plant` template for everything else.

## L086 — Re-processing sticker images introduces graininess (2026-09-17)
**What happened:** Daphne sticker had a white border artifact. Tried to fix by re-running chroma key pipeline on the already-processed `_nobg.png` file. Result was grainy/blurry.
**Root cause:** Re-processing an already-processed PNG compounds compression artifacts. The numpy float32 cast + chroma key soft transition creates noise when applied to an image that has already been through background removal.
**Fix:** Always regen from Gemini (fresh generation) when quality is poor. If re-processing from raw is needed: (1) crop white margin first, (2) run official sticker-pipeline.py on the clean crop, (3) resize to tier. Never re-process an already-processed sticker.
**White border fix:** If raw has a white margin around the cyan square — crop to non-white content first, save as temp PNG, then run sticker-pipeline.py with --chroma 00FFFF on the temp file.

## L085 — Sticker TODO list + plant/pack/database standardization (2026-09-17)
**What was built:** `research/STICKER-TODO.md` — single source of truth for unbuilt stickers. Auto-generated by comparing PLANT_LOOKUP (in `tools/sticker-generate-one.py`) vs actual PNGs in `app/public/stickers/`. 84 unbuilt, 234 built as of 2026-09-17.
**Key rules:**
1. **Ground truth = `app/public/stickers/`** — the actual PNG files in the app. Not PLANT_LOOKUP, not the pack JS files, not PLANT-DATABASE.md. If a PNG is there, the plant is built.
2. **STICKER-TODO.md = the checklist** — grouped by pack, wild items flagged `<!-- WILD - do last -->`, poppies noted as pending decision. Check off `- [x]` as each sticker is committed.
3. **Wild/non-garden plants flagged in PLANT_LOOKUP** with `# 🌿 WILD — do last` comment. 9 flagged entries: marsh fern, samphire, cape gooseberry, luffa, garland chrysanthemum, water spinach, sea kale, turkish rocket, sloe/blackthorn.
4. **Pack JS files** (`app/src/data/packs/`) have priority annotations in their header comments: `✅ DO FIRST` (pure garden plants) or `⚠️ MIXED` (some wild). All-complete packs have no annotation.
5. **PLANT-DATABASE.md** (`research/PLANT-DATABASE.md`) — detailed reference with Latin names, regions, traits. Not a reliable built/unbuilt tracker (column parsing is fragile). Use `app/public/stickers/` for that, not this file.
6. **Regenerating the TODO list:** Run `check_unbuilt` script pattern (compare PLANT_LOOKUP sticker IDs vs built PNG base IDs) — do not rely on pack JS entry count, those only reflect what's been added to pack files, not what's been generated.
7. **Pack JS files are NOT the source of truth for built status** — a plant can be generated + committed to `app/public/stickers/` before its pack JS entry is added. Always check the PNG folder.
8. **DO FIRST packs (10):** fruit-berry, fruit-citrus, fruit-melons, fruit-nuts, fruit-stone (mostly), fruit-tropical, fruit-vine, vegetables-brassica, vegetables-bulb, vegetables-legumes.
9. **MIXED packs (5):** vegetables-asian-greens, vegetables-fruiting, vegetables-perennial, vegetables-stem, ferns-woodland.
10. **Wildflower poppy decision still pending** as of 2026-09-17: field poppy + california poppy generated (in raw-archive), held pending Option A (separate stickers) vs Option B (colour variants).


## L084 — Dual-tab parallel sticker generation workflow (2026-09-16)
**What was built:** Two Gemini tabs in Brave Debug + two sub-agents, each targeting a tab by index via `--tab N` flag. Generates 2 stickers simultaneously — roughly 2x throughput.
**Key rules:**
1. **Prep PLANT_LOOKUP entries BEFORE spawning generators** — script exits immediately if plant isn't in lookup. Caused wasted runs early in the session.
2. **`Page.navigate` not button click** — `navigate_fresh()` now uses CDP `Page.navigate` to `gemini.google.com/app`. The old "New chat" button click caused race conditions where both tabs landed on the same session. CDP navigate is tab-specific and atomic.
3. **Telegram preview send from subprocess fails** — `openclaw` CLI hangs when called from Python subprocess. Fixed by removing the subprocess call entirely; main agent sends previews via message tool after each batch completes.
4. **Tab URLs must be distinct** — if both tabs show the same `/app/<id>` URL after navigation, they may share a session. `Page.navigate` to `/app` (no suffix) guarantees a fresh conversation.
5. **Batch approvals are faster** — Rob approves per batch (not per plant). Send all previews at once after both subagents finish; commit as one batch.
6. **Transient blob fetch failures are normal** — ~1 in 5 plants fails on first attempt. Script auto-retries once. If it still fails, spawn a `--force` retry as a separate sub-agent.

## L083 — Sticker asset size audit: PNG files are large, WebP conversion needed (2026-09-16)
**What:** Asset check revealed 380 stickers averaging 326 KB each — total 121 MB. 4 files were oversized (never resized by pipeline): phlox (1,171 KB at 1221px), two gazebos (~1,600 KB at 1256px). Fixed by resizing to correct tier sizes (M=256px, XL=512px) via Pillow Lanczos.
**Standing rule:** Always verify new stickers are at correct pixel dimensions. M=256px, S=160px, XS=96px, L=384px, XL=512px, XXL=512px.
**Next step:** WebP batch conversion would cut average size from 326 KB to ~70-100 KB. Do as a standalone session.

## L082 — Field Poppy / California Poppy are distinct plants, not variants of core Poppy (2026-09-16)
**Decision pending:** Core `poppy` sticker (`flower-daisy_poppy`) is the Oriental/garden poppy. Field Poppy (scarlet corn poppy) and California Poppy (orange, ferny foliage) look completely different — not colour variants, separate plants. Decision deferred to next session: Option A = separate tray stickers, Option B = colour variants under poppy with named labels.

## L081 — New plant packs must use the lazy pack system, never PLANT_CATALOG (2026-09-16)
**What happened:** Perennial stickers (Rudbeckia, Catmint, Shasta Daisy, Verbena, Gypsophila, Yarrow, Monarda) were added directly to `PLANT_CATALOG` in `usePlantCatalog.js`, which is always bundled and loaded at boot. This bloats the core bundle for every user.
**Rule:** All new plants go into a lazy pack file (`app/src/data/packs/pack-<name>.js`), registered in `index.js`. `PLANT_CATALOG` is core-only (backward compat). Never add new families to it.
**Pack sizing rule:** Minimum ~10 plants per pack before creating. Don't ship a pack with 1-2 stickers — accumulate the full batch first, then create the pack and register it in one commit.
**See:** Workflow 13 (Create / populate a lazy pack)

## L080 — Browser onload does not fire for cached images (2026-09-11)
**What happened:** Decor variant images restored correctly on first page load, but on refresh (when browser had images cached) the variant swap never applied — stickers reverted to catalog defaults.
**Root cause:** Setting `img.src` to a cached URL may not fire `onload` at all in some browsers. The restore logic relied entirely on `onload`.
**Fix:** After setting `img.src`, immediately check `if (img.complete && img.naturalWidth) applyVariant()` — handles the cached case synchronously.
**Rule:** Any time you use `img.onload` to apply logic after image load, always add the `complete` check immediately after setting `src`. Never assume `onload` fires for cached images.

## L079 — Decor variant panel: 4 places to update when adding a new decor group (2026-09-11)
**What:** Adding a new decor category to the single-tap/colour-picker system requires changes in exactly 4 places.
**Checklist:**
1. `useGardenState.js` → add key to `DECOR_VARIANTS` with `[{label, subtitle, size, colour, src}]`
2. `toolMenuData.jsx` → replace group+children entry with single flat entry `{ id: 'default-variant-id', label: 'Category Name', decorGroup: 'key' }`
3. `GardenEditor.jsx` DECOR_CATALOG → update all variant entries: add `decorGroup`, update `label` to category name, set correct `size`
4. Default placement id in toolMenuData must match the first variant's catalog key (so click-to-place drops the right default sticker)
**Miss any one:** panel falls through to generic plant panel, or wrong sticker placed on first tap.

## L078 — Sticker placement must use aspect-corrected W/H for centering, not raw SIZE (2026-09-11)
**What happened:** All stickers were placed slightly off-center — hit area misaligned with visual content.
**Root cause:** `addPlant()` placed the group at `x - SIZE/2, y - SIZE/2` but `makePlantGroup` adjusts W/H for aspect ratio. Non-square images render smaller than SIZE in one dimension, so the center was wrong.
**Fix:** Compute `_W` and `_H` from the loaded image's natural aspect ratio before calling `makePlantGroup`, then place at `x - _W/2, y - _H/2`.
**Affects:** ALL stickers, not just decor. Fix committed in `plantUtils.js`.

## L077 — Variant size swap must update Image + hitRect + Group, not just Image (2026-09-11)
**What happened:** Switching between fountain sizes (S/M/L) via colour picker left the bounding box and grab area at the original size.
**Root cause:** `handlePlantVariantChange` only called `konvaImg.width(px); konvaImg.height(px)` — the hitRect and Group kept original dimensions.
**Fix:** On variant swap with `newSize`: (1) compute aspect-corrected W/H, (2) update konvaImg, (3) update hitRect, (4) reposition Group by `(oldW-W)/2` to keep sticker visually centered, (5) update Group width/height.
**Rule:** Any time you resize a Konva Image inside a Group, also update the hitRect and Group, and reposition to stay centered.

## L076 — structDataRef restore must include ALL variant fields (2026-09-11)
**What happened:** Picket fence colours reverted to white on every hard refresh despite being saved correctly.
**Root cause:** `useSaveLoad.js` restore block wrote `structDataRef.current[entry.id]` but only included `rockVariant`, not `picketVariant`. So `drawPicketFences` always read `undefined` → fell back to `'white'`.
**Rule:** Any time a new variant/colour field is added to a struct type, it MUST be added in THREE places in `useSaveLoad.js`: (1) the save block, (2) the Group-type save block if applicable, (3) the `structDataRef.current[entry.id]` restore block. Missing any one of these causes silent colour loss on reload.
**Fix commit:** c6b8cf7

## L075 — Iterative async patching creates race conditions — do a clean rewrite instead (2026-09-11)
**What happened:** Spent ~2 hours adding async patches to `addPicketsToGroup` and `buildPicketFenceGroup` to fix colour loss, making the problem worse each time. Multiple async paths competed to render the same fence, with unpredictable winner.
**Root cause:** Each fix added another async render path without removing the old one. 4 separate places ended up calling `addPicketsToGroup` on overlapping async timelines.
**Rule:** When a rendering function has async timing issues, don't patch it — rewrite the render pipeline with a single clear owner:
1. Builder (`buildPicketFenceGroup`) — builds structure only, no rendering
2. Renderer (`addPicketsToGroup`) — pure sync, requires images already loaded, never self-triggers
3. Orchestrator (`drawPicketFences`) — single call site, preloads all images first, then renders synchronously
**Fix commit:** 4e9517e

## L074 — Async race: multiple render paths writing to same Konva Group (2026-09-11)
**What happened:** `buildPicketFenceGroup`, `drawPicketFences`, and `addPicketsToGroup` all called each other's render paths on overlapping async timelines. Whichever finished last "won" — sometimes white, sometimes correct.
**Symptom pattern:** Black/blue showed correctly (small files, loaded fast), red/cedar/sage showed white (larger files, lost the race).
**Rule:** One Konva Group should have exactly one code path responsible for its visual render at any given time. If multiple async paths can render the same node, you have a race condition. Identify the single owner and remove all others.

## L073 — Never start or restart the Vite dev server via OpenClaw exec (2026-09-11)
**What happened:** Every time `npm run dev` was run through OpenClaw exec, the session timed out (SIGKILL) and killed the Vite process with it. This caused repeated "server not loading" reports, wasted debugging time, and nearly crashed OpenClaw.
**Root cause:** OpenClaw exec sessions have a ~60s timeout. Vite is a long-running process — it gets SIGKILL'd when the exec session dies.
**Fix:** Rob starts the dev server manually via the **"Garden Mapper Dev Server"** desktop shortcut. It stays alive as long as that terminal window is open.
**Rule:** I never start or restart `npm run dev`. If localhost:5200 is down, I tell Rob to double-click the desktop shortcut. I do not run any start/stop/restart commands for the Vite server.
**Shortcut:** `C:\Users\RG\Desktop\Garden Mapper Dev Server.lnk` → runs `start-dev.bat`

## L072 — LogoBar.jsx has two render paths that must be kept in sync (2026-09-08)
**What happened:** Profile menu icons were inconsistent between mobile and desktop — 🖸 instead of 🖨 for Print, 🚲 instead of 🚪 for Sign Out.
**Root cause:** `LogoBar.jsx` has an early-return mobile render path and a separate desktop render path. Both contain a full copy of the profile menu JSX. They were edited independently and drifted.
**Rule:** Any change to the profile menu must be made in BOTH blocks. Always grep for the item text (e.g. "Print your Plan") to find both locations before editing.
**Fix commit:** `9956da5`

## L071 — Android grey placeholder fix: root cause was stale Konva nodes, not image loading (2026-09-08)
**Symptom:** ~50% of plant stickers showed grey question-mark placeholders on Android app cold open. Random images failed each time. Leaving the app open did NOT fix it. Manually re-loading the garden via "Your Gardens" fixed it instantly.
**Red herrings pursued:** Concurrent image loading, Capacitor thread pool contention, batch size, retry count — none of these were the cause.
**Root cause:** `loadGarden()` in `useSaveLoad.js` creates Konva `Image` nodes at render time using `loadedImages[entry.key] || makePlaceholderImage()`. On native (Capacitor), images stream in sequentially AFTER the garden renders. Konva nodes get placeholders. When `loadedImages` state fills in later, nothing tells Konva to update the existing nodes.
**Why re-loading worked:** triggered a fresh `loadGarden()` call which re-created all Konva nodes with the now-loaded images already in memory.
**Fix:** Added `useEffect` in `GardenEditor.jsx` watching `loadedImages`. On each update, walks the plant layer and calls `konvaImg.image(realImg)` + `plantLayer.batchDraw()` for any node whose image doesn't match the loaded one. Same pattern as the lazy pack image swap (already proven).
**Key diagnostic question:** "Does manually re-loading the garden fix it instantly?" If yes → stale Konva nodes, not a loading problem.
**Commits:** `b494ce2` (retry fix), `0e17e81` (GardenEditor retry), `ce4a307` (native-aware), `fa76e87` (sequential), `7f52d40` (root cause fix)
**Debug log:** `projects/garden-planner/IMAGE-LOADING-DEBUG.md`

## L070 — App icons vs in-app logos are distinct — never conflate them (2026-09-08)
**What happened:** When cleaning the app icon background, also replaced `garden-mapper-logo-gm.png`, `garden-mapper-logo.webp`, and `stickers/Logo.png` — all distinct in-app logos with their own design purpose. Had to revert.
**Rule:** There are two categories of logo files:
- **App icons** (favicon, PWA icons, Android mipmaps): generated from clean rembg master, white bg, safe zone padding. Touch freely when updating branding.
- **In-app logos** (`garden-mapper-logo-gm.png`, `garden-mapper-logo.webp`, `stickers/Logo.png`): unique designs used inside the app UI. Never replace unless Rob explicitly asks for each one by name.

## L069 — Gemini watermark removal: always scan + vision check before committing (2026-09-08)
**What happened:** Spent multiple back-and-forth rounds removing Gemini watermarks from pot stickers. Each time I thought it was clean, a fragment remained visible in-app.
**Root causes:**
1. Gemini watermarks on these images = TWO sparkle fragments (bottom-left AND bottom-right) + sometimes a horizontal line in the bottom 30px — not just one corner
2. Was iterating on already-edited files instead of restoring from original backup each time
3. Was erasing too conservatively (40px corner) when 100px was needed
4. Not running a mandatory pixel scan + vision check before committing
**Rules:**
- Always restore from original backup before re-editing — never chain edits
- Erase bottom 30px full width + bottom-left 100x100 + bottom-right 100x100 as the starting point
- After editing: pixel scan the erased zones (count non-transparent px — must be 0) AND run vision check asking specifically about all corners
- Do NOT commit until both checks pass
- Full workflow: WORKFLOWS.md section W

## L068 — Always verify prompt template exists before generating (2026-09-08)
**What happened:** Generated stickers using improvised/freeform prompts without checking STICKER-PROMPT-GUIDE.md first. The off-framework prompts weren't caught until after significant generation work had been done.
**Rule:** Before ANY sticker generation, look up the plant's Family Group in `STICKER-PROMPT-GUIDE.md`. If no template exists for that family group — STOP and tell Rob. Never generate from memory or improvisation.
**The line to say:** "No prompt template found for [Family Group] in STICKER-PROMPT-GUIDE.md — do you want to add one before I generate?"
**Added to Workflow 0 Step 4b.**

## L061 — Rock border coordinate system: group.x/y vs flatPoints (2026-08-13)
**The invariant:** `hitLine.points()` = LOCAL coords (relative to group origin). `group.x/y` = world offset. `getShapeWorldPts` = local + group.x/y = world coords.
**dragend handler:** absorbs group.x/y into flatPoints, resets group to (0,0). After any drag, group is always at (0,0).
**Load path:** group restores to `(x: lx, y: ly)`, flatPoints stay as local coords. Do NOT normalize flatPoints on load — that double-offsets them.
**Handle placement:** `h.x = flatPt.x + group.x` (world). **Handle write-back:** `cur[ptIdx] = { x: h.x() - (hitLine.x() + group.x()) }` = local.
**Stone placement:** `addStonesToGroup(group, hitLine.points(), ...)` — stones are children of group, rendered at local coords.
**Rule:** Never add group.x/y to flatPoints at build/load time. Only do it at dragend to normalize.

## L062 — Rock border edit handles: disable Group.draggable + remove dragmove listener during edit (2026-08-13)
**What happened:** In edit mode, dragging one handle caused all handles to jump. On mobile, Konva initiated drag on both the handle (uiLayer) and the Group (structLayer) simultaneously from the same touch.
**Fix:** In `enterEdit` for rock border: `shape.draggable(false)` + `shape.off('dragmove.edithandles')`. Re-enable on `exitEdit`.
**Rule:** Any Konva.Group used as a draggable struct must have drag disabled during point-edit mode.

## L063 — Mobile Konva tap on non-draggable nodes unreliable (2026-08-13)
**What happened:** Remove-mode handles set `draggable(false)` — on mobile, `tap` event didn’t fire reliably on non-draggable Konva.Circle nodes.
**Fix:** Keep handles draggable in remove mode. `dragmove` is already no-op'd via `removingPtRef` check.
**Rule:** On mobile, always keep Konva nodes `draggable:true` if you need tap events on them.

## L066 — Debug overlays: use them earlier, don't guess (2026-08-18)
**What happened:** Spent most of a day guessing at the handle/stone displacement root cause. One screenshot from a debug overlay (showing `hitLine.x/y = (12.7, 259.3)`) confirmed the root cause immediately.
**Rule:** When coordinate bugs appear on mobile and can't be reproduced in DevTools, add an on-screen debug overlay showing the key values. It takes 10 minutes and saves hours.
**Pattern:** `document.getElementById('__debug') || Object.assign(document.createElement('div'), { id:'__debug', style:'position:fixed;top:60px;...' })` then set `.textContent`.

## L067 — Rock border Group architecture: one coordinate model, applied everywhere (2026-08-18)
**What happened:** Rock border has been patched so many times with conflicting coordinate assumptions that Model A (world coords, normalize group to 0,0 on dragend) and Model B (local coords, group accumulates) are now mixed throughout the codebase. This causes stones to jump during drag.
**Rule:** Pick ONE model and make every code path consistent:
- `buildRockBorderGroup` initial flatPoints
- `dragend` normalization
- `addStonesToGroup` input coords
- `getShapeWorldPts` offset calculation
- `makeHandle` write-back
- save/load (lx/ly vs points)
**Before next fix:** Read fence Line drag code. Match rock border to it exactly.

## L064 — Mobile point drift: canvas touch pan vs handle drag race condition (2026-08-13, OPEN)
**Symptom:** In rock border edit mode on mobile, dragging one handle causes other handles to drift from the stone border. Web (mouse) works correctly.
**Root cause (suspected):** `onTouchStart` in GardenCanvas.jsx sets `touchPanStart` on every single-finger touch, including touches on edit handles. If the finger moves even slightly, both stage pan AND handle drag fire. Stage pan shifts the coordinate frame; `h.x()/h.y()` returns position in the shifted frame, which gets written as the wrong local point.
**Fix (not yet applied):** In `onTouchStart`, if `editingShapeRef.current` is set, skip setting `touchPanStart`: `if (editingShapeRef.current) { touchPanStart = null; return }`
**Status:** Open. Next session priority.

## L065 — Always git push immediately after commit — never assume auto-push (2026-08-13)
**What happened:** 5+ commits sat as local-only for hours. Vercel deploys from GitHub. Rob was testing old code the entire time.
**Fix:** Always run `git push origin main` right after `git commit`. Confirm with `git log --oneline origin/main -3`.
**Rule:** Commit + push is one atomic action. Never separate them.

## L057 — Custom struct types: use Konva.Group containing all children, never two separate objects (2026-08-12)
**What happened:** Rock border v1 used an invisible `Konva.Line` + a separate `Konva.Group` of stone images. Any move of the line left the stone group behind as a ghost. Spent ~2 hours on async cancel tokens, dragstart/dragend listeners, batchDraw patches — all failed.
**Root cause:** Two separate Konva objects can never be kept in perfect sync across async redraws, drag events, and point edits.
**Fix:** Single `Konva.Group` with the hit line AND stone images as children. Group is draggable — everything moves together. No sync code needed.
**Rule:** If a custom struct type has a visual representation that must move with a guide line — put both inside one `Konva.Group`. Never maintain two separate top-level objects.

## L058 — Konva.Line inside a Group: world coord offset must include parent Group position (2026-08-12)
**What happened:** Point edit handles placed at wrong positions. `getShapeWorldPts(hitLine)` returned coords in group-local space, not world space.
**Fix:** `const ox = shape.x() + (shape.parent instanceof Konva.Group ? shape.parent.x() : 0)` — add parent Group offset whenever a Line lives inside a Group.
**Also:** Handle dragmove write-back subtracts same Group offset: `lx = shape.x() + (parent Group x)`. Add-point click pos also needs Group offset subtracted before segment search.
**Rule:** Any time you pass a shape's children to a system that expects world coords (edit handles, add-point), account for all ancestor transforms.

## L059 — Konva click falls through transparent shapes to stage (2026-08-12)
**What happened:** Rock border hit line had `listening:false`. Stone images had `listening:false`. Every click passed through to the stage background → `e.target === stage` → pan mode triggered. Cursor showed grab hand instead of pointer.
**Fix:** Hit line `listening:true` so clicks are absorbed by the Group and don't reach the stage.
**Rule:** In any clickable Konva.Group, at least one child must have `listening:true` to prevent clicks falling through to the stage.

## L060 — `useSelection` transformer attaches to all Konva.Groups — exclude custom line tools (2026-08-12)
**What happened:** Rock border Group got scale/skew transformer handles — looked like an image resize box.
**Fix:** Check `d?.type === 'rock-border'` before attaching transformer: `if (sel && !structLocked && !isRockBorder && (shape instanceof Konva.Rect || shape instanceof Konva.Group))`.
**Rule:** Any new Group-based struct type must be explicitly excluded from the transformer in `useSelection`. The transformer should only attach to rect/circle structs and merged bed groups.

## L101 — Washed-out pink BG on Rob-provided images: detect corner colour, don't assume #FF00FF (2026-10-17)
**What happened:** Victorian lantern image had a washed-out pink background (~253,129,252) instead of standard magenta. Distance from #FF00FF was 130 — well outside process-rob-images.py's default tolerance of 80. Result: background survived the key pass and appeared in the output.
**Fix:** Sample the 4 image corners to detect actual BG colour before keying. Key against detected colour with tolerance 80, not against hardcoded #FF00FF.
**Rule:** Before running process-rob-images.py on any Rob image, sample the corners: `arr[0,0], arr[0,w-1], arr[h-1,0], arr[h-1,w-1]`. If the mean differs from (255,0,255) by more than 50, use corner-detected colour as the chroma key target. The script should be updated to do this automatically.

---

## L122 — Sticker src path migration: use .replace(/\.png$/, '.webp') pattern for forward compatibility (2026-11-19)

**Context:** WebP migration (2026-11-18/19) replaced all sticker PNGs with WebPs. Saved gardens in Supabase/localStorage still contained legacy `.png` src paths. On load, those paths 404'd and plants rendered as grey placeholders.

**Fix applied in `useSaveLoad.js`:** Three locations where src paths are reconstructed on garden load now run `.replace(/\.png$/, '.webp')` on the raw saved src before fetching:
1. `entry.src` reconstruction in the plant restore loop (~L684)
2. `entry.variantSrc` before loading colour variant images (~L729)
3. `displaySrc` in the post-restore image refresh loop (~L863)

**Forward compatibility rule:** Any time a sticker file is replaced or renamed in future, the same pattern applies — saved gardens will carry stale paths and need a migration shim on load. Do not rely on users clearing their cache.

**Next step (pre-launch):** Build a version-stamp system so sticker URLs include a content hash or deploy version (e.g. `?v=2`). This makes future replacements seamless — browsers re-fetch automatically when the version changes, no migration shims needed.

---

## L114 — Android APK asset safety: never rename or delete CDN-delivered files without a coordinated AAB upload (2026-11-03)

**Context:** The Play Console APK is frozen at the last uploaded AAB. It fetches stickers and sounds from Vercel CDN at runtime. Renaming or deleting those files breaks installed Android apps silently.

**Safe:** Adding new files, changing JS/JSX code, web-only deploys — Android unaffected until a new AAB is uploaded.

**Dangerous — stop and warn Rob first:**
- Renaming or deleting anything in `app/public/stickers/`, `app/public/sounds/`, or any CDN-delivered folder
- Changing URL structure or Vercel routing for public assets

**Rule:** Before any rename/delete in `app/public/` say: *"This affects files the installed APK fetches from Vercel. Users on the current Play Console version may lose access to [X]. Hold until next AAB release, or proceed knowing that risk?"* Rob decides.

**WebP task:** Covered in PROJECT.md TODO + L112. Do not start without Rob's go-ahead — it renames every sticker and must ship with a new AAB simultaneously.

