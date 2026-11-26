# Garden Mapper — Creature Animation Research Brief

**Date:** 2026-11-06  
**Scope:** Bumblebee, bird, chipmunk ambient animations for the Konva.js canvas garden app  
**Goal:** Charming, lightweight, mobile-safe "living garden" feel

---

## 1. Sprite Sheet Animation in Konva

### ✅ Konva.Sprite — Native Support

Konva has a first-class `Konva.Sprite` shape. No external animation library needed for frame-based playback.

**How it works:**
- You define an `animations` object mapping animation names to flat arrays of frame rectangles: `[x, y, width, height, x, y, width, height, ...]`
- Each set of 4 numbers = one frame's crop rect on the sprite sheet image
- `frameRate` controls playback speed (7–12 fps is typical for cartoon creatures)
- Call `.start()` / `.stop()` to play/pause

**Full working example:**
```js
import Konva from 'konva';

const animations = {
  fly: [
    0,   0, 64, 64,   // frame 1 — wings up
    64,  0, 64, 64,   // frame 2 — wings mid
    128, 0, 64, 64,   // frame 3 — wings down
    192, 0, 64, 64,   // frame 4 — wings mid-return
  ],
  land: [
    0,  64, 64, 64,   // frame 1
    64, 64, 64, 64,   // frame 2
  ],
};

const img = new Image();
img.onload = () => {
  const bee = new Konva.Sprite({
    x: 100,
    y: 150,
    image: img,
    animation: 'fly',
    animations,
    frameRate: 10,
    frameIndex: 0,
    listening: false,          // creatures don't need hit detection
    perfectDrawEnabled: false, // perf: skip buffer canvas
  });

  creatureLayer.add(bee);
  bee.start();

  // Switch animation on event
  bee.animation('land');

  // Listen for frame changes (useful for behavior triggers)
  bee.on('frameIndexChange', () => {
    if (bee.frameIndex() === animations.land.length / 4 - 1) {
      // last land frame reached → idle
    }
  });
};
img.src = '/assets/sprites/bumblebee-sheet.png';
```

**Key API:**
| Method/Prop | Purpose |
|---|---|
| `animations: { name: [x,y,w,h, ...] }` | Define frame rects |
| `animation('name')` | Switch active animation |
| `frameRate` | FPS (7–12 good for creatures) |
| `frameIndex()` | Current frame number |
| `start()` / `stop()` | Playback control |
| `isRunning()` | Check state |
| `on('frameIndexChange', cb)` | Frame-level event hook |

### Mobile Performance Limits

- **Konva.Sprite is canvas-drawn** — it redraws on its layer every frame tick
- **Critical rule:** Put all creatures on a **dedicated `Konva.Layer`** with `listening: false`. This prevents Konva from running hit detection (getImageData) on every touch/pointer event — the #1 cause of mobile lag.
- Keep the sprite sheet **small and power-of-two** (512×512 max). Mobile WebView decodes images on the CPU.
- 1–3 simultaneous animated sprites at 10 fps is very comfortable. 5+ starts to strain budget Android WebViews.
- Set `perfectDrawEnabled: false` on each sprite — it skips the intermediate buffer canvas draw that isn't needed for image sprites.

```js
// Dedicated creature layer — the right setup
const creatureLayer = new Konva.Layer({
  listening: false,       // no hit testing = much faster on mobile
});
stage.add(creatureLayer); // add AFTER main plant layer (renders on top)
```

---

## 2. CSS/Overlay Animation vs Konva Canvas Animation

### Two approaches:

| Factor | Konva Canvas Layer | CSS/DOM Overlay |
|---|---|---|
| Coordinate system | Same as garden canvas (easy to land on a flower at known x/y) | Must map canvas coords to screen coords — brittle on zoom/pan |
| z-index control | Controlled by layer stack order | Needs `position: absolute` over canvas container |
| Touch passthrough | `listening: false` on creature layer = zero overhead | Must set `pointer-events: none` on overlay div |
| Mobile performance | Good with dedicated layer + `listening: false` | CSS animations run on compositor thread — potentially smoother |
| Zoom/pan integration | Automatically inherits stage transform | Must be manually synced to stage offset/scale |
| Complexity | Lower — one system to maintain | Higher — two separate coordinate worlds |

### Verdict: **Use Konva canvas (dedicated layer)**

The app already uses Konva for all garden elements. Creatures need to know where the flowers are (to land on them). That coordinate mapping is trivial in Konva (just read the plant node's `x()`, `y()`) and very painful across a CSS overlay.

CSS overlay makes sense only if you want creatures that fly across the entire viewport *outside* the scrollable canvas area — like a bird flying across the whole screen edge-to-edge. That's a nice effect but adds complexity. Start with Konva-layer creatures; add a CSS overlay layer later as a bonus if desired.

**CSS overlay setup (if you do want it for screen-spanning creatures):**
```css
.creature-overlay {
  position: absolute;
  top: 0; left: 0;
  width: 100%; height: 100%;
  pointer-events: none;   /* all touches fall through to canvas below */
  z-index: 10;
  overflow: hidden;
}
```

---

## 3. Movement Path Animation

### Option A: `Konva.Animation` with Math (Recommended — zero deps)

`Konva.Animation` gives you a callback every rAF tick with `frame.time` (ms since start) and `frame.timeDiff`. You drive x/y yourself using math.

**Zigzag (bumblebee):**
```js
// Bezier lerp helper
function lerp(a, b, t) { return a + (b - a) * t; }
function easeInOut(t) { return t < 0.5 ? 2*t*t : -1+(4-2*t)*t; }

// Waypoints for the bee's path
const waypoints = [
  { x: 50,  y: 300 },
  { x: 200, y: 100 },
  { x: 350, y: 280 },
  { x: 500, y: 80  },
];
let segmentIndex = 0;
let segmentProgress = 0;
const segmentDuration = 1200; // ms per waypoint segment

const anim = new Konva.Animation((frame) => {
  segmentProgress += frame.timeDiff / segmentDuration;

  if (segmentProgress >= 1) {
    segmentProgress = 0;
    segmentIndex++;
    if (segmentIndex >= waypoints.length - 1) {
      anim.stop();
      stateMachine.transition('exit');
      return;
    }
  }

  const t = easeInOut(segmentProgress);
  const from = waypoints[segmentIndex];
  const to   = waypoints[segmentIndex + 1];

  bee.x(lerp(from.x, to.x, t));
  bee.y(lerp(from.y, to.y, t));

  // Wiggle on the y-axis for organic feel
  bee.y(bee.y() + Math.sin(frame.time / 150) * 6);

  // Flip sprite based on direction
  bee.scaleX(to.x > from.x ? 1 : -1);
  bee.offsetX(to.x > from.x ? 0 : 64); // flip around center

}, creatureLayer);

anim.start();
```

**Curved arc (bird landing on flower):**
```js
// Quadratic bezier: p0 → p1 (control) → p2 (target)
function bezier2(p0, p1, p2, t) {
  const mt = 1 - t;
  return {
    x: mt*mt*p0.x + 2*mt*t*p1.x + t*t*p2.x,
    y: mt*mt*p0.y + 2*mt*t*p1.y + t*t*p2.y,
  };
}

// Bird enters from top-right, arcs down to land on a flower
const flowerPos = { x: flowerNode.x(), y: flowerNode.y() };
const entryPos  = { x: stage.width() + 50, y: -50 };
const control   = { x: stage.width() * 0.6, y: 50 }; // arc shape

let t = 0;
const flightDuration = 2000;

const landAnim = new Konva.Animation((frame) => {
  t += frame.timeDiff / flightDuration;
  if (t >= 1) {
    t = 1;
    landAnim.stop();
    stateMachine.transition('landed');
  }
  const pos = bezier2(entryPos, control, flowerPos, easeInOut(t));
  bird.position(pos);
}, creatureLayer);

landAnim.start();
```

### Option B: `Konva.Tween` (Good for simple A→B moves)

Konva has built-in tweening for property interpolation. No path math needed, but limited to straight-line movement between two points (not curved).

```js
const tween = new Konva.Tween({
  node: chipmunk,
  duration: 0.5,          // seconds
  x: burrowX,
  y: burrowY,
  easing: Konva.Easings.EaseInOut,
  onFinish: () => stateMachine.transition('underground'),
});
tween.play();
```

Good for: chipmunk popping up/down (vertical only), bird hopping sideways.

### Option C: GSAP (Most powerful, but adds ~30KB gzipped)

GSAP animates JS object properties and calls a ticker. You can target Konva node attributes directly:

```js
import gsap from 'gsap';
import { MotionPathPlugin } from 'gsap/MotionPathPlugin';
gsap.registerPlugin(MotionPathPlugin);

// GSAP doesn't know about Konva — use a proxy object
const proxy = { x: bee.x(), y: bee.y() };
gsap.to(proxy, {
  duration: 3,
  motionPath: {
    path: [
      { x: 100, y: 200 },
      { x: 300, y: 50  },
      { x: 500, y: 220 },
    ],
    curviness: 1.5,
  },
  onUpdate: () => {
    bee.x(proxy.x);
    bee.y(proxy.y);
    creatureLayer.batchDraw(); // must manually trigger Konva redraw
  },
});
```

GSAP works fine in Capacitor WebView. The overhead is real but it's a one-time bundle cost (not runtime). **Skip it for MVP** — Konva.Animation math is sufficient and keeps the bundle lean.

### Recommendation: Konva.Animation for movement

Zigzag → manual waypoints with sin wiggle. Arc → bezier2 helper. Both are ~20 lines of code and run well on mobile.

---

## 4. Sprite Sheet Generation Pipeline

### Simplest path (AI → stitch):

**Step 1: Generate individual frames with AI**

Prompt template for Gemini/DALL-E/Midjourney:
```
Cartoon flat-art style bumblebee, transparent background, 
frame [N] of a 6-frame wing-flapping cycle, 
top-down slight angle, cute and friendly, 
consistent character, 64x64 pixels
```

Generate 4–6 frames per animation. Consistency across frames is the hard part — use the same model and same prompt with only the frame description changing.

**AI tools with sprite-aware output (2024):**
- **spritesheets.ai** — upload a character image, generates full animated sprite sheet (walk/idle/attack). Very promising, game-dev focused.
- **spritesheetmaker.ai** — text-to-sprite, pixel art or flat style, transparent PNG export
- **SpriteForge (spriteforge.online)** — MaxRects packing, transparent trim, animation preview

**Step 2: Stitch into a horizontal sprite sheet**

Option A — ImageMagick (free, local):
```bash
magick montage frame1.png frame2.png frame3.png frame4.png \
  -geometry +0+0 -tile 4x1 bumblebee-sheet.png
```

Option B — Sharp (Node.js, scriptable):
```js
import sharp from 'sharp';
// composite all frames side by side
```

Option C — Piskel (browser, free) — draw frames directly, exports sprite sheet PNG. Good for pixel art style.

### Frame count guide:

| Creature | Animation | Min frames | Convincing |
|---|---|---|---|
| Bumblebee | Wing flap | 3 | 4–6 |
| Bird | Flying | 4 | 6–8 |
| Bird | Landing flap | 2 | 3–4 |
| Chipmunk | Idle breathing | 2 | 3 |
| Chipmunk | Look around | 3 | 4–6 |
| Chipmunk | Pop up/dive | 3 | 4 |

**4 frames is the sweet spot** for convincing loops at 8–10 fps. The human eye fills in the gaps.

### Sprite sheet layout convention:

```
[frame0][frame1][frame2][frame3]   ← "fly" row
[frame0][frame1]                   ← "land" row
```

Frame rect definition in Konva:
```js
const animations = {
  fly:  [0, 0, 64, 64,  64, 0, 64, 64,  128, 0, 64, 64,  192, 0, 64, 64],
  land: [0, 64, 64, 64,  64, 64, 64, 64],
};
```

**Existing PNG stickers as starting point:** The app already has cartoon PNGs. These can be reused as the "static" fallback frame while proper sprite sheets are created. Ship creature movement first (using a single static image), then add sprite animation in a second pass.

---

## 5. Creature Behavior State Machine

### Plain JS approach (recommended — zero deps)

A simple object-based state machine is 30 lines and entirely sufficient:

```js
// creatureStateMachine.js

export function createCreatureStateMachine(creature, layer) {
  const states = {

    entering: {
      onEnter() {
        creature.startFlyingIn(); // triggers Konva.Animation path to canvas
      },
      transitions: {
        arrived: 'idle',
      },
    },

    idle: {
      timer: null,
      onEnter() {
        creature.playAnimation('idle');
        // Stay idle 2–5 seconds, then randomly move or exit
        const delay = 2000 + Math.random() * 3000;
        this.timer = setTimeout(() => {
          const roll = Math.random();
          if (roll < 0.6) machine.transition('wander');
          else            machine.transition('exiting');
        }, delay);
      },
      onExit() {
        clearTimeout(this.timer);
      },
      transitions: {
        wander:  'wandering',
        exiting: 'exiting',
      },
    },

    wandering: {
      onEnter() {
        // Pick a random nearby point and move there
        const target = creature.pickWanderTarget(layer);
        creature.moveTo(target, () => machine.transition('arrived'));
        creature.playAnimation('fly');
      },
      transitions: {
        arrived: 'idle',
      },
    },

    exiting: {
      onEnter() {
        creature.flyOffScreen(() => machine.transition('done'));
        creature.playAnimation('fly');
      },
      transitions: {
        done: 'done',
      },
    },

    done: {
      onEnter() {
        creature.destroy();
        layer.batchDraw();
      },
      transitions: {},
    },
  };

  let current = 'entering';

  const machine = {
    transition(event) {
      const currentState = states[current];
      const next = currentState.transitions[event];
      if (!next) {
        console.warn(`No transition '${event}' from state '${current}'`);
        return;
      }
      currentState.onExit?.();
      current = next;
      states[current].onEnter?.();
    },
    getState() { return current; },
  };

  // Kick off
  states[current].onEnter?.();
  return machine;
}
```

**Usage:**
```js
const bee = createBumblebee({ x: -50, y: 200 });
creatureLayer.add(bee.sprite);
const fsm = createCreatureStateMachine(bee, creatureLayer);
// bee now manages itself; FSM cleans up on done
```

### Why not XState?

XState is excellent for complex machines but adds ~25KB and significant conceptual overhead. For 3 creatures with 4–5 states each, plain JS objects are more readable and debuggable. If the system grows to 10+ creature types with parallel states, consider migrating.

---

## 6. Trigger Ideas — When Should Creatures Appear?

### Patterns from garden/simulation apps:

| Trigger | Mechanic | Feel |
|---|---|---|
| **Time-based ambient** | `setInterval` every 3–7 minutes, pick random creature | Background life, low-effort, always surprising |
| **Plant action** | User places a flower → bee appears within 10s | Cause-and-effect, rewarding, teaches ecosystem thinking |
| **Season-based** | Check `new Date().getMonth()` → spring=butterflies, summer=bumblebees, fall=chipmunks | Delight tied to real world |
| **Idle timer** | No user interaction for 60s → creature wanders in | Keeps app feeling alive between edits |
| **Sound-reactive** | Music changes → new creature type | Ties into existing Web Audio system |
| **Milestone** | First 5 plants placed → first bee visit | Tutorial-adjacent, celebratory |

### Recommendation for a garden app:

1. **Primary:** Time-based ambient (every 4 minutes, random creature, random entry edge)
2. **Secondary:** Plant action triggers — plant a flower or herb → ~30% chance bee appears soon
3. **Polish:** Season lookup for creature type selection (easy date check)

**Implementation skeleton:**
```js
// creatureScheduler.js
const SEASON_CREATURES = {
  spring: ['butterfly', 'bee'],
  summer: ['bee', 'bird'],
  fall:   ['chipmunk', 'bird'],
  winter: [],  // no creatures in winter
};

function getSeason() {
  const m = new Date().getMonth(); // 0–11
  if (m >= 2 && m <= 4) return 'spring';
  if (m >= 5 && m <= 7) return 'summer';
  if (m >= 8 && m <= 10) return 'fall';
  return 'winter';
}

function pickCreature() {
  const pool = SEASON_CREATURES[getSeason()];
  if (!pool.length) return null;
  return pool[Math.floor(Math.random() * pool.length)];
}

export function startAmbientCreatures(stage, creatureLayer) {
  function maybeSpawn() {
    if (Math.random() < 0.7) {  // 70% chance to actually spawn
      const type = pickCreature();
      if (type) spawnCreature(type, stage, creatureLayer);
    }
    // Schedule next spawn: 3–6 minutes
    setTimeout(maybeSpawn, 180_000 + Math.random() * 180_000);
  }

  // First spawn: 1–2 minutes after load
  setTimeout(maybeSpawn, 60_000 + Math.random() * 60_000);
}

// Called from plant placement handler
export function onPlantPlaced(plantType, stage, creatureLayer) {
  const flowerTypes = ['rose', 'sunflower', 'lavender', 'daisy'];
  if (flowerTypes.includes(plantType) && Math.random() < 0.4) {
    // Bee appears 5–15 seconds after planting
    setTimeout(() => spawnCreature('bee', stage, creatureLayer), 
      5000 + Math.random() * 10000);
  }
}
```

---

## 7. Concrete Recommendation — Full Implementation Path

### Phase 1: Foundation (Session 1 — ~4 hours)

**Goal:** One creature (bumblebee) on canvas, moving, looping

**Step 1 — Graphics (30 min)**
- Use `spritesheets.ai` or `spritesheetmaker.ai` with prompt: *"cartoon flat-art bumblebee, transparent background, 4-frame wing-flapping animation sprite sheet, horizontal layout, 64×64 each frame, cute garden style"*
- Export as PNG sprite sheet (256×64)
- Save to `src/assets/sprites/bumblebee-sheet.png`

**Step 2 — Creature layer setup (15 min)**
```js
// In your main Konva Stage setup
const creatureLayer = new Konva.Layer({ listening: false });
stage.add(creatureLayer); // must be after plant layer
```

**Step 3 — BumblebeeCreature class (60 min)**
```js
// src/creatures/BumblebeeCreature.js
import Konva from 'konva';

const BEE_ANIMATIONS = {
  fly: [0, 0, 64, 64,  64, 0, 64, 64,  128, 0, 64, 64,  192, 0, 64, 64],
};

export class BumblebeeCreature {
  constructor(startX, startY, spriteImg) {
    this.sprite = new Konva.Sprite({
      x: startX,
      y: startY,
      image: spriteImg,
      animation: 'fly',
      animations: BEE_ANIMATIONS,
      frameRate: 10,
      listening: false,
      perfectDrawEnabled: false,
    });
    this.sprite.start();
  }

  moveThroughPath(waypoints, layer, onDone) {
    let segIdx = 0;
    let segProg = 0;
    const duration = 1500; // ms per segment

    function lerp(a, b, t) { return a + (b - a) * t; }
    function ease(t) { return t < 0.5 ? 2*t*t : -1+(4-2*t)*t; }

    const anim = new Konva.Animation((frame) => {
      segProg += frame.timeDiff / duration;
      if (segProg >= 1) {
        segProg = 0;
        segIdx++;
        if (segIdx >= waypoints.length - 1) {
          anim.stop();
          onDone?.();
          return;
        }
      }
      const t = ease(segProg);
      const from = waypoints[segIdx];
      const to   = waypoints[segIdx + 1];
      this.sprite.x(lerp(from.x, to.x, t));
      // Add organic y-wobble
      this.sprite.y(lerp(from.y, to.y, t) + Math.sin(frame.time / 160) * 8);
      this.sprite.scaleX(to.x > from.x ? 1 : -1);
    }, layer);

    anim.start();
    return anim;
  }

  destroy() {
    this.sprite.stop();
    this.sprite.destroy();
  }
}
```

**Step 4 — State machine + scheduler (60 min)**
- Implement `createCreatureStateMachine` as above
- Implement `startAmbientCreatures` scheduler
- Wire into React component lifecycle (`useEffect` with cleanup)

**Step 5 — React integration (30 min)**
```jsx
// In your main canvas component
useEffect(() => {
  const img = new Image();
  img.onload = () => {
    window._beeImg = img; // cache it
  };
  img.src = '/assets/sprites/bumblebee-sheet.png';

  const cleanup = startAmbientCreatures(stage, creatureLayer);
  return cleanup; // stop interval on unmount
}, []);
```

---

### Phase 2: Second Creature + Polish (Session 2 — ~3 hours)

- Add chipmunk (pop-up/look-around/dive animation using `Konva.Tween` for vertical movement)
- Add bird (bezier arc landing on a flower)
- Add seasonal selection logic
- Add plant-placement trigger for bee

---

### Technology Summary

| Concern | Decision | Rationale |
|---|---|---|
| Sprite animation | `Konva.Sprite` | Native, no deps, solid mobile perf |
| Movement | `Konva.Animation` + manual math | Lightest, full control, no bundle cost |
| State machine | Plain JS object | 30 lines, zero deps, fully readable |
| Graphics | AI sprite sheet tool (spritesheets.ai) | Fastest path to usable assets |
| Frame count | 4 frames per animation | Sweet spot for convincing loops |
| Layer setup | Dedicated `Konva.Layer({ listening: false })` | Critical for mobile perf |
| Trigger | Ambient timer + plant action | Natural feel, low complexity |
| CSS overlay | Not recommended for MVP | Coordinate sync pain outweighs benefits |

---

### Pitfalls to Avoid

1. **Don't animate on the main plant layer** — always use a dedicated creature layer
2. **Don't forget `listening: false`** on both the layer and each sprite node
3. **Don't load images inside the animation loop** — preload all sprite sheets at app start
4. **Don't run more than 3 simultaneous animated creatures** on budget Android WebViews
5. **Don't use `layer.draw()` in hot paths** — use `layer.batchDraw()` (debounced internally by Konva)
6. **Flip sprites using `scaleX(-1)` + adjust `offsetX`**, not by loading a mirrored image
7. **Clean up `Konva.Animation` instances** when React components unmount — they hold a reference to the layer and will keep running

---

*Brief compiled by Computer (OpenClaw subagent) — 2026-11-06*
