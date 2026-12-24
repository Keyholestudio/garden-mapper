// useCreatures.js — Creature animation engine for Garden Mapper
//
// Garden Friends are placed exactly like Decor (family: 'Garden Friend').
// This hook scans plantLayer every animation frame for nodes whose plantDataRef
// entry has family === 'Garden Friend', and animates them along their path.
//
// No nodes are created here — placement, copy, lock, drag, delete, save/load
// all work through the existing plant system for free.

import { useRef, useEffect, useCallback } from 'react'
import Konva from 'konva'
import { CREATURE_REGISTRY } from '../data/creatures.js'

// ─── Catmull-Rom helpers ─────────────────────────────────────────────────────

function catmullRomSegment(p0, p1, p2, p3, t, tension = 0.25) {
  const t2 = t * t
  const t3 = t2 * t
  return {
    x: 0.5 * (
      (2 * p1.x) +
      (-p0.x + p2.x) * tension * t +
      (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * tension * t2 +
      (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * tension * t3
    ),
    y: 0.5 * (
      (2 * p1.y) +
      (-p0.y + p2.y) * tension * t +
      (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * tension * t2 +
      (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * tension * t3
    ),
  }
}

function buildSpline(waypoints, tension = 0.25, subdivisions = 20) {
  const pts = waypoints
  const n = pts.length
  const curve = []
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n]
    const p1 = pts[i]
    const p2 = pts[(i + 1) % n]
    const p3 = pts[(i + 2) % n]
    for (let s = 0; s < subdivisions; s++) {
      curve.push(catmullRomSegment(p0, p1, p2, p3, s / subdivisions, tension))
    }
  }
  return curve
}

function buildDistanceTable(curve) {
  const dists = [0]
  for (let i = 1; i < curve.length; i++) {
    const dx = curve[i].x - curve[i - 1].x
    const dy = curve[i].y - curve[i - 1].y
    dists.push(dists[i - 1] + Math.sqrt(dx * dx + dy * dy))
  }
  return dists
}

function posOnPath(distTravelled, curve, dists) {
  const total = dists[dists.length - 1]
  const d = ((distTravelled % total) + total) % total
  let lo = 0, hi = dists.length - 1
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1
    if (dists[mid] <= d) lo = mid
    else hi = mid
  }
  const seg = (d - dists[lo]) / (dists[hi] - dists[lo] || 1)
  const p = curve[lo]
  const q = curve[hi] || curve[0]
  return {
    x: p.x + (q.x - p.x) * seg,
    y: p.y + (q.y - p.y) * seg,
    angle: Math.atan2(q.y - p.y, q.x - p.x),
  }
}

function getFrame(imgs, angle, wingPhase) {
  const cosA = Math.cos(angle)
  const sinA = Math.sin(angle)
  const isVert = Math.abs(sinA) > 0.5 && Math.abs(cosA) < 0.5
  const goingRight = cosA >= 0
  const wing = wingPhase ? 'down' : 'up'
  if (isVert) return wingPhase ? (goingRight ? imgs.vert_down_r : imgs.vert_down_l)
                               : (goingRight ? imgs.vert_up_r   : imgs.vert_up_l)
  return wingPhase ? (goingRight ? imgs.right_down : imgs.left_down)
                   : (goingRight ? imgs.right_up   : imgs.left_up)
}

// Convert a path stored in FEET (centred on origin) to world pixels centred on (cx, cy).
// UNIT_PX = 32px per foot (matches the garden grid: CELL_PX=8, CELL_IN=3 → 1ft=32px).
const UNIT_PX = 32

function buildPathAroundCentre(def, cx, cy, _gardenW, _gardenH, raw) {
  raw = raw || def.defaultPath
  return raw.map(p => ({
    x: cx + p.x * UNIT_PX,
    y: cy + p.y * UNIT_PX,
  }))
}

// ─── Idle-dash engine helpers (squirrel) ────────────────────────────────────

// Advance an idle-dash creature's state by dt seconds.
// Returns true if the Konva group position/image needs updating.
function tickIdleDash(s, dt, def) {
  s.elapsed += dt

  if (s.phase === 'idle') {
    const seq  = def.idleSequence
    const step = seq[s.idleStep]
    const hold = step.durationMs / 1000

    // nibbleStart: roll a random budget (60–120s) when we first enter the nibble block
    if (step.nibbleStart && s.nibbleBudget === undefined) {
      s.nibbleBudget = 60 + Math.random() * 60  // seconds
      s.nibbleBlockStart = s.idleStep
    }

    if (s.elapsed >= hold) {
      s.elapsed -= hold

      // If we're in the nibble block, consume time from budget
      if (step.nibble || step.nibbleStart) {
        s.nibbleBudget -= hold
        // Find the last nibble step index so we know the block boundary
        const seq = def.idleSequence
        let lastNibbleIdx = s.idleStep
        for (let i = s.idleStep + 1; i < seq.length; i++) {
          if (seq[i].nibble) lastNibbleIdx = i
          else break
        }
        const isLastNibbleStep = s.idleStep === lastNibbleIdx

        if (s.nibbleBudget > 0 && isLastNibbleStep) {
          // Budget remaining — loop back to nibbleBlockStart to keep nibbling
          s.idleStep = s.nibbleBlockStart
          return true
        } else if (s.nibbleBudget <= 0) {
          // Budget exhausted — skip to first non-nibble step after the block
          s.nibbleBudget = undefined
          s.nibbleBlockStart = undefined
          // Advance past all remaining nibble steps
          s.idleStep++
          while (s.idleStep < seq.length && (seq[s.idleStep].nibble || seq[s.idleStep].nibbleStart)) {
            s.idleStep++
          }
          return true
        }
      }

      s.idleStep++
      if (s.idleStep >= seq.length) {
        s.idleStep = 0
        s.nibbleBudget = undefined  // reset nibble budget for next cycle
        s.nibbleBlockStart = undefined
        s.idleCycles++
        // Check if it's time to dash
        if (s.idleCycles >= s.cyclesBeforeDash) {
          s.idleCycles = 0
          // Pick a random number of cycles for next dash trigger
          const [cMin, cMax] = def.idleCyclesBeforeDash
          s.cyclesBeforeDash = cMin + Math.floor(Math.random() * (cMax - cMin + 1))
          // Always trigger the full arc (run_right = full left+right arc)
          s.phase    = 'run_right'
          s.runStep  = 0
          s.elapsed  = 0
        }
      }
    }
    return true
  }

  if (s.phase === 'run_right' || s.phase === 'run_left') {
    const seq  = s.phase === 'run_right' ? def.runRight : def.runLeft
    const step = seq[s.runStep]
    if (!step) { s.phase = 'idle'; s.runStep = 0; s.elapsed = 0; return true }
    const hold = step.durationMs / 1000
    if (s.elapsed >= hold) {
      s.elapsed -= hold
      s.runStep++
      if (s.runStep >= seq.length) {
        s.phase   = 'idle'
        s.runStep = 0
        s.elapsed = 0
      }
    }
    return true
  }

  return false
}

// Compute the current display frame key + x offset for an idle-dash state.
function getIdleDashFrame(s, def) {
  if (s.phase === 'idle') {
    const step = def.idleSequence[s.idleStep] || def.idleSequence[0]
    return { frameKey: step.key, offsetX: 0 }
  }
  const seq  = s.phase === 'run_right' ? def.runRight : def.runLeft
  const step = seq[Math.min(s.runStep, seq.length - 1)]
  // offsetX is in squirrel-widths; multiply by size to get px
  const offsetPx = (step ? step.offsetX : 0) * def.size
  return { frameKey: step ? step.key : 'idle_1', offsetX: offsetPx }
}

// ─── Main hook ───────────────────────────────────────────────────────────────

export function useCreatures(stageRef, layersRef, plantDataRef) {
  const animRef   = useRef(null)
  const stateRef  = useRef({})   // { [plantId]: { distTravelled, wingPhase, wingTimer, curve, dists, def } }
  const imgsRef   = useRef({})   // { bumbler: { right_up, right_down, ... } }
  const readyRef  = useRef(false)

  // Load all creature frames once on mount (all registered creatures)
  useEffect(() => {
    const allDefs = Object.values(CREATURE_REGISTRY)
    let totalFrames = 0
    let loadedFrames = 0
    // Count total frames across all creatures
    allDefs.forEach(def => { totalFrames += Object.keys(def.frames).length })
    allDefs.forEach(def => {
      const keys = Object.keys(def.frames)
      const imgs = {}
      keys.forEach(key => {
        const img = new window.Image()
        img.onload = () => {
          imgs[key] = img
          loadedFrames++
          imgsRef.current[def.id] = imgs
          if (loadedFrames >= totalFrames) readyRef.current = true
        }
        img.onerror = () => {
          loadedFrames++
          if (loadedFrames >= totalFrames) readyRef.current = true
        }
        img.src = def.frames[key]
      })
    })
    return () => { imgsRef.current = {}; readyRef.current = false }
  }, [])

  // Start or restart the animation loop
  const ensureAnimation = useCallback(() => {
    if (animRef.current) return
    const layer = layersRef?.current?.plantLayer
    if (!layer) return

    animRef.current = new Konva.Animation((frame) => {
      if (!readyRef.current) return
      // Cap dt to 100ms max — prevents catch-up rush after tab switch/background
      const dt = Math.min(frame.timeDiff, 100) / 1000
      const data = plantDataRef?.current || {}
      const nodes = layer.find('Group')

      nodes.forEach(group => {
        const id = group.id()
        const d = data[id]
        if (!d || d.family !== 'Garden Friend') return

        // Look up or build animation state for this node
        // Bust cache if route size changed (user picked S/M/L swatch)
        const def = CREATURE_REGISTRY[d.decorGroup]
        if (!def) return

        const currentRouteSize = d.creaturePathSize || 'M'
        if (stateRef.current[id] && stateRef.current[id].routeSize !== currentRouteSize) {
          delete stateRef.current[id]
        }

        // ── Init state per creature type ──
        if (!stateRef.current[id]) {
          const cx = group.x() + (group.width() || def.size) / 2
          const cy = group.y() + (group.height() || def.size) / 2
          const sizeKey = currentRouteSize

          if (def.animType === 'idle-dash') {
            // Squirrel (and future idle-dash creatures)
            const [cMin, cMax] = def.idleCyclesBeforeDash
            stateRef.current[id] = {
              animType: 'idle-dash',
              phase: 'idle',
              idleStep: 0,
              idleCycles: 0,
              cyclesBeforeDash: cMin + Math.floor(Math.random() * (cMax - cMin + 1)),
              runStep: 0,
              elapsed: Math.random() * 0.5,  // small random phase offset so multiples don't sync
              nibbleBudget: undefined,        // rolled fresh when squirrel first enters nibble block
              nibbleBlockStart: undefined,
              anchorX: cx,
              anchorY: cy,
              wasDragging: false,
              def,
              routeSize: sizeKey,
            }
          } else {
            // Bee (path-follow)
            const stage = stageRef?.current
            const stageW = stage?.width() || 800
            const stageH = stage?.height() || 600
            const rawPath = (def.paths && def.paths[sizeKey]) || def.defaultPath
            const scaledPath = buildPathAroundCentre(def, cx, cy, stageW, stageH, rawPath)
            const curve = buildSpline(scaledPath, def.pathTension, def.pathSubdivisions)
            const dists = buildDistanceTable(curve)
            const totalDist = dists[dists.length - 1]
            stateRef.current[id] = {
              animType: 'path',
              distTravelled: Math.random() * totalDist,
              wingPhase: false,
              wingTimer: 0,
              wasDragging: false,
              curve,
              dists,
              def,
              routeSize: sizeKey,
              anchorX: cx,
              anchorY: cy,
            }
          }
        }

        const s = stateRef.current[id]
        const nowDragging = group.isDragging()

        // ── Drag-end: re-anchor creature to new position ──
        if (s.wasDragging && !nowDragging) {
          const cx = group.x() + (group.width() || def.size) / 2
          const cy = group.y() + (group.height() || def.size) / 2
          s.anchorX = cx
          s.anchorY = cy
          if (s.animType === 'path') {
            const stage = stageRef?.current
            const stageW = stage?.width() || 800
            const stageH = stage?.height() || 600
            const rawPath = (def.paths && def.paths[s.routeSize]) || def.defaultPath
            const scaledPath = buildPathAroundCentre(def, cx, cy, stageW, stageH, rawPath)
            s.curve = buildSpline(scaledPath, def.pathTension, def.pathSubdivisions)
            s.dists = buildDistanceTable(s.curve)
            s.distTravelled = 0
          }
        }
        s.wasDragging = nowDragging

        const imgs = imgsRef.current[d.decorGroup]
        if (!imgs) return

        // ── Tick + render by type ──
        if (s.animType === 'idle-dash') {
          if (!nowDragging) tickIdleDash(s, dt, def)
          const { frameKey, offsetX } = getIdleDashFrame(s, def)
          const img = imgs[frameKey] || imgs['idle_1']
          const imgNode = group.findOne('Image')
          if (imgNode) imgNode.image(img)
          if (!d.locked && !nowDragging) {
            const halfSize = (group.width() || def.size) / 2
            group.position({
              x: s.anchorX - halfSize + offsetX,
              y: s.anchorY - (group.height() || def.size) / 2,
            })
          }
        } else {
          // path-follow (bee)
          if (!nowDragging) s.distTravelled += s.def.speed * dt
          s.wingTimer += dt
          if (s.wingTimer >= 1 / s.def.wingFps) {
            s.wingPhase = !s.wingPhase
            s.wingTimer = 0
          }
          const pos = posOnPath(s.distTravelled, s.curve, s.dists)
          const img = getFrame(imgs, pos.angle, s.wingPhase)
          const imgNode = group.findOne('Image')
          if (imgNode) imgNode.image(img)
          if (!d.locked && !nowDragging) {
            group.position({ x: pos.x - (group.width() || s.def.size) / 2, y: pos.y - (group.height() || s.def.size) / 2 })
          }
        }
      })
    }, layer)

    animRef.current.start()
  }, [layersRef, plantDataRef, stageRef])

  // Clean up stateRef entries for destroyed nodes
  const pruneDeadCreatures = useCallback(() => {
    const layer = layersRef?.current?.plantLayer
    if (!layer) return
    Object.keys(stateRef.current).forEach(id => {
      if (!layer.findOne('#' + id)) delete stateRef.current[id]
    })
  }, [layersRef])

  // Called externally when a Garden Friend is placed or loaded
  const notifyCreaturePlaced = useCallback(() => {
    ensureAnimation()
  }, [ensureAnimation])

  // Called externally when a creature is deleted (cleans up path state)
  const notifyCreatureRemoved = useCallback((id) => {
    delete stateRef.current[id]
    pruneDeadCreatures()
  }, [pruneDeadCreatures])

  useEffect(() => {
    return () => {
      if (animRef.current) { animRef.current.stop(); animRef.current = null }
    }
  }, [])

  return { notifyCreaturePlaced, notifyCreatureRemoved, ensureAnimation, creatureStateRef: stateRef }
}
