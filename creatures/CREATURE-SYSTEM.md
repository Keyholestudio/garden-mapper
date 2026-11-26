# Creature System — Reference Guide
_Last updated: 2026-11-25_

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

## Known Issues / Watch Items

- **Seam curl:** If waypoints placed very close to each other at start/end, spline can still curl slightly. Workaround: space first and last points apart.
- **Click-to-close-dot unreliable:** Coordinate offset between container div and canvas element. Workaround: use Enter key or Close Loop button instead.
- **White background on bee wings:** Bee frames have semi-white wing pixels — flood-fill removal leaves ~2000 semi-transparent edge pixels. Acceptable at app scale, invisible at XS size.
- **Performance:** `Konva.Animation` runs on `requestAnimationFrame` (~60fps). One bee = negligible. 10+ bees on the same layer may need batching. Not a v1 concern.
