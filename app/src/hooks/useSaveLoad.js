// useSaveLoad.js — Phase 5: localStorage save/load/switcher
// Direct port of v8 saveGarden / loadGarden / newGarden
// Designed to run synchronously against Konva layer refs (no React state async issues)

import Konva from 'konva'
import { stickerSrc } from '../utils/cdnUtils'
import { SIZE_MAP, TEXTURE_MAP, DECOR_VARIANTS } from './useGardenState'
import { makePlantGroup } from '../utils/plantUtils'
import { applyColourOrTexture, applyRoofStripTexture, refreshRoofStripTexture, buildRoofTile, bakeGroupScale, liveScaleGroupTextures, applyPathTexture, tryMergeRects } from '../utils/drawUtils'
import { buildRockBorderGroup, buildPicketFenceGroup } from '../utils/rockBorderUtils'
import { getDeviceId, getDeviceLabel } from '../supabase'

// Set to true to re-enable seasonal lawn textures on the property boundary
const LAWN_TEXTURES_ENABLED = false
const LAWN_TEXTURES = {
  spring: '/textures/lawn-spring.jpg',
  summer: '/textures/lawn-summer.jpg',
  fall:   '/textures/lawn-fall-early.jpg',
  winter: '/textures/lawn-winter.jpg',
}
const LAWN_OPACITY = {
  spring: 1.0,
  summer: 1.0,
  fall:   0.7,
  winter: 1.0,
}
const SEASON_NAMES = ['spring', 'summer', 'fall', 'winter']

// ── Missing-sticker placeholder (grey tile with ?) ────────────────────────────
function makePlaceholderImage(size = 64) {
  const canvas = document.createElement('canvas')
  canvas.width = size; canvas.height = size
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#cccccc'
  ctx.fillRect(0, 0, size, size)
  ctx.strokeStyle = '#999999'
  ctx.lineWidth = 2
  ctx.strokeRect(1, 1, size - 2, size - 2)
  ctx.fillStyle = '#666666'
  ctx.font = `bold ${Math.round(size * 0.5)}px sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('?', size / 2, size / 2)
  const img = new window.Image()
  img.src = canvas.toDataURL()
  return img
}

function applyHedgeTexture(shape, layer) {
  const img = new window.Image()
  img.onload = () => {
    shape.fillPriority('pattern')
    shape.fillPatternImage(img)
    shape.fillPatternRepeat('repeat')
    layer?.batchDraw()
  }
  img.src = '/textures/hedge.jpg'
}

function applyLawnTexture(boundsRect, currentSeason, structLayer) {
  if (!LAWN_TEXTURES_ENABLED) return  // disabled — set LAWN_TEXTURES_ENABLED=true to restore
  const season = SEASON_NAMES[currentSeason] || 'spring'
  const img = new window.Image()
  img.onload = () => {
    boundsRect.fillPriority('pattern')
    boundsRect.fillPatternImage(img)
    boundsRect.fillPatternRepeat('repeat')
    boundsRect.opacity(LAWN_OPACITY[season] ?? 1.0)
    structLayer?.batchDraw()
  }
  img.src = LAWN_TEXTURES[season]
}

const LS_KEY          = 'gardenData'
const LS_BACKUP_KEY   = 'gardenData_backup'   // last-known-good snapshot
const LS_LAST_IDX_KEY = 'gardenLastIndex'
const LS_SLOTS_KEY    = 'gardenBackupSlots'   // rolling 3-slot per-garden backups
const MAX_BACKUP_SLOTS = 3
const MAX_GARDENS     = 2
const SCHEMA_VERSION  = 2  // increment when save format changes

// ── Schema migration ──────────────────────────────────────────────────────────────────
function migrateGarden(g) {
  if (!g || typeof g !== 'object') return null
  const v = g._schemaVersion || 1

  // Future-version gate: save was made by a newer version of the app
  if (v > SCHEMA_VERSION) {
    console.warn(`[GardenMapper] Garden "${g.name}" was saved with schema v${v} (app is v${SCHEMA_VERSION}). Loading may be incomplete.`)
    // Don't block load — just warn. A future migration step will handle it when app updates.
  }

  // v1 → v2: ensure all plant entries have seasons array + transparent flag
  if (v < 2) {
    if (Array.isArray(g.plants)) {
      g.plants = g.plants.map(p => ({
        ...p,
        seasons:     p.seasons     || ['spring','summer','fall','winter'],
        transparent: p.transparent ?? false,
        notes:       p.notes       || '',
      }))
    }
    if (Array.isArray(g.structs)) {
      g.structs = g.structs.map(s => ({
        ...s,
        transparent: s.transparent ?? false,
      }))
    }
  }

  // Backfill missing w/h with safe defaults (should never be undefined in a real save)
  if (!g.w || !g.h) {
    g.w = g.w || 60
    g.h = g.h || 40
    console.warn('[GardenMapper] migrateGarden: missing w/h on garden "' + g.name + '", defaulted to ' + g.w + 'x' + g.h)
  }

  // Backfill lockedDimensions for any existing save that doesn't have it
  if (g.lockedDimensions === undefined && g.w && g.h) {
    g.lockedDimensions = true
  }

  // Backfill garden_id for gardens saved before Session A schema (2026-07-14)
  if (!g.garden_id) {
    g.garden_id = crypto.randomUUID()
  }

    g._schemaVersion = SCHEMA_VERSION

  // Colour remaps: removed/renamed texture tokens -> canonical replacements
  const COLOUR_REMAP = {
    '#TX:roof-cedar-shingles': '#TX:roof-cedar-shingles-strip',
    '#TX:roof-asphalt':        '#TX:roof-grey-shingles',
    '#TX:roof-terracotta':     '#TX:roof-terracotta-tiles',
  }
  if (Array.isArray(g.structs)) {
    g.structs = g.structs.map(s =>
      s.colour && COLOUR_REMAP[s.colour] ? { ...s, colour: COLOUR_REMAP[s.colour] } : s
    )
  }

  // Key remaps: old key -> canonical key (keeps saved gardens loading correctly)
  const KEY_REMAP = {
    'succulent_jade-plant_M_CA-US-FR-GB-AU': 'succulent_jade-plant_S_CA-US-FR-GB-AU',
  }
  if (Array.isArray(g.plants)) {
    g.plants = g.plants.map(p => p.key && KEY_REMAP[p.key] ? { ...p, key: KEY_REMAP[p.key] } : p)
  }

  return g
}

// ── Last-used index helpers ───────────────────────────────────────────────────
export function readLastGardenIndex() {
  try {
    const v = parseInt(localStorage.getItem(LS_LAST_IDX_KEY) ?? '0')
    return isNaN(v) ? 0 : v
  } catch { return 0 }
}
export function writeLastGardenIndex(idx) {
  try { localStorage.setItem(LS_LAST_IDX_KEY, String(idx)) } catch {}
}

// ── localStorage helpers ──────────────────────────────────────────────────────
export function readGardens() {
  try {
    const raw = JSON.parse(localStorage.getItem(LS_KEY) || '[]')
    if (!Array.isArray(raw)) return []
    return raw.map(g => migrateGarden(g)).filter(Boolean)
  } catch {
    return readGardensBackup()
  }
}
function readGardensBackup() {
  try {
    const raw = JSON.parse(localStorage.getItem(LS_BACKUP_KEY) || '[]')
    if (!Array.isArray(raw)) return []
    console.warn('[GardenMapper] Loaded from backup — primary was corrupt')
    return raw.map(g => migrateGarden(g)).filter(Boolean)
  } catch { return [] }
}
function writeGardens(arr) {
  try {
    const json = JSON.stringify(arr)
    const current = localStorage.getItem(LS_KEY)
    if (current) localStorage.setItem(LS_BACKUP_KEY, current)
    localStorage.setItem(LS_KEY, json)
  } catch (e) {
    console.error('[GardenMapper] Save failed:', e)
  }
}

// ── Rolling backup slots (3 per garden index) ───────────────────────────────
function readAllSlots() {
  try { return JSON.parse(localStorage.getItem(LS_SLOTS_KEY) || '{}') } catch { return {} }
}
function writeBackupSlot(gardenIndex, gardenEntry) {
  try {
    const all = readAllSlots()
    const key = String(gardenIndex)
    const slots = all[key] || []
    // Prepend new snapshot with timestamp
    slots.unshift({ ...gardenEntry, _backupAt: new Date().toISOString() })
    // Keep only latest MAX_BACKUP_SLOTS
    all[key] = slots.slice(0, MAX_BACKUP_SLOTS)
    localStorage.setItem(LS_SLOTS_KEY, JSON.stringify(all))
  } catch (e) {
    console.warn('[GardenMapper] Backup slot write failed:', e)
  }
}
export function readBackupSlots(gardenIndex) {
  const all = readAllSlots()
  return (all[String(gardenIndex)] || []).map(g => migrateGarden({ ...g })).filter(Boolean)
}
export function clearBackupSlots(gardenIndex) {
  try {
    const all = readAllSlots()
    delete all[String(gardenIndex)]
    localStorage.setItem(LS_SLOTS_KEY, JSON.stringify(all))
  } catch {}
}

// ── Export gardens as JSON file (user backup) ─────────────────────────────────
export function exportGardensJSON() {
  const data = { _schemaVersion: SCHEMA_VERSION, gardens: readGardens(), exportedAt: new Date().toISOString() }
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  const url  = URL.createObjectURL(blob)
  const a    = document.createElement('a')
  a.href = url; a.download = 'garden-mapper-backup.json'
  a.click(); URL.revokeObjectURL(url)
}

// ── saveGarden ────────────────────────────────────────────────────────────────
// Mirrors v8 saveGarden() exactly. All data comes from refs (synchronous).
export function saveGarden({ stage, layers, state, currentGardenIndex }) {
  if (!stage) return false

  const { plantLayer, structLayer } = layers
  const propBounds = state.propBoundsRef.current

  // Collect plants (from Konva layer — same as v8)
  const plants = []
  plantLayer?.find('Group').forEach(g => {
    const d = state.plantDataRef.current[g.id()]
    if (!d) return
    plants.push({
      id: g.id(), x: g.x(), y: g.y(),
      scaleX: g.scaleX(), scaleY: g.scaleY(),
      label: d.label, family: d.family, key: d.key, size: d.size,
      notes: d.notes, seasons: d.seasons, transparent: d.transparent, locked: d.locked || false,
      variantSrc: d.variantSrc || null, src: d.src || null, decorGroup: d.decorGroup || null,
      zIndex: g.zIndex(),
    })
  })

  // Collect structs (from Konva layer — same as v8)
  const structs = []

  // Rock border + picket fence groups: serialise from the Group + its inner Line child
  structLayer?.find('Group').forEach(g => {
    const id = g.id()
    if (!id || !state.structDataRef.current[id]) return
    const d = state.structDataRef.current[id]
    if (d.type !== 'rock-border' && d.type !== 'picket-fence') return
    const hitLine = g.getChildren(c => c instanceof Konva.Line)[0]
    if (!hitLine) return
    structs.push({
      id, type: d.type, colour: d.colour, label: d.label,
      tension: d.tension,
      rockVariant: d.rockVariant || 'grey-river',
      rockSpacing: d.rockSpacing ?? null,
      picketVariant: d.picketVariant || 'white',
      transparent: d.transparent || false, locked: d.locked || false,
      points: hitLine.points(), lx: g.x(), ly: g.y(),
      zIndex: g.getZIndex(),
      onPlantLayer: d.onPlantLayer || false,
    })
  })

  // Save merged rect groups (buildings, beds, decks, etc.)
  structLayer?.find('Group').forEach(g => {
    const id = g.id()
    if (!id || !state.structDataRef.current[id]) return
    const d = state.structDataRef.current[id]
    if (!d.isGroup || d.type === 'rock-border' || d.type === 'picket-fence') return
    const memberRects = g.getChildren().filter(c => c instanceof Konva.Rect)
    // Per-member data: colour + roofRotated stored in d.members (index-matched to rects)
    const membersMeta = d.members || []
    structs.push({
      id, type: d.type, colour: d.colour, label: d.label,
      isGroup: true, transparent: d.transparent || false, locked: d.locked || false,
      gx: g.x(), gy: g.y(),
      zIndex: g.getZIndex(),
      rects: memberRects.map((r, i) => ({
        rx: r.x(), ry: r.y(), rw: r.width(), rh: r.height(),
        colour:      membersMeta[i]?.colour      || d.colour,
        roofRotated: membersMeta[i]?.roofRotated || r._roofRotated || false,
      })),
    })
  })

  // Save textured path groups (ptxg_ prefix) — the hit line inside carries the id
  structLayer?.find('Group').forEach(g => {
    if (!g.id().startsWith('ptxg_')) return
    const lineId = g.id().replace('ptxg_', '')
    const hitLine = g.findOne(`#${lineId}`)
    if (!hitLine || !state.structDataRef.current[lineId]) return
    const d = state.structDataRef.current[lineId]
    structs.push({
      id: lineId, type: d.type, colour: d.colour, label: d.label,
      pathWidth: d.pathWidth, tension: d.tension,
      transparent: d.transparent || false, locked: d.locked || false,
      points: hitLine.points(),
      lx: g.x(), ly: g.y(),
      closed: false,
      zIndex: g.getZIndex(),
    })
  })

  structLayer?.find('Line,Rect,Circle,Path').forEach(s => {
    const id = s.id()
    if (!id || !state.structDataRef.current[id]) return  // skips __propBounds, __propLabel
    // Skip lines that are inside a ptxg_ group (already saved above)
    if (s.getParent()?.id()?.startsWith('ptxg_')) return
    const d = state.structDataRef.current[id]
    if (d.type === 'rock-border' || d.type === 'picket-fence') return  // already handled above via Group
    const entry = {
      id, type: d.type, colour: d.colour, label: d.label,
      pathWidth: d.pathWidth, tension: d.tension,
      transparent: d.transparent || false,
      locked: d.locked || false,
      roofRotated: d.roofRotated || false,
      zIndex: s.getZIndex(),
    }
    if (s instanceof Konva.Rect) {
      entry.rx = s.x(); entry.ry = s.y()
      entry.rw = s.width(); entry.rh = s.height()
    } else if (s instanceof Konva.Path) {
      entry.svgPath = s.data(); entry.lx = s.x(); entry.ly = s.y()
    } else if (s instanceof Konva.Line) {
      entry.points = s.points(); entry.lx = s.x(); entry.ly = s.y()
      entry.closed = s.closed()
    } else if (s instanceof Konva.Circle) {
      entry.cx = s.x(); entry.cy = s.y(); entry.radius = s.radius()
    }
    structs.push(entry)
  })

  // Dimension lock: preserve w/h from the existing saved record if lockedDimensions is set.
  // This prevents a botched state read (e.g. stale React state during startup) from
  // silently overwriting the user's actual garden size.
  const existingGardens = readGardens()
  const existing = existingGardens[currentGardenIndex]
  const lockedW = (existing?.lockedDimensions && existing?.w) ? existing.w : state.gardenW
  const lockedH = (existing?.lockedDimensions && existing?.h) ? existing.h : state.gardenH

  if (existing?.lockedDimensions && (existing.w !== state.gardenW || existing.h !== state.gardenH)) {
    console.warn(
      `[GardenMapper] Dimension lock: ignoring incoming ${state.gardenW}x${state.gardenH}, ` +
      `preserving saved ${existing.w}x${existing.h}`
    )
  }

  // Preserve or generate garden_id — stable UUID per garden, never changes after creation
  const existingId = existing?.garden_id || crypto.randomUUID()

  const gardenEntry = {
    _schemaVersion: SCHEMA_VERSION,
    garden_id:      existingId,
    _lastSynced:    null,           // set to ISO string by syncToCloud after successful push
    _savedAt:       new Date().toISOString(),  // timestamp of this local save
    _deviceId:      getDeviceId(),
    _deviceLabel:   getDeviceLabel(),
    lockedDimensions: true,
    name:    state.gardenName,
    unit:    state.gardenUnit,
    w:       lockedW,
    h:       lockedH,
    originX: propBounds?.x ?? 0,
    originY: propBounds?.y ?? 0,
    plants,
    structs,
  }

  const gardens = readGardens()
  // Safe write: if index is within bounds, overwrite; otherwise append
  if (currentGardenIndex < gardens.length) {
    gardens[currentGardenIndex] = gardenEntry
  } else {
    gardens.push(gardenEntry)
  }
  writeGardens(gardens)
  writeLastGardenIndex(currentGardenIndex)
  // Write rolling backup slot for this garden index
  writeBackupSlot(currentGardenIndex, gardenEntry)
  return true
}

// ── loadGarden ────────────────────────────────────────────────────────────────
// Direct port of v8 loadGarden(idx). All Konva work is synchronous.
// React state setters are called at the END so they don't race with Konva ops.
export function loadGarden({
  idx,
  snapshot,   // optional: load a specific snapshot (backup slot) instead of current save
  stage, layers, state, loadedImages,
  showGridRef,
  onSelectPlant, onSelectStruct, onClearSelection,
  onLongPressPlant,  // optional: fired on 500ms hold or dblclick — triggers multi-select
  multiSelectionRef, // optional: always-current ref used for drag-all-together
  setGardenName, setGardenW, setGardenH, setGardenUnit, setIsSetup,
  onZoomToFit,
  onEnterEdit,  // optional: called on dblclick/dbltap for editable shapes
}) {
  const gardens = readGardens()
  const g = snapshot ? migrateGarden({ ...snapshot }) : gardens[idx]
  if (!g) return false

  const { plantLayer, structLayer, uiLayer } = layers

  // ── Clear canvas (mirrors v8) ──
  plantLayer?.destroyChildren()
  structLayer?.destroyChildren()
  // Clear edit handles from uiLayer (keep transformer)
  if (uiLayer) {
    uiLayer.find('Circle,Line').forEach(n => n.destroy())
    const tr = layers.tr
    if (tr) tr.nodes([])
  }

  // Clear data registries
  Object.keys(state.plantDataRef.current).forEach(k => delete state.plantDataRef.current[k])
  Object.keys(state.structDataRef.current).forEach(k => delete state.structDataRef.current[k])
  onClearSelection()

  // ── Recalculate propBounds (matches v8 exactly) ──
  const W = stage.width(), H = stage.height()
  const UNIT_PX = 32
  const pw = g.w * UNIT_PX * (g.unit === 'm' ? 3.281 : 1)
  const ph = g.h * UNIT_PX * (g.unit === 'm' ? 3.281 : 1)
  const ox = Math.max(16, (W - pw) / 2)
  const oy = Math.max(16, (H - ph) / 2)
  state.propBoundsRef.current = { x: ox, y: oy, w: pw, h: ph }

  // Re-draw boundary (same as v8)
  const boundsRect = new Konva.Rect({
    id: '__propBounds',
    x: ox, y: oy, width: pw, height: ph,
    stroke: '#558B2F', strokeWidth: 2, dash: [10, 5],
    fill: 'transparent', listening: false, strokeScaleEnabled: false,
  })
  structLayer?.add(boundsRect)
  applyLawnTexture(boundsRect, state.currentSeason ?? 0, structLayer)
  structLayer?.add(new Konva.Text({
    id: '__propLabel',
    x: ox + 6, y: oy + 5,
    text: `${g.name}  ${g.w}x${g.h} ${g.unit}`,
    fontSize: 11, fontStyle: 'bold', fill: '#558B2F', opacity: 0.65, listening: false,
  }))

  // Origin delta (same as v8)
  const savedOX = g.originX ?? ox
  const savedOY = g.originY ?? oy
  const dX = ox - savedOX
  const dY = oy - savedOY

  let maxSId = state.structIdCtr.current
  let maxPId = state.plantIdCtr.current

  // ── Restore structs (mirrors v8 exactly) ──
  ;(g.structs || []).forEach(entry => {
    const n = parseInt((entry.id || '').split('_')[1] || '0')
    if (n >= maxSId) maxSId = n + 1

    state.structDataRef.current[entry.id] = {
      type: entry.type, colour: entry.colour, label: entry.label,
      pathWidth: entry.pathWidth, tension: entry.tension,
      transparent: entry.transparent || false,
      locked: entry.locked || false,
      roofRotated: entry.roofRotated || false,
      notes: entry.notes || '',
      family: entry.family || '',
      rockVariant: entry.rockVariant || 'grey-river',
      rockSpacing: entry.rockSpacing ?? null,
      picketVariant: entry.picketVariant || 'white',
      onPlantLayer: entry.onPlantLayer || false,
    }

    let shape

    // ── Rock border restore — Group with hit line + stone images ──────────

    // -- Picket fence restore - Group with hit line + tiled picket images --
    if (entry.type === 'picket-fence' && entry.points !== undefined) {
      const group = buildPicketFenceGroup({
        id: entry.id,
        flatPoints: entry.points,
        tension: 0,
        variant: entry.picketVariant || 'white',
        x: (entry.lx || 0) + dX,
        y: (entry.ly || 0) + dY,
        Konva,
        showGrid: false, snapCell: 0,
        onSelect: (id, shape, e) => { if (!state.editingShapeIdRef?.current) onSelectStruct(id, shape, e) },
        onReady: () => (entry.onPlantLayer ? plantLayer : structLayer)?.batchDraw(),
        structDataRef: state.structDataRef,
      })
      if (entry.onPlantLayer && plantLayer) {
        plantLayer?.add(group)
      } else {
        structLayer?.add(group)
      }
      return
    }
    if (entry.type === 'rock-border' && entry.points !== undefined) {
      const group = buildRockBorderGroup({
        id: entry.id,
        flatPoints: entry.points,
        tension: entry.tension || 0,
        variant: entry.rockVariant || 'grey-river',
        spacingOverride: entry.rockSpacing ?? null,
        x: (entry.lx || 0) + dX,
        y: (entry.ly || 0) + dY,
        Konva,
        showGrid: false, snapCell: 0,
        onSelect: (id, shape, e) => { if (!state.editingShapeIdRef?.current) onSelectStruct(id, shape, e) },
        onReady: () => structLayer?.batchDraw(),
      })
      structLayer?.add(group)
      return
    }

    // ── Merged rect group restore (building, bed-square, deck, etc.) ──────────
    if (entry.isGroup && entry.rects) {
      state.structDataRef.current[entry.id] = {
        type: entry.type, colour: entry.colour, label: entry.label,
        isGroup: true, transparent: entry.transparent || false, locked: entry.locked || false,
        members: entry.rects.map(r => ({ colour: r.colour, roofRotated: r.roofRotated || false, w: r.rw, h: r.rh })),
      }
      const grp = new Konva.Group({ id: entry.id, x: (entry.gx || 0) + dX, y: (entry.gy || 0) + dY, draggable: true })
      entry.rects.forEach(r => {
        const isBed = entry.type === 'bed' || entry.type === 'bed-square'
        const isBuilding = entry.type === 'building'
        const isTx = r.colour?.startsWith('#TX:')
        const rect = new Konva.Rect({
          x: r.rx, y: r.ry, width: r.rw, height: r.rh,
          fill: isTx ? 'transparent' : r.colour + (isBed ? 'FF' : 'CC'),
          stroke: (isBed || isBuilding) ? 'transparent' : '#3A2A10',
          strokeWidth: (isBed || isBuilding) ? 0 : 2,
          cornerRadius: isBuilding ? 3 : 0, strokeScaleEnabled: false,
        })
        if (isTx && TEXTURE_MAP[r.colour]?.roofStrip) {
          applyRoofStripTexture(rect, r.colour, structLayer, TEXTURE_MAP, r.roofRotated || false)
        } else if (isTx) {
          applyColourOrTexture(rect, r.colour, structLayer, TEXTURE_MAP)
        }
        grp.add(rect)
      })
      grp.on('dragmove', () => {
        grp.x(Math.round(grp.x() / 1) * 1); grp.y(Math.round(grp.y() / 1) * 1)
      })
      grp.on('transform',    () => liveScaleGroupTextures(grp))
      grp.on('transformend', () => bakeGroupScale(grp, structLayer))
      grp.on('click tap', e => { if (!state.editingShapeIdRef?.current) onSelectStruct(entry.id, grp, e) })
      structLayer?.add(grp)
      return
    }

    if (entry.svgPath !== undefined) {
      const isUG = entry.type === 'underground-electrical' || entry.type === 'underground-plumbing'
      shape = new Konva.Path({
        id: entry.id,
        data: entry.svgPath,
        x: (entry.lx || 0) + dX, y: (entry.ly || 0) + dY,
        fill: isUG ? 'transparent' : entry.colour + (entry.type === 'bed' ? 'FF' : 'CC'),
        stroke: (isUG || entry.type === 'path') ? entry.colour : (entry.type === 'bed') ? 'transparent' : '#3A2A10',
        strokeWidth: 2,
        strokeScaleEnabled: false, lineCap: 'round', lineJoin: 'round', draggable: true,
      })
      shape.on('click tap', e => { if (!state.editingShapeIdRef?.current) onSelectStruct(entry.id, shape, e) })
      shape.on('dblclick dbltap', () => { if (onEnterEdit && !state.editingShapeIdRef?.current) onEnterEdit(entry.id) })

    } else if (entry.points !== undefined) {
      const isPath      = entry.type === 'path'
      const isFenceType = entry.type === 'fence' || entry.type === 'gate'
      const isUG        = entry.type === 'underground-electrical' || entry.type === 'underground-plumbing'
      // Use saved closed value when present (new saves); fall back to type inference for old data
      const cl = entry.closed !== undefined
        ? entry.closed
        : (!isPath && !isFenceType && !isUG)
      const isTxLine = entry.colour?.startsWith('#TX:')
      const ugWidth  = entry.pathWidth || 4
      shape = new Konva.Line({
        id: entry.id,
        points: entry.points,
        x: (entry.lx || 0) + dX, y: (entry.ly || 0) + dY,
        tension: entry.tension || 0,
        closed: cl,
        fill: (isPath || isFenceType || isUG) ? 'transparent' : isTxLine ? 'transparent' : entry.colour + (entry.type === 'bed' ? 'FF' : 'CC'),
        stroke: (isPath || isFenceType || isUG) ? (entry.colour || (isFenceType ? '#795548' : '#9E9E9E')) : (entry.type === 'bed' || entry.type === 'hedge') ? 'transparent' : '#3A2A10',
        strokeWidth: isPath ? (entry.pathWidth || 18) : isFenceType ? 6 : isUG ? ugWidth : (entry.type === 'hedge' ? 0 : 2),
        strokeScaleEnabled: false, lineCap: 'round', lineJoin: 'round', draggable: true,
        hitStrokeWidth: isPath ? (entry.pathWidth || 18) + 10 : isUG ? ugWidth + 10 : undefined,
      })
      shape.on('click tap', e => { if (!state.editingShapeIdRef?.current) onSelectStruct(entry.id, shape, e) })
      // Wire dblclick/dbltap for editable line shapes (beds, fences, paths, hedges)
      const noEditLine = isUG  // underground lines don't have editable points
      if (!noEditLine) shape.on('dblclick dbltap', () => { if (onEnterEdit && !state.editingShapeIdRef?.current) onEnterEdit(entry.id) })

    } else if (entry.rx !== undefined) {
      const cornerR = entry.type === 'building' ? 3 : 0
      const isTxRect = entry.colour?.startsWith('#TX:')
      shape = new Konva.Rect({
        id: entry.id,
        x: entry.rx + dX, y: entry.ry + dY,
        width: entry.rw, height: entry.rh,
        fill: isTxRect ? 'transparent' : entry.colour + ((entry.type === 'bed' || entry.type === 'bed-square') ? 'FF' : 'CC'),
        stroke: (entry.type === 'bed' || entry.type === 'bed-square' || entry.type === 'hedge-sq' || entry.type === 'building') ? 'transparent' : '#3A2A10',
        strokeWidth: (entry.type === 'hedge-sq' || entry.type === 'building') ? 0 : 2,
        cornerRadius: cornerR, draggable: true, strokeScaleEnabled: false,
      })
      shape.on('transform', () => {
        const img = shape._roofTileImg
        if (img && shape.fillPriority() === 'pattern') {
          const scaledW = shape.width()  * shape.scaleX()
          const scaledH = shape.height() * shape.scaleY()
          const tile = buildRoofTile(img, scaledW, scaledH, shape._roofRotated || false)
          if (tile) {
            shape.fillPatternImage(tile)
            shape.fillPatternScale({ x: 1, y: 1 })
            shape.fillPatternRepeat(shape._roofRotated ? 'repeat-y' : 'repeat-x')
          }
        }
      })
      shape.on('transformend', () => {
        shape.width(shape.width() * shape.scaleX())
        shape.height(shape.height() * shape.scaleY())
        shape.scaleX(1); shape.scaleY(1)
        refreshRoofStripTexture(shape, structLayer, TEXTURE_MAP)
        structLayer?.batchDraw()
      })
      shape.on('dragend', () => {
        tryMergeRects(entry.id, shape, {
          structDataRef: state.structDataRef,
          structIdCtr: state.structIdCtr,
          groupIdCtr: state.groupIdCtr,
          structLayer,
          snapCell: showGridRef?.current ? 32 : 0,
          showGrid: showGridRef?.current || false,
          onSelect: (id, sh, e) => { if (!state.editingShapeIdRef?.current) onSelectStruct(id, sh, e) },
        })
      })
      shape.on('click tap', e => { if (!state.editingShapeIdRef?.current) onSelectStruct(entry.id, shape, e) })

    } else if (entry.cx !== undefined) {
      shape = new Konva.Circle({
        id: entry.id,
        x: entry.cx + dX, y: entry.cy + dY,
        radius: entry.radius,
        fill: entry.colour + 'CC', stroke: entry.colour,
        strokeWidth: 2, draggable: true,
      })
      shape.on('click tap', e => { if (!state.editingShapeIdRef?.current) onSelectStruct(entry.id, shape, e) })
    }

    if (shape) {
      structLayer?.add(shape)
      // Paths should render above beds so they remain clickable when overlapping
      if (entry.type === 'path') shape.moveToTop()
      if (entry.type === 'hedge' || entry.type === 'hedge-sq') applyHedgeTexture(shape, structLayer)
      // Restore texture fills (colours stored as '#TX:...' tokens)
      if (entry.colour?.startsWith('#TX:')) {
        if (entry.type === 'path') {
          const onSel = (id, grp, e) => { if (!state.editingShapeIdRef?.current) onSelectStruct(id, grp, e) }
          applyPathTexture(shape, entry.colour, entry.pathWidth || 18, structLayer, TEXTURE_MAP, onSel, null)
        } else if (entry.colour === '#TX:hedge') {
          // Hedge texture is already applied above via applyHedgeTexture — skip generic handler
          // (generic handler applies 10% opacity which washes out the hedge pattern)
        } else {
          applyColourOrTexture(shape, entry.colour, structLayer, TEXTURE_MAP, false, entry.roofRotated || false)
        }
      }
    }
  })

  // ── Restore plants (mirrors v8 exactly) ──
  ;(g.plants || []).forEach(entry => {
    const n = parseInt((entry.id || '').split('_')[1] || '0')
    if (n >= maxPId) maxPId = n + 1

    state.plantDataRef.current[entry.id] = {
      label: entry.label, family: entry.family,
      notes: entry.notes || '',
      seasons: entry.seasons || ['spring', 'summer', 'fall', 'winter'],
      transparent: entry.transparent || false,
      locked: entry.locked || false,
      size: entry.size, key: entry.key,
      variantSrc: entry.variantSrc || null,
      src: (entry.src || (entry.key ? '/stickers/' + entry.key + '.webp' : null))?.replace(/\.png$/, '.webp'),
      decorGroup: entry.decorGroup || null,
    }

    const size = SIZE_MAP[entry.size] || 64
    const img = loadedImages[entry.key] || makePlaceholderImage(size)
    if (!img) return  // should never hit, but guard anyway

    // Use the same makePlantGroup factory as addPlant (v8: makePlantGroup)
    // x/y are world coords; makePlantGroup expects top-left corner
    const group = makePlantGroup(entry.id, img, size, entry.x + dX, entry.y + dY)
    if (entry.scaleX) group.scaleX(entry.scaleX)
    if (entry.scaleY) group.scaleY(entry.scaleY)
    if (entry.locked) group.draggable(false)  // restore locked state
    if (entry.transparent) {
      group.opacity(0.35)   // restore visual transparency (flag is in plantDataRef, opacity must be set on group)
      try { group.zIndex(Math.max(0, entry.zIndex || 0)) } catch {}
    } else if (entry.zIndex !== undefined) {
      try { group.zIndex(entry.zIndex) } catch {}
    }
    if (entry.variantSrc) {
      const vImg = new window.Image()
      const applyVariant = () => {
        const k = group.findOne('Image')
        if (!k) return
        k.image(vImg)
        // If this is a decor group variant with a potentially different size, resize to match.
        // Do NOT reposition the group — saved x/y already reflects the post-resize position.
        if (entry.decorGroup) {
          const variants = DECOR_VARIANTS[entry.decorGroup]
          const variant = variants?.find(v => v.src === entry.variantSrc)
          if (variant && variant.size && SIZE_MAP[variant.size]) {
            const SIZE = SIZE_MAP[variant.size]
            const aspect = (vImg.naturalWidth && vImg.naturalHeight) ? vImg.naturalWidth / vImg.naturalHeight : 1
            const W = aspect >= 1 ? SIZE : SIZE * aspect
            const H = aspect >= 1 ? SIZE / aspect : SIZE
            k.width(W); k.height(H)
            const hitRect = group.findOne('Rect')
            if (hitRect) { hitRect.width(W); hitRect.height(H) }
            group.width(W); group.height(H)
          }
        }
        plantLayer?.batchDraw()
      }
      vImg.onload = applyVariant
      // Migrate legacy .png variantSrc paths to .webp (saved gardens pre-migration)
      vImg.src = stickerSrc(entry.variantSrc.replace(/\.png$/, '.webp'))
      // If browser already has this image cached, onload may not fire — apply immediately
      if (vImg.complete && vImg.naturalWidth) applyVariant()
    }
    group._family = entry.family || ''  // stamp family for zone-aware layer stepping
    let _prevDragX = group.x()
    let _prevDragY = group.y()
    group.on('dragstart', () => {
      _prevDragX = group.x()
      _prevDragY = group.y()
    })
    group.on('dragmove', () => {
      // ── Guard: if a multiselection is active and this plant is NOT in it, cancel its drag ──
      // Prevents non-selected plants under the finger from being moved along with the group.
      const sel = multiSelectionRef?.current
      if (sel && sel.length > 0) {
        const inSelection = sel.some(item => item.id === entry.id)
        if (!inSelection) {
          // Snap back to where it started and stop the drag
          group.x(_prevDragX)
          group.y(_prevDragY)
          group.stopDrag()
          return
        }
      }
      if (showGridRef?.current) {
        const SNAP_CELL = 16
        group.x(Math.round(group.x() / SNAP_CELL) * SNAP_CELL)
        group.y(Math.round(group.y() / SNAP_CELL) * SNAP_CELL)
      }
      // ── Drag-all: move every other selected shape by the same delta ──
      if (sel && sel.length > 1) {
        const dx = group.x() - _prevDragX
        const dy = group.y() - _prevDragY
        if (dx !== 0 || dy !== 0) {
          sel.forEach(({ id: otherId, shape }) => {
            if (otherId !== entry.id && shape) {
              shape.x(shape.x() + dx)
              shape.y(shape.y() + dy)
            }
          })
          plantLayer?.batchDraw()
        }
      }
      _prevDragX = group.x()
      _prevDragY = group.y()
    })
    // ── Long-press timer (mobile multi-select) ────────────────────
    // Native DOM events on stage container — survives layer.listening(false) during pinch
    let _lpTimer = null
    let _lpFired  = false
    let _lpStartX = 0, _lpStartY = 0
    const _LP_THRESHOLD = 10
    const _LP_DELAY = 600

    const _hitTest = (clientX, clientY) => {
      if (!stage) return false
      const rect = stage.container().getBoundingClientRect()
      const sc   = stage.scaleX()
      const gx   = stage.x() + group.x() * sc
      const gy   = stage.y() + group.y() * sc
      const gw   = (group.width()  || 64) * sc
      const gh   = (group.height() || 64) * sc
      const tx   = clientX - rect.left
      const ty   = clientY - rect.top
      return tx >= gx && tx <= gx + gw && ty >= gy && ty <= gy + gh
    }
    const _onNativeTouchStart = (e) => {
      if (e.touches.length !== 1) return
      const t = e.touches[0]
      if (!_hitTest(t.clientX, t.clientY)) return
      _lpStartX = t.clientX; _lpStartY = t.clientY
      _lpFired = false
      clearTimeout(_lpTimer)
      _lpTimer = setTimeout(() => {
        _lpFired = true
        if (onLongPressPlant) onLongPressPlant(entry.id, group)
      }, _LP_DELAY)
    }
    const _onNativeTouchMove = (e) => {
      if (!_lpTimer || !e.touches.length) return
      const t = e.touches[0]
      const dx = t.clientX - _lpStartX, dy = t.clientY - _lpStartY
      if (Math.sqrt(dx*dx + dy*dy) > _LP_THRESHOLD) { clearTimeout(_lpTimer); _lpTimer = null }
    }
    const _onNativeTouchEnd = () => { clearTimeout(_lpTimer); _lpTimer = null }
    const _container = stage?.container()
    if (_container) {
      _container.addEventListener('touchstart',  _onNativeTouchStart, { passive: true })
      _container.addEventListener('touchmove',   _onNativeTouchMove,  { passive: true })
      _container.addEventListener('touchend',    _onNativeTouchEnd)
      _container.addEventListener('touchcancel', _onNativeTouchEnd)
      group.on('destroy', () => {
        _container.removeEventListener('touchstart',  _onNativeTouchStart)
        _container.removeEventListener('touchmove',   _onNativeTouchMove)
        _container.removeEventListener('touchend',    _onNativeTouchEnd)
        _container.removeEventListener('touchcancel', _onNativeTouchEnd)
      })
    }
    group.on('click tap', e => {
      if (_lpFired) { _lpFired = false; e.cancelBubble = true; return }
      onSelectPlant(entry.id, group)
    })
    group.on('dblclick', e => {
      if (onLongPressPlant) { onLongPressPlant(entry.id, group); e.cancelBubble = true }
    })
    plantLayer?.add(group)
  })

  // Update counters (same as v8)
  state.structIdCtr.current = maxSId
  state.plantIdCtr.current  = maxPId

  // ── Restore transparency, lock, + z-order (same as v8) ──
  ;(g.structs || []).forEach(entry => {
    const shape = structLayer?.findOne('#' + entry.id)
    if (!shape) return
    if (entry.transparent) {
      shape.opacity(0.35)
      try { shape.zIndex(Math.max(2, entry.zIndex || 2)) } catch {}
    } else if (entry.zIndex !== undefined) {
      try { shape.zIndex(entry.zIndex) } catch {}
    }
    if (entry.locked) { shape.draggable(false); shape.listening(true) }  // locked = no drag, but still selectable
  })

  structLayer?.batchDraw()
  plantLayer?.batchDraw()

  // ── Load images for decor/gate/sticker entries not preloaded by PLANT_CATALOG ──
  ;(g.plants || []).forEach(entry => {
    if (!entry.key) return
    // Use variantSrc if set (coloured gate/sticker), otherwise fall back to base src
    // Migrate legacy .png paths to .webp on the fly (saved gardens pre-migration)
    const rawSrc = entry.variantSrc || entry.src || '/stickers/' + entry.key + '.webp'
    const displaySrc = stickerSrc(rawSrc.replace(/\.png$/, '.webp'))
    const img = new window.Image()
    img.onload = () => {
      const group = plantLayer?.findOne('#' + entry.id)
      const konvaImg = group?.findOne('Image')
      if (konvaImg) { konvaImg.image(img); plantLayer?.batchDraw() }
    }
    img.src = displaySrc
  })

  // ── Update React state AFTER all Konva work (avoid async races) ──
  setGardenName(g.name)
  setGardenUnit(g.unit || 'ft')
  setGardenW(g.w || 60)   // safe fallback — undefined would render as 'undefinedxundefined'
  setGardenH(g.h || 40)
  setIsSetup(true)

  // Zoom to fit (same as v8 — called last)
  setTimeout(() => onZoomToFit(), 30)

  return true
}

// ── createNewGarden ───────────────────────────────────────────────────────────
// Mirrors v8 newGarden(). Saves current, pushes new entry, returns new index.
export function createNewGarden({ currentGardenIndex, stage, layers, state, isSubscribed = false }) {
  const gardens = readGardens()
  // Exclude Dream Garden from limit check — same logic as GardenSwitcher
  const userGardens = gardens.filter(g => !g._isDreamGarden && g.name !== '🌸 Dream Garden')
  if (!isSubscribed && userGardens.length >= 1) return { limitReached: true }

  // Save current garden first (same as v8)
  saveGarden({ stage, layers, state, currentGardenIndex })

  const updated = readGardens()
  // New gardens start unlocked — dimensions set via SetupOverlay, then locked on first save
  updated.push({
    name: 'New Garden', unit: 'ft', w: 60, h: 40,
    lockedDimensions: false,
    garden_id: crypto.randomUUID(),
    _savedAt: new Date().toISOString(),
    _lastSynced: null,
    _deviceId: getDeviceId(),
    _deviceLabel: getDeviceLabel(),
    plants: [], structs: [],
  })
  writeGardens(updated)
  return { newIndex: updated.length - 1, limitReached: false }
}

// ── deleteGarden ──────────────────────────────────────────────────────────────
// Returns { gardens, deletedGardenId } so caller can soft-delete from cloud
export function deleteGarden(idx) {
  const gardens = readGardens()
  const deletedGardenId = gardens[idx]?.garden_id ?? null
  gardens.splice(idx, 1)
  writeGardens(gardens)
  return { gardens: [...gardens], deletedGardenId }
}

