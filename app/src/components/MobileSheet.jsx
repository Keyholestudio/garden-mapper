// MobileSheet.jsx - Mobile bottom sheet
// Contains: ↑↓ toggle, plant search + 2-col grid, tool menu, edit panel
// Season is now controlled by a tap-to-cycle button in LogoBar (top right)

import { useState, useMemo, useEffect, useRef, useCallback } from 'react'
import { stickerSrc } from '../utils/cdnUtils'
import Konva from 'konva'
import MobilePlantPicker from './MobilePlantPicker'
import { PLANT_CATALOG_TRAY as PLANT_CATALOG, DECOR_FAMILIES } from '../hooks/usePlantCatalog'
import { ToolMenu } from './toolMenuData.jsx'
import {
  BED_COLOURS, BUILDING_COLOURS, FENCE_COLOURS, HEDGE_COLOURS,
  PATH_COLOURS, WATER_COLOURS, DECKING_COLOURS, ELEC_COLOURS, PLUMB_COLOURS,
  UNIT_PX, TEXTURE_MAP, PLANT_VARIANTS, GATE_VARIANTS, PICKET_VARIANTS, DECOR_VARIANTS,
} from '../hooks/useGardenState'
import { ROCK_BORDER_DEFAULT_SPACING, ROCK_BORDER_SPACING_MIN, ROCK_BORDER_SPACING_MAX } from '../utils/rockBorderUtils'
import './MobileSheet.css'

const TYPE_NAMES = {
  bed: 'Garden Bed', 'bed-square': 'Garden Bed', building: 'Building',
  path: 'Path', hedge: 'Hedge', 'hedge-sq': 'Hedge', fence: 'Fence', gate: 'Gate',
  pond: 'Pond', 'water-fountain': 'Fountain', 'pool-sq': 'Pool', 'pool-circle': 'Pool',
  deck: 'Deck', 'underground-electrical': 'Electrical', 'underground-plumbing': 'Plumbing',
  'rock-border': 'Rock Border',
  'picket-fence': 'Fences',
}
const TYPE_COLOURS = {
  bed: BED_COLOURS, 'bed-square': BED_COLOURS, building: BUILDING_COLOURS,
  path: PATH_COLOURS, hedge: HEDGE_COLOURS, 'hedge-sq': HEDGE_COLOURS,
  fence: FENCE_COLOURS, gate: FENCE_COLOURS,
  pond: WATER_COLOURS, 'water-fountain': WATER_COLOURS, 'pool-sq': WATER_COLOURS, 'pool-circle': WATER_COLOURS,
  deck: DECKING_COLOURS,
  'underground-electrical': ELEC_COLOURS, 'underground-plumbing': PLUMB_COLOURS,
}

// ── Mobile dimension sub-panels (with validation) ────────────────────────────
function MobileDimRectPanel({ gardenUnit, shape, pxPerUnit, onDimRectApply, onRoofRotate }) {
  const [wVal, setWVal] = useState(() => String(Math.round(shape.width() / pxPerUnit * 10) / 10))
  const [hVal, setHVal] = useState(() => String(Math.round(shape.height() / pxPerUnit * 10) / 10))
  const [err, setErr] = useState(false)
  useEffect(() => {
    setWVal(String(Math.round(shape.width() / pxPerUnit * 10) / 10))
    setHVal(String(Math.round(shape.height() / pxPerUnit * 10) / 10))
    setErr(false)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shape])
  const w = parseFloat(wVal), h = parseFloat(hVal)
  const invalid = !(w > 0) || !(h > 0)
  const handleApply = () => {
    if (invalid) { setErr(true); return }
    setErr(false)
    onDimRectApply?.(w, h)
  }
  return (
    <>
      <div className="mobile-edit-label">DIMENSIONS ({gardenUnit})</div>
      <div className="mobile-edit-dims">
        <input type="number" className={`mobile-edit-dim-input${err && !(w > 0) ? ' dim-input--error' : ''}`}
          placeholder="W" value={wVal}
          onChange={e => { setWVal(e.target.value); setErr(false) }} />
        <span>×</span>
        <input type="number" className={`mobile-edit-dim-input${err && !(h > 0) ? ' dim-input--error' : ''}`}
          placeholder="H" value={hVal}
          onChange={e => { setHVal(e.target.value); setErr(false) }} />
      </div>
      {err && <div className="dim-error">⚠️ Must be greater than zero</div>}
      {onRoofRotate ? (
        <div className="mobile-edit-row">
          <button className="mobile-edit-btn" onClick={handleApply}>Apply Dimensions</button>
          <button className="mobile-edit-btn" onClick={onRoofRotate}>⟳ Rotate</button>
        </div>
      ) : (
        <button className="mobile-edit-btn full" onClick={handleApply}>Apply Dimensions</button>
      )}
    </>
  )
}

function MobileDimCirclePanel({ gardenUnit, shape, pxPerUnit, onDimCircleApply }) {
  const [dVal, setDVal] = useState(() => String(Math.round(shape.radius() * 2 / pxPerUnit * 10) / 10))
  const [err, setErr] = useState(false)
  useEffect(() => {
    setDVal(String(Math.round(shape.radius() * 2 / pxPerUnit * 10) / 10))
    setErr(false)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shape])
  const dv = parseFloat(dVal)
  const invalid = !(dv > 0)
  const handleApply = () => {
    if (invalid) { setErr(true); return }
    setErr(false)
    onDimCircleApply?.(dv)
  }
  return (
    <>
      <div className="mobile-edit-label">DIAMETER ({gardenUnit})</div>
      <input type="number" className={`mobile-edit-dim-input${err ? ' dim-input--error' : ''}`}
        placeholder="Ø" value={dVal}
        onChange={e => { setDVal(e.target.value); setErr(false) }} />
      {err && <div className="dim-error">⚠️ Must be greater than zero</div>}
      <button className="mobile-edit-btn full" onClick={handleApply}>Apply Diameter</button>
    </>
  )
}

export default function MobileSheet({
  loadedImages, onPlantClick,
  // Lazy pack support
  lazyPacks, onLoadPack,
  // Search priority: bumps unloaded matching keys to front of image load queue
  onPrioritize,
  // Recently used plants
  recents, onAddRecent, onRemoveRecent, onClearRecents, recentsHidden, onSetRecentsHidden,
  // Selection state
  selectedPlant, selectedStruct,
  multiSelection,
  plantDataRef, structDataRef,
  layers, gardenUnit,
  // Handlers
  onDeletePlant, onDeleteStruct,
  onTransparentPlant,
  onCopyPlant,
  onLockPlant,
  onLockStruct,
  onCopyStruct,
  onColourChange, onRockVariantChange, onRockSpacingChange, onPathWidthChange,
  onDimRectApply, onDimCircleApply,
  onRoofRotate,
  onLayerMove,
  onTransparentStruct,
  onDisconnect,
  onSeasonsChange,
  selectedSeasons,
  onSeasonToggle,
  onClearSelection,
  // Multi-select
  onMultiDelete,
  onMultiSeasonChange,
  onMultiMove,
  isLassoMode,
  onToggleLasso,
  onUndo,
  canUndo,
  onPlantVariantChange,
  // Edit points
  editingShapeId,
  onEnterEdit,
  onExitEdit,
  addingPt, onToggleAddPt,
  removingPt, onToggleRemovePt,
  // Tool menu
  currentMode, onModeChange,
  bedSubTool, fenceSubTool, fenceType, pathSubTool, buildingSubTool, waterSubTool, decorSubTool,
  onBedSubTool, onFenceSubTool, onFenceType, onPathSubTool, onBuildingSubTool, onWaterSubTool, onDecorSubTool,
  showGrid, onToggleGrid, onResetView, onClearAll,
}) {
  const pxPerUnit = UNIT_PX * (gardenUnit === 'm' ? 3.281 : 1)
  const [expanded, setExpanded] = useState(() => sessionStorage.getItem('mobileSheetExpanded') === 'true')
  const [pickerOpen, setPickerOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [searchFocused, setSearchFocused] = useState(false)
  const [searchEverActive, setSearchEverActive] = useState(false)
  const searchInputRef = useRef(null)

  // Scroll memory
  const gridRef = useRef(null)
  const lastSelectedKeyRef = useRef(null)  // track which plant was last selected

  const toggleExpanded = () => {
    setExpanded(v => {
      const next = !v
      sessionStorage.setItem('mobileSheetExpanded', next)
      if (!next) {
        // Collapsing — reset search state synchronously inside the updater
        // These are batched with setExpanded so no extra render occurs
        setTimeout(() => {
          setSearchEverActive(false)
          setQuery('')
          setSearchFocused(false)
          searchInputRef.current?.blur()
        }, 0)
        if (gridRef.current) {
          sessionStorage.setItem('plantTrayScroll', gridRef.current.scrollTop)
        }
      }
      return next
    })
  }

  // Restore scroll position when expanding (no query = restore saved; has query = leave as-is)
  useEffect(() => {
    if (!expanded || !gridRef.current) return
    if (query.trim()) return  // searching — don't restore
    const saved = parseInt(sessionStorage.getItem('plantTrayScroll') || '0', 10)
    requestAnimationFrame(() => {
      if (gridRef.current) gridRef.current.scrollTop = saved
    })
  }, [expanded])  // eslint-disable-line react-hooks/exhaustive-deps

  // Track selected plant key so we know where to scroll back to on Back
  useEffect(() => {
    if (selectedPlant) {
      const key = plantDataRef?.current?.[selectedPlant.id]?.key
      if (key) lastSelectedKeyRef.current = key
    }
  }, [selectedPlant])

  // Scroll-to-plant when Back is pressed (selectedPlant just cleared → tray shown)
  const prevSelectedPlantRef = useRef(selectedPlant)
  useEffect(() => {
    const wasSelected = prevSelectedPlantRef.current
    prevSelectedPlantRef.current = selectedPlant
    if (wasSelected && !selectedPlant && lastSelectedKeyRef.current && !query.trim()) {
      // selectedPlant just cleared — find the exact DOM element and scroll it into view
      requestAnimationFrame(() => {
        if (!gridRef.current) return
        const key = lastSelectedKeyRef.current
        const el = gridRef.current.querySelector(`[data-plant-key="${key}"]`)
        el?.scrollIntoView({ block: 'start' })
      })
    }
  }, [selectedPlant])  // eslint-disable-line react-hooks/exhaustive-deps

  // Determine if we're in edit panel mode
  const isEditing = !!(selectedPlant || selectedStruct)

  // PLANT_CATALOG (= PLANT_CATALOG_TRAY) contains core + all pack entries statically merged.
  // Full catalog is available immediately — no dynamic loading or lazy merging needed.
  const allEntries = PLANT_CATALOG

  const filtered = useMemo(() => {
    if (!query.trim()) return allEntries
    const q = query.toLowerCase()
    return allEntries.filter(p => {
      if (p.label?.toLowerCase().includes(q)) return true
      if (p.family?.toLowerCase().includes(q)) return true
      if (p.latinName && p.latinName.toLowerCase().includes(q)) return true
      if (p.searchTerms && p.searchTerms.some(t => t.toLowerCase().includes(q))) return true
      if (p.traits && p.traits.some(t => t.toLowerCase().includes(q))) return true
      if (PLANT_VARIANTS[p.key] && PLANT_VARIANTS[p.key].some(v => v.label.toLowerCase().includes(q) || v.name.toLowerCase().includes(q))) return true
      return false
    })
  }, [query])

  // Boost unloaded search results to the front of the image load queue
  useEffect(() => {
    if (!query.trim() || !onPrioritize) return
    const matchKeys = filtered.map(p => p.key)
    if (matchKeys.length > 0) onPrioritize(matchKeys)
  }, [query, filtered])  // eslint-disable-line react-hooks/exhaustive-deps

  // ── Edit-points panel (line shape in point-edit mode) ────
  if (editingShapeId) {
    const d = structDataRef?.current[editingShapeId]
    const editShape = layers?.structLayer?.findOne('#' + editingShapeId)
    const isLine = editShape instanceof Konva.Line
      || (editShape instanceof Konva.Group && (d?.type === 'rock-border' || d?.type === 'picket-fence'))
    return (
      <div className="mobile-sheet mobile-sheet--edit" onPointerDown={e => e.stopPropagation()}>
        <div className="mobile-sheet-handle mobile-sheet-handle--edit">
          <button className="mobile-edit-back-inline" onClick={() => onExitEdit?.()}>← Back</button>
          <button className="mobile-sheet-toggle" onClick={toggleExpanded}
            aria-label={expanded ? 'Collapse' : 'Expand'}>
            {expanded ? '↓' : '↑'} Menu
          </button>
          <button className="mobile-edit-undo-inline" style={{visibility: canUndo ? 'visible' : 'hidden'}} onClick={() => onUndo?.()}>↩ Undo</button>
        </div>
        {expanded && (
          <div className="mobile-sheet-body mobile-edit-body">
            <div className="mobile-edit-title">✏️ {d?.label || 'Shape'}</div>
            <div className="mobile-edit-subtitle" style={{fontSize:10,opacity:.65}}>
              {isLine ? 'Drag handles to move points. Tap near a line to add a point.' : 'Drag corner handles to reshape.'}
            </div>
            <div className="mobile-edit-sep" />
            {isLine && (
              <button
                className={`mobile-edit-btn full${addingPt ? ' active' : ''}`}
                onClick={() => onToggleAddPt?.()}
              >
                + Add Point{addingPt ? ' - tap near segment' : ''}
              </button>
            )}
            {isLine && (
              <button
                className={`mobile-edit-btn full${removingPt ? ' active' : ''}`}
                onClick={() => onToggleRemovePt?.()}
              >
                - Remove Point{removingPt ? ' - tap a handle' : ''}
              </button>
            )}
            <div className="mobile-edit-sep" />
            <button className="mobile-edit-btn full active" onClick={() => onExitEdit?.()}>✓ Done Editing</button>
          </div>
        )}
      </div>
    )
  }

  // ── Multi-select panel ─────────────────────────────────
  if (multiSelection?.length > 0) {
    const SEASONS = ['spring', 'summer', 'fall', 'winter']
    const allPlants = multiSelection.every(item => {
      const d = plantDataRef?.current?.[item.id]
      return d && !['Decor', 'Water Feature'].includes(d.family)
    })
    const mixedSeasonState = (() => {
      if (!allPlants) return null
      return SEASONS.reduce((acc, s) => {
        const hasCount = multiSelection.filter(item => {
          const d = plantDataRef?.current?.[item.id]
          return d?.seasons?.includes(s)
        }).length
        acc[s] = hasCount === multiSelection.length ? true : hasCount === 0 ? false : 'mixed'
        return acc
      }, {})
    })()

    return (
      <div className="mobile-sheet mobile-sheet--edit" onPointerDown={e => e.stopPropagation()}>
        <div className="mobile-sheet-handle mobile-sheet-handle--edit">
          <button className="mobile-edit-back-inline" onClick={() => onClearSelection?.()}>← Back</button>
          <button className="mobile-sheet-toggle" onClick={toggleExpanded}
            aria-label={expanded ? 'Collapse' : 'Expand'}>
            {expanded ? '↓' : '↑'} Menu
          </button>
          <button className="mobile-edit-undo-inline" style={{visibility: canUndo ? 'visible' : 'hidden'}} onClick={() => onUndo?.()}>↩ Undo</button>
        </div>
        {expanded && (
          <div className="mobile-sheet-body mobile-edit-body">
            <div className="mobile-edit-title">{multiSelection.length} Plants Selected</div>
            <div className="mobile-edit-subtitle">Tap any plant to add or remove. Tap background to exit.</div>
            <button
              className="mobile-edit-btn full"
              onClick={() => onToggleLasso?.()}
              style={isLassoMode ? {background:'#FFD600', color:'#333', border:'none', borderRadius:6, marginBottom:6} : {marginBottom:6}}
            >⛶ {isLassoMode ? 'Lasso Active — Drag to select' : 'Lasso Select'}</button>
            <div className="mobile-edit-sep" />

            <div className="mobile-edit-label">MOVE</div>
            <div style={{display:'flex', gap:6, marginBottom:8, marginTop:4}}>
              <button className="mobile-edit-btn" style={{flex:1}} onClick={() => onMultiMove?.(-8, 0)}>◀</button>
              <button className="mobile-edit-btn" style={{flex:1}} onClick={() => onMultiMove?.(0, -8)}>▲</button>
              <button className="mobile-edit-btn" style={{flex:1}} onClick={() => onMultiMove?.(0, 8)}>▼</button>
              <button className="mobile-edit-btn" style={{flex:1}} onClick={() => onMultiMove?.(8, 0)}>▶</button>
            </div>

            {allPlants && mixedSeasonState && (
              <>
                <div className="mobile-edit-sep" />
                <div className="mobile-edit-label">VISIBLE IN SEASONS</div>
                <div className="mobile-season-checks" style={{marginTop:4}}>
                  {SEASONS.map(s => {
                    const st = mixedSeasonState[s]
                    return (
                      <label key={s} className="mobile-season-check">
                        <input type="checkbox"
                          checked={st === true}
                          ref={el => { if (el) el.indeterminate = st === 'mixed' }}
                          onChange={e => onMultiSeasonChange?.(s, e.target.checked)}
                        />
                        <span>{s.charAt(0).toUpperCase()+s.slice(1)}</span>
                      </label>
                    )
                  })}
                </div>
              </>
            )}

            <div className="mobile-edit-sep" />
            <button className="mobile-edit-btn full" onClick={() => onMultiDelete?.()}
              style={{background:'#c0392b', color:'#fff', border:'none', borderRadius:6}}>
              🗑 Delete All ({multiSelection.length})
            </button>
          </div>
        )}
      </div>
    )
  }

  // ── Edit panel (plant or struct selected) ───────────────
  if (isEditing) {
    const sheetContent = selectedPlant
      ? renderPlantPanel()
      : renderStructPanel()

    return (
      <div key={selectedPlant?.id || selectedStruct?.id} className="mobile-sheet mobile-sheet--edit" onPointerDown={e => e.stopPropagation()}>
        <div className="mobile-sheet-handle mobile-sheet-handle--edit">
          <button className="mobile-edit-back-inline" onClick={() => onClearSelection?.()}>← Back</button>
          <button className="mobile-sheet-toggle" onClick={toggleExpanded}
            aria-label={expanded ? 'Collapse' : 'Expand'}>
            {expanded ? '↓' : '↑'} Menu
          </button>
          <button className="mobile-edit-undo-inline" style={{visibility: canUndo ? 'visible' : 'hidden'}} onClick={() => onUndo?.()}>↩ Undo</button>
        </div>
        {expanded && (
          <div className="mobile-sheet-body mobile-edit-body">
            {sheetContent}
          </div>
        )}
      </div>
    )
  }

  // ── Plant picker mode ────────────────────────────────────
  if (pickerOpen && expanded) {
    return (
      <MobilePlantPicker
        loadedImages={loadedImages}
        onPlantClick={(entry) => {
          onAddRecent?.(entry, { defer: true })
          onPlantClick?.(entry)
        }}
        onClose={() => setPickerOpen(false)}   // ← Back: return to normal open sheet
        onDismiss={() => {                     // plant picked: collapse so canvas is exposed
          setPickerOpen(false)
          setExpanded(false)
          sessionStorage.setItem('mobileSheetExpanded', 'false')
        }}
        onCollapse={() => {                    // ↓ Menu: collapse sheet entirely
          setPickerOpen(false)
          setExpanded(false)
          sessionStorage.setItem('mobileSheetExpanded', 'false')
        }}
        onUndo={onUndo}
        canUndo={canUndo}
        initialScrollKey={lastSelectedKeyRef.current}
      />
    )
  }

  // ── Normal mode (tool menu + plant picker) ────────────────
  return (
    <div className={`mobile-sheet${expanded ? ' expanded' : ' collapsed'}`}>

      {/* ── Toggle handle ── */}
      <div className="mobile-sheet-handle" onPointerDown={e => e.stopPropagation()}>
        {expanded && currentMode === 'select' && (!!query || searchFocused) && (
          <button className="mobile-edit-back-inline" onClick={() => { setQuery(''); toggleExpanded() }}>← Back</button>
        )}
        <button
          className="mobile-sheet-toggle"
          onClick={toggleExpanded}
          aria-label={expanded ? 'Collapse menu' : 'Expand menu'}
        >
          {expanded ? '↓' : '↑'} Menu
        </button>
        {canUndo && (
          <button className="mobile-undo-btn" onClick={() => onUndo?.()}>↩ Undo</button>
        )}
      </div>

      {/* ── Sheet body ── */}
      {expanded && (
        <div className="mobile-sheet-body" onPointerDown={e => e.stopPropagation()}>

          {/* Plant grid + search — hidden when a tool sub-mode is active (fences, beds, water, etc.) */}
          {currentMode === 'select' && (
            <button
              className="mobile-plant-search-btn"
              onPointerDown={e => e.stopPropagation()}
              onClick={() => { if (expanded) setPickerOpen(true) }}
            >
              🔍 Search plants...
            </button>
          )}

          {/* Recently used - horizontal scroll strip, hidden when searching */}
          {currentMode === 'select' && recents?.length > 0 && !query && (
            <div className="mobile-recents-section">
              <div className="mobile-recents-header">
                <span className="mobile-recents-label">Recently Used</span>
                <div className="mobile-recents-actions">
                  <button
                    className="mobile-recents-toggle"
                    onClick={() => onSetRecentsHidden?.(!recentsHidden)}
                  >{recentsHidden ? 'Show' : 'Hide'}</button>
                  {!recentsHidden && (
                    <button className="mobile-recents-clear" onClick={() => onClearRecents?.()}>Clear</button>
                  )}
                </div>
              </div>
              {!recentsHidden && (
                <div className="mobile-recents-row">
                  {recents.map(entry => {
                    const img = loadedImages?.[entry.key]
                    const loaded = img && typeof img === 'object'
                    return (
                      <div key={entry.key + '_r'} className="mobile-recent-item">
                        <div
                          className={`mobile-recent-thumb${loaded ? '' : ' loading'}`}
                          onClick={() => { if (!loaded) return; onPlantClick?.({ ...entry, _img: img }); searchInputRef.current?.blur(); requestAnimationFrame(() => toggleExpanded()) }}
                          title={entry.label}
                        >
                          {loaded
                            ? <img src={stickerSrc(entry.src || `/stickers/${entry.key}.webp`)} alt={entry.label} draggable={false} />
                            : <div className="mobile-plant-placeholder" />}
                        </div>
                        <button
                          className="mobile-recent-remove"
                          onClick={() => onRemoveRecent?.(entry.key)}
                          title="Remove"
                        >×</button>
                        <span className="mobile-recent-label">{entry.label}</span>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )}

          {/* Plant grid - only in select mode */}
          {currentMode === 'select' && <div ref={gridRef} className={`mobile-plant-grid${searchFocused ? ' search-active' : ''}`}>
            {filtered.length === 0 && query.trim() && (
              <div className="mobile-no-results mobile-no-results--submit">
                <span>No results for "{query}"</span>
                <a
                  href="https://docs.google.com/forms/d/e/1FAIpQLScJ5k2ZNqP3SSWe9MwjJQCyIV5TqNDZyUk0Qnch8UjkAQfL8A/viewform"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mobile-submit-plant"
                >Need a plant? Submit it! ↗</a>
              </div>
            )}
            {filtered.map(entry => {
              const img = loadedImages?.[entry.key]
              const preloaded = img && typeof img !== 'string'
              const imgSrc = stickerSrc(entry.src || `/stickers/${entry.key}.webp`)
              return (
                <div
                  key={entry.key}
                  data-plant-key={entry.key}
                  className="mobile-plant-item"
                  onClick={() => {
                    searchInputRef.current?.blur()
                    if (preloaded) {
                      // Image ready — arm plant then collapse immediately.
                      onPlantClick?.({ ...entry, _img: img })
                      requestAnimationFrame(() => toggleExpanded())
                    } else {
                      // Image not cached yet — load it first, THEN arm + collapse.
                      // Collapsing before onPlantClick fires means the first canvas
                      // tap lands while pendingPlantRef is still null and clears selection.
                      const i = new Image()
                      i.onload = () => {
                        onPlantClick?.({ ...entry, _img: i })
                        toggleExpanded()
                      }
                      i.src = imgSrc
                    }
                  }}
                  title={entry.label}
                >
                  <img src={imgSrc} alt={entry.label} draggable={false} />
                  <span>{entry.label}</span>
                </div>
              )
            })}
          </div>}

          {/* Tool menu inside body when sub-mode active - gets full scrollable height */}
          {currentMode !== 'select' && !searchFocused && (
            <div className="mobile-tool-section" onPointerDown={e => e.stopPropagation()}>
              <ToolMenu
                currentMode={currentMode}         onModeChange={onModeChange}
                bedSubTool={bedSubTool}           onBedSubTool={onBedSubTool}
                fenceSubTool={fenceSubTool}       onFenceSubTool={onFenceSubTool}
                fenceType={fenceType}             onFenceType={onFenceType}
                pathSubTool={pathSubTool}         onPathSubTool={onPathSubTool}
                buildingSubTool={buildingSubTool} onBuildingSubTool={onBuildingSubTool}
                waterSubTool={waterSubTool}       onWaterSubTool={onWaterSubTool}
                decorSubTool={decorSubTool}       onDecorSubTool={onDecorSubTool}
                showGrid={showGrid}               onToggleGrid={onToggleGrid}
                onResetView={onResetView}         onClearAll={onClearAll}
                onUndo={onUndo}
                canUndo={canUndo}
                extraClass="mobile-tool-menu"
              />
            </div>
          )}

        </div>
      )}

      {/* Tool menu pinned below body - only in select/plant-picker mode */}
      {expanded && currentMode === 'select' && !searchFocused && (
        <>
          <div className="mobile-sheet-divider" />
          <div className="mobile-tool-section" onPointerDown={e => e.stopPropagation()}>
            <ToolMenu
              currentMode={currentMode}         onModeChange={onModeChange}
              bedSubTool={bedSubTool}           onBedSubTool={onBedSubTool}
              fenceSubTool={fenceSubTool}       onFenceSubTool={onFenceSubTool}
              fenceType={fenceType}             onFenceType={onFenceType}
              pathSubTool={pathSubTool}         onPathSubTool={onPathSubTool}
              buildingSubTool={buildingSubTool} onBuildingSubTool={onBuildingSubTool}
              waterSubTool={waterSubTool}       onWaterSubTool={onWaterSubTool}
              decorSubTool={decorSubTool}       onDecorSubTool={onDecorSubTool}
              showGrid={showGrid}               onToggleGrid={onToggleGrid}
              onResetView={onResetView}         onClearAll={onClearAll}
              onUndo={onUndo}
              canUndo={canUndo}
              extraClass="mobile-tool-menu"
            />
          </div>
        </>
      )}
    </div>
  )

  // ── Plant edit panel renderer ─────────────────────────────
  function renderPlantPanel() {
    const d = plantDataRef?.current[selectedPlant.id] || {}
    const isDecor = ['Decor', 'Water Feature'].includes(d.family)
    const isGate = d.family === 'Gate'
    const gateVariants = isGate ? (GATE_VARIANTS[d.key] || null) : null

    // Decor variant panel (Fountains, Rocks, etc.)
    const decorGroup = DECOR_VARIANTS[d.decorGroup]
    if (decorGroup) {
      const isGardenFriend = d.family === 'Garden Friend'
      const allSameSize = decorGroup.every(v => v.size === decorGroup[0].size)
      const variantLabel = isGardenFriend ? 'ROUTE' : allSameSize ? 'STYLE' : 'SIZE'
      const activeVariant = decorGroup.find(v => v.src === (d.variantSrc || decorGroup[0].src)) || decorGroup[0]
      return (
        <>
          <div className="mobile-edit-title">{d.label || 'Decor'}</div>
          <div className="mobile-edit-subtitle">{activeVariant.subtitle}</div>
          <div className="mobile-edit-label" style={{marginTop:8}}>{variantLabel}</div>
          <div className="mobile-colour-swatch-row">
            {decorGroup.map(v => (
              <div
                key={v.label}
                className={`mobile-colour-swatch${v.src === (d.variantSrc || decorGroup[0].src) ? ' selected' : ''}`}
                style={{ background: v.colour }}
                title={v.subtitle}
                onClick={() => onPlantVariantChange?.(v.src, v.size)}
              />
            ))}
          </div>
          <div className="mobile-edit-sep" />
          <div className="mobile-edit-row">
            <button className="mobile-edit-btn" onClick={onCopyPlant}>⧎ Copy</button>
            <button
              className={`mobile-edit-btn${d.locked ? ' mobile-edit-btn--locked' : ''}`}
              onClick={onLockPlant}
            >{d.locked ? '🔒 Locked' : '🔓 Unlocked'}</button>
          </div>
          <div className="mobile-edit-row">
            <button className="mobile-edit-btn" onClick={() => onLayerMove?.('plant','up')}>▲ Forward</button>
            <button className="mobile-edit-btn" onClick={() => onLayerMove?.('plant','down')}>▼ Back</button>
          </div>
          <div className="mobile-edit-row">
            <button className="mobile-edit-btn" onClick={onTransparentPlant}>
              👁 {d.transparent ? 'Restore Opacity' : 'Make Transparent'}
            </button>
          </div>
          <div className="mobile-edit-row">
            <button className="mobile-edit-btn danger" onClick={onDeletePlant}>🗑 Delete</button>
          </div>
        </>
      )
    }

    // ── Gate hybrid panel ──────────────────────────────────────
    if (isGate) {
      return (
        <>
          <div className="mobile-edit-title">Gates</div>
          <div className="mobile-edit-subtitle">Decor</div>
          {gateVariants && (
            <>
              <div className="mobile-edit-label" style={{marginTop:8}}>COLOUR</div>
              <div className="mobile-colour-swatch-row">
                {gateVariants.map(v => (
                  <div
                    key={v.label}
                    className={`mobile-colour-swatch${(d.variantSrc || null) === v.src ? ' selected' : ''}`}
                    style={{ background: v.colour }}
                    title={v.label}
                    onClick={() => onPlantVariantChange?.(v.src)}
                  />
                ))}
              </div>
            </>
          )}
          <div className="mobile-edit-sep" />
          <div className="mobile-edit-row">
            <button className="mobile-edit-btn" onClick={onCopyPlant}>⧎ Copy</button>
            <button
              className={`mobile-edit-btn${d.locked ? ' mobile-edit-btn--locked' : ''}`}
              onClick={onLockPlant}
            >{d.locked ? '🔒 Locked' : '🔓 Unlocked'}</button>
          </div>
          <div className="mobile-edit-row">
            <button className="mobile-edit-btn" onClick={() => onLayerMove?.('plant','up')}>▲ Forward</button>
            <button className="mobile-edit-btn" onClick={() => onLayerMove?.('plant','down')}>▼ Back</button>
          </div>
          <div className="mobile-edit-row">
            <button className="mobile-edit-btn" onClick={onTransparentPlant}>
              👁 {d.transparent ? 'Restore Opacity' : 'Make Transparent'}
            </button>
          </div>
          <div className="mobile-edit-row">
            <button className="mobile-edit-btn danger" onClick={onDeletePlant}>🗑 Delete</button>
          </div>
        </>
      )
    }

    return (
      <>
        <div className="mobile-edit-title">{d.label || 'Plant'}</div>
        {d.family && <div className="mobile-edit-subtitle">{PLANT_VARIANTS[d.key]?.find(v => v.src === (d.variantSrc || null))?.name || PLANT_VARIANTS[d.key]?.[0]?.name || d.family}</div>}
        {PLANT_VARIANTS[d.key] && (
          <>
            <div className="mobile-edit-label" style={{marginTop:8}}>COLOUR</div>
            <div className="mobile-colour-swatch-row">
              {PLANT_VARIANTS[d.key].map(v => (
                <div
                  key={v.label}
                  className={`mobile-colour-swatch${(d.variantSrc || null) === v.src ? ' selected' : ''}`}
                  style={{ background: v.colour }}
                  title={v.label}
                  onClick={() => onPlantVariantChange?.(v.src)}
                />
              ))}
            </div>
          </>
        )}
        <div className="mobile-edit-sep" />

        <div className="mobile-edit-row">
          <button className="mobile-edit-btn" onClick={onCopyPlant}>⧮ Copy</button>
          <button
            className={`mobile-edit-btn${d.locked ? ' mobile-edit-btn--locked' : ''}`}
            onClick={onLockPlant}
          >{d.locked ? '🔒 Locked' : '🔓 Unlocked'}</button>
        </div>
        <div className="mobile-edit-row">
          <button className="mobile-edit-btn" onClick={() => onLayerMove?.('plant','up')}>▲ Forward</button>
          <button className="mobile-edit-btn" onClick={() => onLayerMove?.('plant','down')}>▼ Back</button>
        </div>
        <div className="mobile-edit-row">
          <button className="mobile-edit-btn" onClick={onTransparentPlant}>
            👁 {d.transparent ? 'Restore Opacity' : 'Make Transparent'}
          </button>
          <button className="mobile-edit-btn danger" onClick={onDeletePlant}>
            🗑 {isDecor ? 'Delete' : 'Remove Plant'}
          </button>
        </div>

        {!isDecor && (
          <>
            <div className="mobile-edit-sep" />
            <div className="mobile-edit-label">VISIBLE IN SEASONS</div>
            <div className="mobile-season-checks">
              {['spring','summer','fall','winter'].map(s => (
                <label key={s} className="mobile-season-check">
                  <input type="checkbox"
                    checked={selectedSeasons ? selectedSeasons.includes(s) : (d.seasons?.includes(s) ?? true)}
                    onChange={e => onSeasonToggle?.(s, e.target.checked)}
                  />
                  <span>{s.charAt(0).toUpperCase()+s.slice(1)}</span>
                </label>
              ))}
            </div>
          </>
        )}

        {!isDecor && (
          <>
            <div className="mobile-edit-sep" />
            <div className="mobile-edit-label">NOTES</div>
            <textarea
              className="plant-notes-input plant-notes-mobile"
              placeholder="Add notes about this plant..."
              defaultValue={d.notes || ''}
              onChange={e => {
                d.notes = e.target.value
                onSeasonsChange?.()
              }}
              rows={2}
            />
          </>
        )}
      </>
    )
  }

  // ── Struct edit panel renderer ────────────────────────────
  function renderStructPanel() {
    const d       = structDataRef?.current[selectedStruct.id] || {}
    const shape   = selectedStruct.shape

    // Picket fence panel
    if (d.type === 'picket-fence') {
      return (
        <>
          <div className="mobile-edit-title">Fences</div>
          <div className="mobile-edit-subtitle">Picket Fence</div>
          <div className="mobile-edit-label" style={{marginTop:8}}>COLOUR</div>
          <div className="mobile-colour-swatch-row">
            {PICKET_VARIANTS.map(v => (
              <div key={v.id}
                className={`mobile-colour-swatch${(d.picketVariant || 'white') === v.id ? ' selected' : ''}`}
                style={{ background: v.colour, border: v.id === 'white' ? '1px solid #ccc' : undefined }}
                title={v.label}
                onClick={() => onRockVariantChange?.(v.id)}
              />
            ))}
          </div>
          <div className="mobile-edit-sep" />
          <button className="mobile-edit-btn full" onClick={() => onEnterEdit?.(selectedStruct.id)}>✏️ Edit Shape</button>
          <div className="mobile-edit-sep" />
          <div className="mobile-edit-row">
            <button className="mobile-edit-btn" onClick={onCopyStruct}>⧎ Copy</button>
            <button
              className={`mobile-edit-btn${d.locked ? ' mobile-edit-btn--locked' : ''}`}
              onClick={onLockStruct}
            >{d.locked ? '🔒 Locked' : '🔓 Unlocked'}</button>
          </div>
          <div className="mobile-edit-row">
            <button className="mobile-edit-btn" onClick={() => onLayerMove?.('struct','up')}>▲ Forward</button>
            <button className="mobile-edit-btn" onClick={() => onLayerMove?.('struct','down')}>▼ Back</button>
          </div>
          <div className="mobile-edit-row">
            <button className="mobile-edit-btn" onClick={onTransparentStruct}>
              👁 {d.transparent ? 'Restore' : 'Make Transparent'}
            </button>
            <button className="mobile-edit-btn danger" onClick={onDeleteStruct}>🗑 Delete</button>
          </div>
        </>
      )
    }

    // Rock border - simple dedicated panel
    if (d.type === 'rock-border') {
      const ROCK_VARIANTS = [
        { id: 'grey-river',       label: 'Grey River Stone',  src: stickerSrc('/stickers/decor_rock-white_L_CA-US-FR-GB-AU.webp') },
        { id: 'river-stone',      label: 'River Stone',       src: stickerSrc('/stickers/decor_rock-small_M_CA-US-FR-GB-AU.webp') },
        { id: 'brown-rock',       label: 'Brown Rock',        src: stickerSrc('/stickers/decor_rock-medium_L_CA-US-FR-GB-AU.webp') },
        { id: 'grey-rock',        label: 'Grey Rock',         src: stickerSrc('/stickers/decor_rock-large_XL_CA-US-FR-GB-AU.webp') },
        { id: 'stepping-stone',   label: 'Stepping Stone',    src: stickerSrc('/stickers/decor_rock-brown_L_CA-US-FR-GB-AU.webp') },
        { id: 'stepping-stone-2', label: 'Stepping Stone II', src: stickerSrc('/stickers/decor_rock-flat_L_CA-US-FR-GB-AU.webp') },
        { id: 'mixed-natural',    label: 'Mixed Natural',    mixed: 'natural' },
        { id: 'mixed-sandstone',  label: 'Mixed Sandstone',  mixed: 'sandstone' },
      ]
      const activeVariant = d.rockVariant || 'grey-river'
      const activeSpacing = d.rockSpacing ?? ROCK_BORDER_DEFAULT_SPACING
      return (
        <>
          <div className="mobile-edit-title">Rock Border</div>
          <div className="mobile-edit-label">STONE TYPE</div>
          <div className="colour-row" style={{ flexWrap: 'wrap', gap: 6 }}>
            {ROCK_VARIANTS.map(v => (
              <div key={v.id}
                className={`colour-swatch${activeVariant === v.id ? ' selected' : ''}`}
                style={{ background: 'none', padding: 0, width: 36, height: 36, overflow: 'hidden', borderRadius: 6 }}
                title={v.label}
                onClick={() => onRockVariantChange?.(v.id)}
              >
                {v.mixed === 'natural' ? (
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', width: '100%', height: '100%', borderRadius: 6, overflow: 'hidden' }}>
                    <img src={stickerSrc('/stickers/decor_rock-small_M_CA-US-FR-GB-AU.webp')}  alt='' style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    <img src={stickerSrc('/stickers/decor_rock-medium_L_CA-US-FR-GB-AU.webp')} alt='' style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    <img src={stickerSrc('/stickers/decor_rock-large_XL_CA-US-FR-GB-AU.webp')} alt='' style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    <img src={stickerSrc('/stickers/decor_rock-white_L_CA-US-FR-GB-AU.webp')}  alt='' style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  </div>
                ) : v.mixed === 'sandstone' ? (
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', width: '100%', height: '100%', borderRadius: 6, overflow: 'hidden' }}>
                    <img src={stickerSrc('/stickers/decor_rock-brown_L_CA-US-FR-GB-AU.webp')} alt='' style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    <img src={stickerSrc('/stickers/decor_rock-flat_L_CA-US-FR-GB-AU.webp')}  alt='' style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    <img src={stickerSrc('/stickers/decor_rock-flat_L_CA-US-FR-GB-AU.webp')}  alt='' style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    <img src={stickerSrc('/stickers/decor_rock-brown_L_CA-US-FR-GB-AU.webp')} alt='' style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  </div>
                ) : (
                  <img src={v.src} alt={v.label} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', borderRadius: 6 }} />
                )}
              </div>
            ))}
          </div>
          <div className="mobile-edit-label" style={{ marginTop: 8 }}>SPACING</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <button className="mobile-edit-btn" style={{ flex: 1, fontSize: 13, padding: '6px 0' }}
              onClick={() => onRockSpacingChange?.(Math.max(ROCK_BORDER_SPACING_MIN, parseFloat((activeSpacing - 0.1).toFixed(2))))}
            >&#9664;</button>
            <button className="mobile-edit-btn" style={{ flex: 1, fontSize: 11, padding: '6px 0' }}
              onClick={() => onRockSpacingChange?.(ROCK_BORDER_DEFAULT_SPACING)}
            >&#8635;</button>
            <button className="mobile-edit-btn" style={{ flex: 1, fontSize: 13, padding: '6px 0' }}
              onClick={() => onRockSpacingChange?.(Math.min(ROCK_BORDER_SPACING_MAX, parseFloat((activeSpacing + 0.1).toFixed(2))))}
            >&#9654;</button>
          </div>
          <div className="mobile-edit-sep" />
          <button className="mobile-edit-btn full" onClick={() => onEnterEdit?.(selectedStruct.id)}>✏️ Edit Shape</button>
          <div className="mobile-edit-sep" />
          <div className="mobile-edit-row">
            <button className="mobile-edit-btn" onClick={onCopyStruct}>⧉ Copy</button>
            <button
              className={`mobile-edit-btn${d.locked ? ' mobile-edit-btn--locked' : ''}`}
              onClick={onLockStruct}
            >{d.locked ? '🔒 Locked' : '🔓 Unlocked'}</button>
          </div>
          <div className="mobile-edit-row">
            <button className="mobile-edit-btn" onClick={() => onLayerMove?.('struct','up')}>▲ Forward</button>
            <button className="mobile-edit-btn" onClick={() => onLayerMove?.('struct','down')}>▼ Back</button>
          </div>
          <div className="mobile-edit-row">
            <button className="mobile-edit-btn" onClick={onTransparentStruct}>
              👁 {d.transparent ? 'Restore' : 'Make Transparent'}
            </button>
            <button className="mobile-edit-btn danger" onClick={onDeleteStruct}>🗑 Delete</button>
          </div>
        </>
      )
    }

    const isRect  = shape instanceof Konva.Rect
    const isCircle= shape instanceof Konva.Circle
    const isLine  = shape instanceof Konva.Line
    const isGroup = shape instanceof Konva.Group
    const colours = TYPE_COLOURS[d.type] || BED_COLOURS
    const isPath  = d.type === 'path'
    const isUG    = d.type?.startsWith('underground')
    const isBed   = ['bed', 'bed-square', 'bed-sq'].includes(d.type)
    const rectTypes = ['bed-sq','bed-square','building','deck','deck-sq','pool-sq','hedge-sq']
    const isRectType    = isRect && rectTypes.includes(d.type)
    const showDimRect   = isRectType
    const showDimCircle = isCircle && ['water-fountain','pool-circle','fountain','pond'].includes(d.type)

    return (
      <>
        <div className="mobile-edit-title">{TYPE_NAMES[d.type] || d.type || 'Object'}</div>

        <input
          className="mobile-edit-name-input"
          type="text"
          defaultValue={d.label || ''}
          placeholder={TYPE_NAMES[d.type] || 'Label...'}
          key={selectedStruct.id}
          onChange={e => { if (d) d.label = e.target.value }}
        />

        <div className="mobile-edit-label">COLOUR</div>
        <div className="mobile-colour-row">
          {colours.map(c => {
            const isTx = c.startsWith('#TX:')
            const txInfo = isTx ? TEXTURE_MAP[c] : null
            return isTx ? (
              <div
                key={c}
                className={`mobile-colour-swatch texture-swatch${d.colour === c ? ' selected' : ''}`}
                title={txInfo?.label || c}
                onClick={() => onColourChange?.(c)}
                style={{ backgroundImage: txInfo ? `url(${txInfo.src})` : 'none', backgroundSize: 'cover' }}
              />
            ) : (
              <div
                key={c}
                className={`mobile-colour-swatch${d.colour === c ? ' selected' : ''}`}
                style={{ background: c }}
                onClick={() => onColourChange?.(c)}
              />
            )
          })}
        </div>

        {(isPath || isUG || d.type === 'gate') && (
          <>
            <div className="mobile-edit-label">LINE WIDTH</div>
            <input type="range" min={isUG?2:16} max={isUG?20:140}
              className="mobile-edit-slider"
              defaultValue={d.pathWidth || (isUG ? 4 : 36)}
              onChange={e => onPathWidthChange?.(+e.target.value)}
            />
          </>
        )}

        {showDimRect && (
          <MobileDimRectPanel
            gardenUnit={gardenUnit}
            shape={shape}
            pxPerUnit={pxPerUnit}
            onDimRectApply={onDimRectApply}
            onRoofRotate={d.type === 'building' && TEXTURE_MAP[d.colour]?.roofStrip ? onRoofRotate : undefined}
          />
        )}

        {showDimCircle && (
          <MobileDimCirclePanel
            gardenUnit={gardenUnit}
            shape={shape}
            pxPerUnit={pxPerUnit}
            onDimCircleApply={onDimCircleApply}
          />
        )}

        {(isLine || isPath) && (
          <>
            <div className="mobile-edit-sep" />
            <button className="mobile-edit-btn full" onClick={() => onEnterEdit?.(selectedStruct.id)}>✏️ Edit Points</button>
          </>
        )}

        {isGroup && !isPath && (
          <>
            <div className="mobile-edit-sep" />
            <button className="mobile-edit-btn full" onClick={onDisconnect}>↥ Disconnect</button>
          </>
        )}

        <div className="mobile-edit-sep" />

        <div className="mobile-edit-row">
          <button className="mobile-edit-btn" onClick={!isGroup ? onCopyStruct : undefined} style={{opacity: isGroup ? 0.4 : 1, cursor: isGroup ? 'not-allowed' : 'pointer'}} title={isGroup ? 'Cannot copy connected objects' : ''}>⧮ Copy</button>
          <button
            className={`mobile-edit-btn${d.locked ? ' mobile-edit-btn--locked' : ''}`}
            onClick={onLockStruct}
          >{d.locked ? '🔒 Locked' : '🔓 Unlocked'}</button>
        </div>
        <div className="mobile-edit-row">
          <button className="mobile-edit-btn" onClick={() => onLayerMove?.('struct','up')}>▲ Forward</button>
          <button className="mobile-edit-btn" onClick={() => onLayerMove?.('struct','down')}>▼ Back</button>
        </div>
        <div className="mobile-edit-row">
          <button className="mobile-edit-btn" onClick={onTransparentStruct}>
            👁 {d.transparent ? 'Restore' : 'Make Transparent'}
          </button>
          <button className="mobile-edit-btn danger" onClick={onDeleteStruct}>🗑 Delete</button>
        </div>

        {(isBed || isUG) && (
          <>
            <div className="mobile-edit-sep" />
            <div className="mobile-edit-label">NOTES</div>
            <textarea
              className="plant-notes-input plant-notes-mobile"
              placeholder={isBed ? 'Add notes about this bed...' : d.type === 'underground-electrical' ? 'Add notes about this electrical...' : 'Add notes about this plumbing...'}
              defaultValue={d.notes || ''}
              onChange={e => {
                d.notes = e.target.value
                onSeasonsChange?.()
              }}
              rows={2}
            />
          </>
        )}
      </>
    )
  }
}
