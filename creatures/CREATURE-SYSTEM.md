# Creature System — Reference Guide
_Last updated: 2026-12-24_

---

## What This Is

A proof-of-concept animation system for Garden Mapper. A "creature" is a sticker that follows an invisible path loop continuously. First creature: bumblebee. Future: chipmunk, farmer, butterfly.

**Current state:** Standalone demo only (`creature-test.html`). Not yet integrated into the app.

---

## Local Demo Server

### Location
```
C:\Users\RG\.openclaw\workspace\projects\garden-planner\
```

### Launch
```powershell
cd "C:\Users\RG\.openclaw\workspace\projects\garden-planner"
& "C:\Users\RG\AppData\Local\Python\bin\python3.exe" -m http.server 9000
```

### URLs
| Mode | URL |
|------|-----|
| Preview (figure-8 default) | http://localhost:9000/creature-test.html |
| Record mode (draw your own path) | http://localhost:9000/creature-test.html?record |

### Hard refresh after code changes
`Ctrl+Shift+R` in the browser — clears cache and reloads.

### Stop server
Find the PowerShell session running it and `Ctrl+C`, or close the terminal.

---

## File Structure

```
projects/garden-planner/
├── creature-test.html          ← The demo (preview + record mode)
├── creatures/
│   └── CREATURE-SYSTEM.md      ← This file
└── creature-bees/
    ├── Bee-Up-Right.png        ← Original frames (white BG)
    ├── Bee-Down-Right.png
    ├── Bee-Up-Left.png
    ├── Bee-Down-Left.png
    ├── VertBee-Up-Right.png
    ├── VertBee-Down-Right.png
    ├── VertBee-Up-Left.png
    ├── VertBee-Down-Left.png
    ├── remove_bg.py            ← BG removal script
    └── transparent/            ← Processed frames (transparent BG) ← THESE ARE USED
        ├── Bee-Up-Right.png
        ├── Bee-Down-Right.png
        ├── Bee-Up-Left.png
        ├── Bee-Down-Left.png
        ├── VertBee-Up-Right.png
        ├── VertBee-Down-Right.png
        ├── VertBee-Up-Left.png
        └── VertBee-Down-Left.png
```

---

## Frame Naming Convention

| Filename prefix | Meaning | Used when |
|----------------|---------|-----------|
| `Bee-Up-Right` | Horizontal travel, wings up, facing right | Moving right, wings up phase |
| `Bee-Down-Right` | Horizontal travel, wings down, facing right | Moving right, wings down phase |
| `Bee-Up-Left` | Horizontal travel, wings up, facing left | Moving left, wings up phase |
| `Bee-Down-Left` | Horizontal travel, wings down, facing left | Moving left, wings down phase |
| `VertBee-Up-Right` | Vertical travel, wings up, right-facing | Moving up/down, wings up phase |
| `VertBee-Down-Right` | Vertical travel, wings down, right-facing | Moving up/down, wings down phase |
| `VertBee-Up-Left` | Vertical travel, wings up, left-facing | Moving up/down (left side), wings up |
| `VertBee-Down-Left` | Vertical travel, wings down, left-facing | Moving up/down (left side), wings down |

**Direction classification logic (in code):**
- `isVert = |sin(angle)| > 0.5 AND |cos(angle)| < 0.5`
- `goingRight = cos(angle) >= 0`
- Wing phase alternates on a timer independent of position

---

## Key Code Sections in creature-test.html

### 1. FRAMES object — swap images here for a new creature
```js
const FRAMES = {
  right_up:    'creature-bees/transparent/Bee-Up-Right.png',
  right_down:  'creature-bees/transparent/Bee-Down-Right.png',
  left_up:     'creature-bees/transparent/Bee-Up-Left.png',
  left_down:   'creature-bees/transparent/Bee-Down-Left.png',
  vert_up_r:   'creature-bees/transparent/VertBee-Up-Right.png',
  vert_down_r: 'creature-bees/transparent/VertBee-Down-Right.png',
  vert_up_l:   'creature-bees/transparent/VertBee-Up-Left.png',
  vert_down_l: 'creature-bees/transparent/VertBee-Down-Left.png',
};
```
To use a different creature: create a new folder with 8 frames following the same naming pattern, process with `remove_bg.py`, update the paths above.

### 2. Default path — the figure-8
```js
const f8raw = [
  {x:560,y:250}, {x:580,y:160}, ...
];
```
Replace with the JSON output from record mode to use a custom route.

### 3. Speed and wing rate defaults
```js
let speed = 120;   // px/s — good lazy bee: 80-120, busy bee: 200+
let wingFps = 8;   // flaps per second
let BEE_SIZE = 50; // display px — XS plant size in app
```

### 4. Catmull-Rom smoothing
Converts raw waypoints into a smooth dense curve. Tension = 0.25 (tighter = less overshoot at corners). Subdivisions = 20 (more = smoother, heavier).

### 5. posOnPath — the animation engine
Takes `distTravelled` (cumulative px), finds position + angle on the smoothed path using binary search on precomputed distances. The bee's x/y comes from here every frame.

---

## Record Mode — How to Author a Path

1. Open `http://localhost:9000/creature-test.html?record`
2. Click the canvas to place waypoints (minimum 5)
3. When done, press **Enter** or click **"Close Loop ↩"** button
4. Bee immediately starts following your path — adjust speed/size sliders
5. Click **"Copy Path JSON"** — paste the JSON array into chat
6. That JSON becomes the creature's baked-in route in the app

**Tips:**
- Place waypoints at direction changes (corners of an oval, inflection points of a figure-8)
- 8–16 waypoints is plenty — the spline smooths between them
- Avoid placing points too close together at the start/end — causes seam curl
- Use Undo to remove last point, Clear to start over

---

## Background Removal

Script: `creature-bees/remove_bg.py`

```powershell
& "C:\Users\RG\AppData\Local\Python\bin\python3.exe" "C:\Users\RG\.openclaw\workspace\projects\garden-planner\creature-bees\remove_bg.py"
```

Uses flood-fill from corners (tolerance 30). Works well for pixel art with hard edges and white backgrounds. Output goes to `transparent/` subfolder.

**Does NOT work well for:** soft shadows, anti-aliased edges, gradient backgrounds. For those, use rembg (AI-based) or Gemini-generated images with magenta/cyan BG + existing sticker pipeline.

---

## Swapping to a Different Creature

1. Create `creature-bees/[animal-name]/` with 8 PNG frames (white BG ok)
2. Update `INPUT_DIR` in `remove_bg.py` and run it → outputs to `transparent/`
3. In `creature-test.html`, update the `FRAMES` object paths
4. If the new creature only has 4 frames (no vertical variants), simplify `getFrame()`:
   ```js
   function getFrame(dir, wing) {
     const w = wing ? 'down' : 'up';
     return dir.goingRight ? imgs[`right_${w}`] : imgs[`left_${w}`];
   }
   ```
5. Hard refresh, preview, record a new path if needed

---

## App Integration Plan (next session)

**What needs to be built:**
1. Copy transparent bee PNGs into `app/public/creatures/bee/`
2. Create `src/data/creatures.js` — creature registry with name, frames, default path JSON, speed, wingFps
3. Add a `creatureLayer` to Konva stage (above plant layer, below UI layer)
4. `useCreatures.js` hook — loads creature definitions, runs animation loop per placed creature
5. Catalog entry in a new `pack-creatures.js` — tray icon, place-from-tray like any sticker
6. Save/load: creature type + position + path key (not full path — path stored in creature definition)

**The baked-in path:**
- Rob records path in record mode → copies JSON
- JSON goes into `creatures.js` as `defaultPath` for the bee
- All placed bees use this same path, centered on where user dropped them (coordinates scaled relative to drop point)

**What does NOT need to be built for v1:**
- Multiple paths per creature type
- User-editable paths
- Creature-to-path assignment UI
- Performance optimization (only 1-2 creatures expected in v1)

---

## Defaults Agreed

| Setting | Value | Notes |
|---------|-------|-------|
| Speed | 80–120 px/s | 120 is current default, may tune down |
| Wing rate | 8 fps | Feels natural |
| Size | ~40–50px | XS/S plant size |
| Path tension | 0.25 | Tighter than default, reduces seam curl |
| Subdivisions | 20 | Smooth enough, not heavy |

---

---

## Animation Engine — timeDiff Cap (all creatures)

**Rule:** Always cap `frame.timeDiff` to 100ms before converting to seconds.

```js
const dt = Math.min(frame.timeDiff, 100) / 1000
```

**Why:** Konva's `Animation` is driven by `requestAnimationFrame`. When the user switches tabs or backgrounds the app, the browser pauses rAF. On return, `frame.timeDiff` reports the entire elapsed time since the last frame — could be 30+ seconds. Without the cap, the engine burns through all pending frame time in one tick, causing the creature to visibly rush/snap through frames to "catch up".

**100ms = ~6 frames at 60fps** — enough to cover a brief frame drop without any visible stutter on return. This fix applies to all creature types (path-follow and idle-dash) since they share the same animation loop.

---

## Idle-Dash Creature Type (Squirrel)

A second animation type alongside the bee's path-follow engine. Defined by `animType: 'idle-dash'` in the creature registry.

### Concept

Instead of following a recorded spline path, an idle-dash creature:
1. Sits at an anchor point and cycles through a **frame sequence** (the "idle" loop)
2. Periodically executes a **run arc** — dashing left, crossing through center, running right, then returning — using per-frame `offsetX` values relative to the anchor
3. Returns to the idle loop and repeats

### Frame Naming — Squirrel

| Key | File | Used when |
|---|---|---|
| `idle_1` | `squirrel_1.png` | Transition in |
| `idle_2` | `squirrel_2.png` | Transition in |
| `idle_3` | `squirrel_3.png` | Nibbling (alternates with 3.5) |
| `idle_3_5` | `squirrel_3.5.png` | Nibbling (alternates with 3) |
| `idle_4` | `squirrel_4.png` | Transition out |
| `idle_5` | `squirrel_5.png` | Movement prep (alternates with 5.5) |
| `idle_5_5` | `squirrel_5.5.png` | Movement prep |
| `idle_6` | `squirrel_6.png` | Pre-dash (alternates with 6.5) |
| `idle_6_5` | `squirrel_6.5.png` | Pre-dash |
| `idle_7` | `squirrel_7.png` | Final pre-dash pose |
| `dash_l0` | `squirrel_10.png` | Squirrel **faces right** — used at center pause + far-right pivot |
| `dash_l1` | `squirrel_10.1.png` | Mid-stride, facing right |
| `dash_l2` | `squirrel_10.2.png` | Full stride, facing right |
| `dash_r0` | `squirrel_11.png` | Squirrel **faces left** — used at far-left pivot + far-right pause |
| `dash_r1` | `squirrel_11.1.png` | Mid-stride, facing left |
| `dash_r2` | `squirrel_11.2.png` | Full stride, facing left |

**Critical direction rule:**
- Frames `10/10.1/10.2` (squirrel faces RIGHT) are used when the squirrel is moving LEFT or returning from the right side
- Frames `11/11.1/11.2` (squirrel faces LEFT) are used when the squirrel is moving RIGHT or returning from the left side
- This is counter-intuitive but correct — the squirrel faces the direction it came FROM, not where it's going, to suggest momentum and reversal

### offsetX System

Each run step carries an `offsetX` value in **squirrel-widths** (not pixels). `useCreatures` multiplies by `def.size` (45px) to get world pixels:

```js
const offsetPx = step.offsetX * def.size  // e.g. -4.0 * 45 = -180px
```

The squirrel's canvas position is always:
```
group.x = anchorX - halfSize + offsetPx
```

Negative offsetX = left of anchor. Positive = right.

### Full Run Arc (M size)

The run arc is one continuous sequence (not two separate dashes):

| Step | Frame | offsetX | Duration |
|---|---|---|---|
| 1 | `squirrel_10` | 0 | 1000ms — pause at center |
| 2 | `squirrel_10.1` | −1 | 200ms |
| 3 | `squirrel_10.2` | −2 | 200ms |
| 4 | `squirrel_10.1` | −3 | 200ms |
| 5 | `squirrel_10.2` | −4 | 200ms |
| 6 | `squirrel_10` | −4 | 500ms — pause far left |
| 7 | `squirrel_11` | −4 | 500ms — pivot (direction change) |
| 8–14 | `squirrel_11.1/11.2` alternating | −3 → +4 | 200ms each — run right through center |
| 15 | `squirrel_11` | +4 | 500ms — pause far right |
| 16 | `squirrel_10` | +4 | 500ms — pivot |
| 17–20 | `squirrel_10.1/10.2` alternating | +3 → 0 | 200ms each — return to center |

Total arc: ~6.6s. Total travel: ±4 squirrel-widths = ±180px at 45px display size.

### Nibble Phase (true idle)

The 3/3.5 alternation is the squirrel's real resting state. Duration is **random 60–120 seconds** per visit, rolled fresh each time the squirrel enters the nibble block.

Implemented via a budget system in `tickIdleDash()`:
- `nibbleStart: true` on the first nibble step triggers a budget roll
- `nibble: true` on subsequent steps marks them as part of the loop
- When budget > 0 and the last nibble step is reached, engine loops back to `nibbleBlockStart`
- When budget ≤ 0, engine skips to frame 4 and continues
- Budget resets to `undefined` on each full sequence cycle and on drag

### Image Export Specs

| Property | Value |
|---|---|
| Canvas size | 128×128px |
| Background | Transparent PNG |
| Display size | 45px (SIZE_MAP key: `SQUIRREL`) |
| Squirrel positioning | Centred in canvas for idle frames; for run frames, body at leading edge of canvas in direction of travel |
| Format on disk | PNG (convert to WebP before production deploy) |
| Location | `app/public/creatures/squirrel/` |

### Key Files

| File | Purpose |
|---|---|
| `app/src/data/creatures.js` | SQUIRREL_FRAMES, SQUIRREL_IDLE_SEQUENCE, SQUIRREL_RUN_RIGHT, registry entry |
| `app/src/hooks/useCreatures.js` | `tickIdleDash()`, `getIdleDashFrame()`, idle-dash init + render branch in animation loop |
| `app/src/hooks/useGardenState.js` | `SIZE_MAP.SQUIRREL = 45`, `DECOR_VARIANTS.squirrel` swatch variants |
| `app/src/components/toolMenuData.jsx` | `PATH_SUBS` entry for Garden Friends panel |
| `app/src/components/GardenEditor.jsx` | `GARDEN_FRIENDS_CATALOG.squirrel`, `CREATURE_IDS` set |

---

## Known Issues / Watch Items

- **Seam curl:** If waypoints placed very close to each other at start/end, spline can still curl slightly. Workaround: space first and last points apart.
- **Click-to-close-dot unreliable:** Coordinate offset between container div and canvas element. Workaround: use Enter key or Close Loop button instead.
- **White background on bee wings:** Bee frames have semi-white wing pixels — flood-fill removal leaves ~2000 semi-transparent edge pixels. Acceptable at app scale, invisible at XS size.
- **Performance:** `Konva.Animation` runs on `requestAnimationFrame` (~60fps). One bee = negligible. 10+ bees on the same layer may need batching. Not a v1 concern.
