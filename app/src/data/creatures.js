// creatures.js — Creature registry for Garden Mapper
//
// COORDINATE SYSTEM: paths are stored in FEET.
// useCreatures.js multiplies by UNIT_PX (32px/ft) to get world pixels.
// This means S=5ft, M=10ft, L=20ft routes stay correctly sized regardless
// of zoom level or garden dimensions.
//
// To convert a recorded path (recording canvas = 700×400px):
//   1. Find bounding box of raw waypoints
//   2. Scale so the longest axis = target feet (preserving aspect ratio)
//   3. Translate centroid to (0,0)
//
// S route target: ~5ft wide
// M route target: ~10ft wide
// L route target: ~20ft wide (placeholder until Rob records it)

const BEE_FRAMES = {
  right_up:    '/creatures/bee/Bee-Up-Right.png',
  right_down:  '/creatures/bee/Bee-Down-Right.png',
  left_up:     '/creatures/bee/Bee-Up-Left.png',
  left_down:   '/creatures/bee/Bee-Down-Left.png',
  vert_up_r:   '/creatures/bee/VertBee-Up-Right.png',
  vert_down_r: '/creatures/bee/VertBee-Down-Right.png',
  vert_up_l:   '/creatures/bee/VertBee-Up-Left.png',
  vert_down_l: '/creatures/bee/VertBee-Down-Left.png',
}

// Normalize raw recorded waypoints (recording px) to feet, centred on (0,0).
// targetFt = desired width of the longest axis in feet.
function normalizePath(raw, targetFt) {
  const xs = raw.map(p => p.x), ys = raw.map(p => p.y)
  const minX = Math.min(...xs), maxX = Math.max(...xs)
  const minY = Math.min(...ys), maxY = Math.max(...ys)
  const spanX = maxX - minX || 1
  const spanY = maxY - minY || 1
  const scale = targetFt / Math.max(spanX, spanY) // px → ft, longest axis = targetFt
  const cx = (minX + maxX) / 2
  const cy = (minY + maxY) / 2
  return raw.map(p => ({
    x: (p.x - cx) * scale,
    y: (p.y - cy) * scale,
  }))
}

// S path — recorded by Rob 2026-11-26 → normalized to 5ft span
const PATH_S = normalizePath([
  {"x":161,"y":227},{"x":267,"y":173},{"x":358,"y":220},{"x":468,"y":178},
  {"x":589,"y":223},{"x":450,"y":265},{"x":337,"y":189},{"x":227,"y":267},
], 5)

// M path — recorded by Rob 2026-11-26 → normalized to 10ft span
const PATH_M = normalizePath([
  {"x":318,"y":206},{"x":379,"y":182},{"x":436,"y":209},{"x":495,"y":177},
  {"x":538,"y":213},{"x":606,"y":183},{"x":648,"y":214},{"x":582,"y":252},
  {"x":513,"y":205},{"x":461,"y":246},{"x":396,"y":203},{"x":332,"y":246},
  {"x":253,"y":207},{"x":183,"y":245},{"x":137,"y":201},{"x":60,"y":214},
  {"x":39,"y":164},{"x":149,"y":153},{"x":199,"y":195},{"x":272,"y":163},
], 10)

// L path — recorded by Rob 2026-11-26 → normalized to 20ft span
const PATH_L = normalizePath([
  {"x":113,"y":94},{"x":268,"y":90},{"x":71,"y":194},{"x":319,"y":255},
  {"x":152,"y":304},{"x":536,"y":343},{"x":297,"y":404},{"x":649,"y":229},
  {"x":405,"y":202},{"x":635,"y":80},{"x":330,"y":59},
], 20)

// ─── Squirrel frames ────────────────────────────────────────────────────────
// Idle frames 1–11 (including half-frames) + run frames 10/10.1/10.2/11/11.1/11.2
// All PNGs are 128×128, transparent background.
const SQUIRREL_FRAMES = {
  // Idle sequence (stationary)
  idle_1:    '/creatures/squirrel/squirrel_1.png',
  idle_2:    '/creatures/squirrel/squirrel_2.png',
  idle_3:    '/creatures/squirrel/squirrel_3.png',
  idle_3_5:  '/creatures/squirrel/squirrel_3.5.png',
  idle_4:    '/creatures/squirrel/squirrel_4.png',
  idle_5:    '/creatures/squirrel/squirrel_5.png',
  idle_5_5:  '/creatures/squirrel/squirrel_5.5.png',
  idle_6:    '/creatures/squirrel/squirrel_6.png',
  idle_6_5:  '/creatures/squirrel/squirrel_6.5.png',
  idle_7:    '/creatures/squirrel/squirrel_7.png',
  // Dash LEFT: frames 10/10.1/10.2 — squirrel faces right, body moves LEFT (neg offsetX)
  dash_l0:   '/creatures/squirrel/squirrel_10.png',
  dash_l1:   '/creatures/squirrel/squirrel_10.1.png',
  dash_l2:   '/creatures/squirrel/squirrel_10.2.png',
  // Dash RIGHT: frames 11/11.1/11.2 — squirrel faces left, body moves RIGHT (pos offsetX)
  dash_r0:   '/creatures/squirrel/squirrel_11.png',
  dash_r1:   '/creatures/squirrel/squirrel_11.1.png',
  dash_r2:   '/creatures/squirrel/squirrel_11.2.png',
}

// Full animation sequence.
// The 3/3.5 nibble phase is the true "idle" — duration is random 1–2 minutes.
// A special { nibble: true } sentinel tells useCreatures to inject a random hold
// for the entire nibble block rather than a fixed durationMs.
// All other frames have fixed durations.
const SQUIRREL_IDLE_SEQUENCE = [
  { key: 'idle_1',   durationMs: 1000 },
  { key: 'idle_2',   durationMs: 1000 },
  // 3/3.5 nibble — random 60–120s total, alternating at 250ms each.
  // useCreatures detects nibbleStart:true to roll the total duration,
  // and nibble:true on each step to consume time from that budget.
  { key: 'idle_3',   durationMs: 250, nibbleStart: true },
  { key: 'idle_3_5', durationMs: 250, nibble: true },
  { key: 'idle_3',   durationMs: 250, nibble: true },
  { key: 'idle_3_5', durationMs: 250, nibble: true },
  { key: 'idle_3',   durationMs: 250, nibble: true },
  { key: 'idle_3_5', durationMs: 250, nibble: true },
  { key: 'idle_3',   durationMs: 250, nibble: true },
  { key: 'idle_3_5', durationMs: 250, nibble: true },
  { key: 'idle_3',   durationMs: 250, nibble: true },
  { key: 'idle_3_5', durationMs: 250, nibble: true },
  { key: 'idle_3',   durationMs: 250, nibble: true },
  { key: 'idle_3_5', durationMs: 250, nibble: true },
  { key: 'idle_3',   durationMs: 250, nibble: true },
  { key: 'idle_3_5', durationMs: 250, nibble: true },
  { key: 'idle_3',   durationMs: 250, nibble: true },
  { key: 'idle_3_5', durationMs: 250, nibble: true },
  { key: 'idle_3',   durationMs: 250, nibble: true },
  { key: 'idle_3_5', durationMs: 250, nibble: true },
  { key: 'idle_3',   durationMs: 250, nibble: true },
  { key: 'idle_3_5', durationMs: 250, nibble: true },  // ← loop back to idle_3 until budget exhausted
  { key: 'idle_4',   durationMs: 1000 },
  // 5/5.5 loop — 8 alternations × 500ms = 4s
  { key: 'idle_5',   durationMs: 500 },
  { key: 'idle_5_5', durationMs: 500 },
  { key: 'idle_5',   durationMs: 500 },
  { key: 'idle_5_5', durationMs: 500 },
  { key: 'idle_5',   durationMs: 500 },
  { key: 'idle_5_5', durationMs: 500 },
  { key: 'idle_5',   durationMs: 500 },
  { key: 'idle_5_5', durationMs: 500 },
  // 6/6.5 loop — 6 alternations × 500ms = 3s
  { key: 'idle_6',   durationMs: 500 },
  { key: 'idle_6_5', durationMs: 500 },
  { key: 'idle_6',   durationMs: 500 },
  { key: 'idle_6_5', durationMs: 500 },
  { key: 'idle_6',   durationMs: 500 },
  { key: 'idle_6_5', durationMs: 500 },
  { key: 'idle_7',   durationMs: 1000 },
]

// RUN SEQUENCE — one continuous left-then-right arc, then back to center.
//
// offsetX is in squirrel-widths (multiplied by def.size=45px in useCreatures).
// Negative = left of anchor, positive = right of anchor.
//
// Frame naming reminder:
//   dash_l0/l1/l2 = squirrel_10/10.1/10.2  (faces right, used when moving LEFT or returning from right)
//   dash_r0/r1/r2 = squirrel_11/11.1/11.2  (faces left, used when moving RIGHT or returning from left)
//
// Full arc:
//   START center(10, 1s)
//   → dash LEFT:  10.1@-1, 10.2@-2, 10.1@-3, 10.2@-4  (each 200ms)
//   → pause far left: 10@-4 (500ms)
//   → pivot: 11@-4 (500ms)  ← facing direction change
//   → cross back through left, through center, out to right:
//     11.1@-4→-3→-2→-1→0→+1→+2→+3, 11.2@+4 each 200ms
//   → pause far right: 11@+4 (500ms)
//   → pivot: 10@+4 (500ms)
//   → return right→center: 10.1@+3, 10.2@+2, 10.1@+1, 10.2@0  each 200ms
//   → idle resumes

// SQUIRREL_RUN_RIGHT is the trigger name but it IS the full left+right arc.
// SQUIRREL_RUN_LEFT is unused (run always goes full arc from one trigger).
const SQUIRREL_RUN_RIGHT = [
  // — Pause at center before leaving —
  { key: 'dash_l0', offsetX:  0.0, durationMs: 1000 }, // frame 10, center, 1s

  // — Dash LEFT (10-series, negative offsetX) —
  { key: 'dash_l1', offsetX: -1.0, durationMs: 200 },  // 10.1, -1 width
  { key: 'dash_l2', offsetX: -2.0, durationMs: 200 },  // 10.2, -2 widths
  { key: 'dash_l1', offsetX: -3.0, durationMs: 200 },  // 10.1, -3 widths
  { key: 'dash_l2', offsetX: -4.0, durationMs: 200 },  // 10.2, -4 widths

  // — Pause at far left —
  { key: 'dash_l0', offsetX: -4.0, durationMs: 500 },  // frame 10, -4 widths, 0.5s

  // — Pivot / direction change —
  { key: 'dash_r0', offsetX: -4.0, durationMs: 500 },  // frame 11, -4 widths, 0.5s

  // — Run RIGHT through left, through center, out to right (11-series) —
  { key: 'dash_r1', offsetX: -3.0, durationMs: 200 },  // 11.1, -3 widths
  { key: 'dash_r2', offsetX: -2.0, durationMs: 200 },  // 11.2, -2 widths
  { key: 'dash_r1', offsetX: -1.0, durationMs: 200 },  // 11.1, -1 width
  { key: 'dash_r2', offsetX:  0.0, durationMs: 200 },  // 11.2, center
  { key: 'dash_r1', offsetX: +1.0, durationMs: 200 },  // 11.1, +1 width
  { key: 'dash_r2', offsetX: +2.0, durationMs: 200 },  // 11.2, +2 widths
  { key: 'dash_r1', offsetX: +3.0, durationMs: 200 },  // 11.1, +3 widths
  { key: 'dash_r2', offsetX: +4.0, durationMs: 200 },  // 11.2, +4 widths  (removed — see below)

  // — Pause at far right —
  { key: 'dash_r0', offsetX: +4.0, durationMs: 500 },  // frame 11, +4 widths, 0.5s

  // — Pivot / direction change —
  { key: 'dash_l0', offsetX: +4.0, durationMs: 500 },  // frame 10, +4 widths, 0.5s

  // — Return LEFT toward center (10-series) —
  { key: 'dash_l1', offsetX: +3.0, durationMs: 200 },  // 10.1, +3 widths
  { key: 'dash_l2', offsetX: +2.0, durationMs: 200 },  // 10.2, +2 widths
  { key: 'dash_l1', offsetX: +1.0, durationMs: 200 },  // 10.1, +1 width
  { key: 'dash_l2', offsetX:  0.0, durationMs: 200 },  // 10.2, center → idle resumes
]

// Not used — full arc is always triggered as SQUIRREL_RUN_RIGHT regardless of direction.
const SQUIRREL_RUN_LEFT = SQUIRREL_RUN_RIGHT

export const CREATURE_REGISTRY = {
  bumbler: {
    id: 'bumbler',
    name: 'Bumbler',
    subtitle: 'Bumblebee',
    description: "Your garden's fuzzy explorer",
    size: 15,       // display px — same for all route variants
    speed: 22,      // px/s (world pixels per second at zoom=1)
    wingFps: 5,
    pathTension: 0.25,
    pathSubdivisions: 20,
    frames: BEE_FRAMES,
    // Paths are in FEET (centred on origin). useCreatures multiplies by UNIT_PX.
    paths: { S: PATH_S, M: PATH_M, L: PATH_L },
    defaultPath: PATH_M,
  },

  squirrel: {
    id: 'squirrel',
    name: 'Squirrel',
    subtitle: 'Red Squirrel',
    description: "Your garden's curious visitor",
    size: 45,                     // display px
    animType: 'idle-dash',        // signals useCreatures to use the idle+dash engine
    idleSequence: SQUIRREL_IDLE_SEQUENCE,
    runRight: SQUIRREL_RUN_RIGHT,
    runLeft:  SQUIRREL_RUN_LEFT,
    idleCyclesBeforeDash: [1, 2], // dash after 1 or 2 full idle cycles (random)
    frames: SQUIRREL_FRAMES,
    // S/M/L = how far the squirrel dashes (multiples of display size)
    // dashReach is in squirrel-widths (multiplied by size in useCreatures)
    paths: { S: { dashReach: 1.5 }, M: { dashReach: 3 }, L: { dashReach: 5 } },
    defaultPath: { dashReach: 3 },
  },
}

export const CREATURE_ORDER = ['bumbler', 'squirrel']
