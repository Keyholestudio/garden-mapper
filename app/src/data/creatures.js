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
}

export const CREATURE_ORDER = ['bumbler']
