// MobilePlantPicker.jsx
// Full-height plant picker mode — triggered by tapping the search bar in MobileSheet.
// Replaces the searchFocused expand behaviour with a clean dedicated mode.
// On plant pick: arms pendingPlantRef THEN closes so canvas is immediately ready.

import { useState, useMemo, useEffect, useRef } from 'react'
import { stickerSrc } from '../utils/cdnUtils'
import { PLANT_CATALOG_TRAY as PLANT_CATALOG } from '../hooks/usePlantCatalog'
import { PLANT_VARIANTS } from '../hooks/useGardenState'
import './MobilePlantPicker.css'

// Filter groups — map display label → family substrings to match
const FILTER_GROUPS = [
  { id: 'all',        label: 'All' },
  { id: 'veg',        label: '🥦 Veg',       match: ['Vegetable', 'Root Vegetable'] },
  { id: 'herb',       label: '🌿 Herbs',      match: ['Herb'] },
  { id: 'flower',     label: '🌸 Flowers',    match: ['Annual Flower', 'Perennial', 'Bulb', 'Biennial', 'Perennial Flower', 'Perennial / Annual', 'Bulb / Annual', 'Bulb / Perennial'] },
  { id: 'fruit',      label: '🍓 Fruit',      match: ['Fruit', 'Shrub / Fruit'] },
  { id: 'tree',       label: '🌳 Trees',      match: ['Tree', 'Conifer Tree', 'Deciduous Tree'] },
  { id: 'shrub',      label: '🌱 Shrubs',     match: ['Shrub', 'Climber', 'Ground Cover', 'Fern'] },
  { id: 'grass',      label: '🎋 Grasses',    match: ['Ornamental Grass', 'Aquatic'] },
  { id: 'decor',      label: '🪨 Decor',      match: ['Decor', 'Water Feature', 'Garden Friend'] },
]

function matchesGroup(entry, groupId) {
  if (groupId === 'all') return true
  const group = FILTER_GROUPS.find(g => g.id === groupId)
  if (!group?.match) return true
  return group.match.some(m => entry.family?.includes(m))
}

export default function MobilePlantPicker({
  loadedImages,
  onPlantClick,     // (enrichedEntry) => void — called after image is ready
  onClose,          // () => void — ← Back: return to normal sheet
  onDismiss,        // () => void — plant picked: collapse sheet entirely so canvas is exposed
  onCollapse,       // () => void — ↓ Menu: collapse sheet entirely
  onUndo,           // () => void
  canUndo,          // boolean
  initialScrollKey, // key of plant to scroll to on open
}) {
  const [query, setQuery]       = useState('')
  const [activeGroup, setGroup] = useState('all')
  const searchRef  = useRef(null)
  const gridRef    = useRef(null)

  // Guard against immediate close from the opening tap bubbling through
  const readyRef = useRef(false)
  useEffect(() => {
    const t = setTimeout(() => { readyRef.current = true }, 150)
    return () => clearTimeout(t)
  }, [])

  // Auto-focus search on mount
  useEffect(() => {
    const t = setTimeout(() => searchRef.current?.focus(), 200)
    return () => clearTimeout(t)
  }, [])

  // Scroll to initial position on open
  useEffect(() => {
    if (!initialScrollKey || !gridRef.current || query.trim()) return
    requestAnimationFrame(() => {
      const el = gridRef.current?.querySelector(`[data-plant-key="${initialScrollKey}"]`)
      el?.scrollIntoView({ block: 'start' })
    })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const filtered = useMemo(() => {
    const q = query.toLowerCase().trim()
    return PLANT_CATALOG.filter(entry => {
      if (!matchesGroup(entry, activeGroup)) return false
      if (!q) return true
      if (entry.label?.toLowerCase().includes(q)) return true
      if (entry.family?.toLowerCase().includes(q)) return true
      if (entry.latinName?.toLowerCase().includes(q)) return true
      if (entry.searchTerms?.some(t => t.toLowerCase().includes(q))) return true
      if (entry.traits?.some(t => t.toLowerCase().includes(q))) return true
      if (PLANT_VARIANTS[entry.key]?.some(v =>
        v.label.toLowerCase().includes(q) || v.name.toLowerCase().includes(q)
      )) return true
      return false
    })
  }, [query, activeGroup])

  const handlePick = (entry) => {
    const img = loadedImages?.[entry.key]
    const preloaded = img && typeof img === 'object'
    const imgSrc = stickerSrc(entry.src || `/stickers/${entry.key}.webp`)

    if (preloaded) {
      // Image ready — dismiss (collapse sheet) then arm
      onDismiss()
      onPlantClick({ ...entry, _img: img })
    } else {
      // Load first, THEN dismiss and arm — so pendingPlantRef is set before canvas is exposed
      const i = new Image()
      i.onload = () => {
        onDismiss()
        onPlantClick({ ...entry, _img: i })
      }
      i.onerror = () => onDismiss()
      i.src = imgSrc
    }
  }

  return (
    <div className="mpp-sheet" onPointerDown={e => e.stopPropagation()}>

      {/* Handle — mirrors other sub-menu modes: Back | ↓ Menu | Undo */}
      <div className="mpp-handle">
        <button className="mobile-edit-back-inline" onClick={() => { if (readyRef.current) onClose() }}>← Back</button>
        <button className="mobile-sheet-toggle mpp-collapse-btn" onClick={() => { if (readyRef.current) onCollapse?.() }}>↓ Menu</button>
        <button className="mobile-edit-undo-inline" style={{ visibility: canUndo ? 'visible' : 'hidden' }} onClick={() => onUndo?.()}>↩ Undo</button>
      </div>

      {/* Search */}
      <div className="mpp-search-row">
        <input
          ref={searchRef}
          className="mpp-search"
          type="search"
          placeholder="Search plants..."
          value={query}
          onChange={e => setQuery(e.target.value)}
        />
      </div>

      {/* Filter chips */}
      <div className="mpp-filters">
        {FILTER_GROUPS.map(g => (
          <button
            key={g.id}
            className={`mpp-chip${activeGroup === g.id ? ' active' : ''}`}
            onClick={() => setGroup(g.id)}
          >
            {g.label}
          </button>
        ))}
      </div>

      {/* Plant grid */}
      <div ref={gridRef} className="mpp-grid">
        {filtered.length === 0 && (
          <div className="mpp-no-results">
            No results for "{query}"
            {activeGroup !== 'all' && (
              <button className="mpp-clear-filter" onClick={() => setGroup('all')}>
                Clear filter
              </button>
            )}
          </div>
        )}
        {filtered.map(entry => {
          const img = loadedImages?.[entry.key]
          const loaded = img && typeof img === 'object'
          const imgSrc = stickerSrc(entry.src || `/stickers/${entry.key}.webp`)
          return (
            <div
              key={entry.key}
              data-plant-key={entry.key}
              className="mpp-item"
              onClick={() => handlePick(entry)}
              title={entry.label}
            >
              <img src={imgSrc} alt={entry.label} draggable={false} className={loaded ? '' : 'mpp-img-loading'} />
              <span>{entry.label}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
