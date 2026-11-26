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

// ─── Main hook ───────────────────────────────────────────────────────────────

export function useCreatures(stageRef, layersRef, plantDataRef) {
  const animRef   = useRef(null)
  const stateRef  = useRef({})   // { [plantId]: { distTravelled, wingPhase, wingTimer, curve, dists, def } }
  const imgsRef   = useRef({})   // { bumbler: { right_up, right_down, ... } }
  const readyRef  = useRef(false)

  // Load all creature frames once on mount
  useEffect(() => {
    const def = CREATURE_REGISTRY.bumbler
    const keys = Object.keys(def.frames)
    let loaded = 0
    const imgs = {}
    keys.forEach(key => {
      const img = new window.Image()
      img.onload = () => {
        imgs[key] = img
        loaded++
        if (loaded === keys.length) {
          imgsRef.current.bumbler = imgs
          readyRef.current = true
        }
      }
      img.onerror = () => { loaded++; if (loaded === keys.length) readyRef.current = true }
      img.src = def.frames[key]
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
      const dt = frame.timeDiff / 1000
      const data = plantDataRef?.current || {}
      const nodes = layer.find('Group')

      nodes.forEach(group => {
        const id = group.id()
        const d = data[id]
        if (!d || d.family !== 'Garden Friend') return

        // Look up or build animation state for this node
        // Bust cache if route size changed (user picked S/M/L swatch)
        const currentRouteSize = d.creaturePathSize || 'M'
        if (stateRef.current[id] && stateRef.current[id].routeSize !== currentRouteSize) {
          delete stateRef.current[id]
        }
        if (!stateRef.current[id]) {
          const def = CREATURE_REGISTRY[d.decorGroup] || CREATURE_REGISTRY.bumbler
          const stage = stageRef?.current
          const stageW = stage?.width() || 800
          const stageH = stage?.height() || 600

          // Pick path by route size (creaturePathSize set by swatch click, falls back to 'M')
          const sizeKey = d.creaturePathSize || 'M'
          const rawPath = (def.paths && def.paths[sizeKey]) || def.defaultPath

          // Centre path on the node's current position
          const cx = group.x() + (group.width() || def.size) / 2
          const cy = group.y() + (group.height() || def.size) / 2
          const scaledPath = buildPathAroundCentre(def, cx, cy, stageW, stageH, rawPath)
          const curve = buildSpline(scaledPath, def.pathTension, def.pathSubdivisions)
          const dists = buildDistanceTable(curve)
          const anchorX = cx
          const anchorY = cy
          const totalDist = dists[dists.length - 1]
          stateRef.current[id] = {
            distTravelled: Math.random() * totalDist, // random start position — no lockstep on refresh
            wingPhase: false,
            wingTimer: 0,
            wasDragging: false,
            curve,
            dists,
            def,
            routeSize: sizeKey,
            anchorX,
            anchorY,
          }
        }

        const s = stateRef.current[id]

        // Detect drag end: was dragging last frame, not dragging this frame
        // → recentre the path on the bee's new dropped position
        const nowDragging = group.isDragging()
        if (s.wasDragging && !nowDragging) {
          const def = s.def
          const stage = stageRef?.current
          const stageW = stage?.width() || 800
          const stageH = stage?.height() || 600
          const sizeKey = s.routeSize
          const rawPath = (def.paths && def.paths[sizeKey]) || def.defaultPath
          const cx = group.x() + (group.width() || def.size) / 2
          const cy = group.y() + (group.height() || def.size) / 2
          const scaledPath = buildPathAroundCentre(def, cx, cy, stageW, stageH, rawPath)
          s.curve = buildSpline(scaledPath, def.pathTension, def.pathSubdivisions)
          s.dists = buildDistanceTable(s.curve)
          s.distTravelled = 0
          s.anchorX = cx
          s.anchorY = cy
        }
        s.wasDragging = nowDragging

        // Don't advance animation while dragging
        if (!nowDragging) {
          s.distTravelled += s.def.speed * dt
        }
        s.wingTimer += dt
        if (s.wingTimer >= 1 / s.def.wingFps) {
          s.wingPhase = !s.wingPhase
          s.wingTimer = 0
        }

        const imgs = imgsRef.current[d.decorGroup] || imgsRef.current.bumbler
        if (!imgs) return

        const pos = posOnPath(s.distTravelled, s.curve, s.dists)
        const img = getFrame(imgs, pos.angle, s.wingPhase)

        // Update the Konva.Image inside the Group
        const imgNode = group.findOne('Image')
        if (imgNode) imgNode.image(img)

        // Only move via animation when not dragging and not locked
        if (!d.locked && !nowDragging) {
          group.position({ x: pos.x - (group.width() || s.def.size) / 2, y: pos.y - (group.height() || s.def.size) / 2 })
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
