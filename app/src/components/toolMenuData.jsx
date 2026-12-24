// toolMenuData.js — Shared tool menu data + ToolMenu component
// Used by both RightPanel (desktop/tablet) and MobileSheet (mobile)

import { useState } from 'react'

// Inline SVGs for tools that need custom icons (beds, fences)
// Square 16x16 viewBox to match emoji font-size baseline
const BED_SVG = (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" style={{display:'inline-block',verticalAlign:'middle'}}>
    {/* Raised bed box (side view) */}
    <rect x="1" y="10" width="14" height="4" rx="1" fill="#8B5E3C"/>
    <rect x="1" y="9" width="14" height="2" rx="0.5" fill="#6B4226"/>
    {/* Stems */}
    <line x1="4.5" y1="9" x2="4.5" y2="5.5" stroke="#2E7D32" strokeWidth="1"/>
    <line x1="8"   y1="9" x2="8"   y2="4"   stroke="#2E7D32" strokeWidth="1"/>
    <line x1="11.5" y1="9" x2="11.5" y2="5.5" stroke="#2E7D32" strokeWidth="1"/>
    {/* Left flower — pink, 4 petals */}
    <ellipse cx="3.5" cy="4.5" rx="1" ry="0.6" fill="#E91E63"/>
    <ellipse cx="5.5" cy="4.5" rx="1" ry="0.6" fill="#E91E63"/>
    <ellipse cx="4.5" cy="3.5" rx="0.6" ry="1" fill="#E91E63"/>
    <ellipse cx="4.5" cy="5.5" rx="0.6" ry="1" fill="#E91E63"/>
    <circle cx="4.5" cy="4.5" r="0.8" fill="#FFF176"/>
    {/* Center flower — orange, 4 petals */}
    <ellipse cx="7" cy="3" rx="1" ry="0.6" fill="#FF9800"/>
    <ellipse cx="9" cy="3" rx="1" ry="0.6" fill="#FF9800"/>
    <ellipse cx="8" cy="2" rx="0.6" ry="1" fill="#FF9800"/>
    <ellipse cx="8" cy="4" rx="0.6" ry="1" fill="#FF9800"/>
    <circle cx="8" cy="3" r="0.8" fill="#FFF176"/>
    {/* Right flower — purple, 4 petals */}
    <ellipse cx="10.5" cy="4.5" rx="1" ry="0.6" fill="#AB47BC"/>
    <ellipse cx="12.5" cy="4.5" rx="1" ry="0.6" fill="#AB47BC"/>
    <ellipse cx="11.5" cy="3.5" rx="0.6" ry="1" fill="#AB47BC"/>
    <ellipse cx="11.5" cy="5.5" rx="0.6" ry="1" fill="#AB47BC"/>
    <circle cx="11.5" cy="4.5" r="0.8" fill="#FFF176"/>
  </svg>
)

const ROCK_ICON = (
  <img src="/icons/icon-rock-48.png" width="16" height="16" style={{display:'inline-block',verticalAlign:'middle',objectFit:'contain'}} alt="rock" />
)

const FENCE_SVG = (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" style={{display:'inline-block',verticalAlign:'middle'}}>
    {/* Rails */}
    <rect x="0.5" y="6"  width="15" height="1.5" rx="0.5" fill="#A0846C"/>
    <rect x="0.5" y="10" width="15" height="1.5" rx="0.5" fill="#A0846C"/>
    {/* Pickets */}
    <rect x="1"  y="3" width="2.5" height="10" rx="0.5" fill="#C4A882"/>
    <polygon points="2.25,1 1,3.5 3.5,3.5" fill="#C4A882"/>
    <rect x="4.75" y="3" width="2.5" height="10" rx="0.5" fill="#C4A882"/>
    <polygon points="6,1 4.75,3.5 7.25,3.5" fill="#C4A882"/>
    <rect x="8.5" y="3" width="2.5" height="10" rx="0.5" fill="#C4A882"/>
    <polygon points="9.75,1 8.5,3.5 11,3.5" fill="#C4A882"/>
    <rect x="12.25" y="3" width="2.5" height="10" rx="0.5" fill="#C4A882"/>
    <polygon points="13.5,1 12.25,3.5 14.75,3.5" fill="#C4A882"/>
  </svg>
)

export const TOP_TOOLS = [
  { id: 'beds',     label: 'Beds',           emoji: '🌿', svg: BED_SVG },
  { id: 'building', label: 'Buildings',      emoji: '🏠' },
  { id: 'fences',   label: 'Borders',        emoji: '🪵', svg: FENCE_SVG },
  { id: 'water',    label: 'Water',          emoji: '💧' },
  { id: 'decor',    label: 'Decor',          emoji: '🪴' },
  { id: 'paths',    label: 'Garden Friends', emoji: '🐾' },
  // Select is always active by default — button hidden, mode persists
]

export const BED_SUBS = [
  { id: 'curved',   label: 'Curved',   emoji: '〜', hint: 'Click points · Enter to close' },
  { id: 'straight', label: 'Straight', emoji: '📏', hint: 'Click points · angular edges'  },
  { id: 'square',   label: 'Square',   emoji: '⬜', hint: 'Tap + drag rectangle'          },
]

export const FENCE_ITEMS = [
  { id: 'picket-fence', label: 'Fences', emoji: '🪵', hint: 'Click points · Enter to finish' },
  { id: 'gate',         label: 'Gates',  emoji: '🚪', hint: 'Place a gate section' },
  {
    id: '__hedges', label: 'Hedges', emoji: '🌳', group: true,
    children: [
      { id: 'curved',   label: 'Curved Hedge',   hint: 'Click points · Enter to close' },
      { id: 'square',   label: 'Square Hedge',   hint: 'Tap + drag hedge rect' },
      { id: 'straight', label: 'Straight Hedge', hint: 'Angular hedge line' },
    ],
  },
  {
    id: '__rockborders', label: 'Rock Borders', emoji: '🪨', svg: ROCK_ICON, group: true,
    children: [
      { id: 'rock-border-straight', label: 'Straight Border', hint: 'Click points · Enter to finish' },
      { id: 'rock-border-curved',   label: 'Curved Border',   hint: 'Click points · Enter to finish' },
    ],
  },
  { id: 'freeform', label: 'Paths', emoji: '〰', hint: 'Click points · Enter to finish' },
]

export const PATH_SUBS = [
  // Garden Friends route through decorSubTool (family: 'Garden Friend')
  // id must match DECOR_CATALOG key in GardenEditor
  { id: 'bumbler',  label: 'Bumbler',  emoji: '🐝', hint: 'Add Bumbler to your garden' },
  { id: 'squirrel', label: 'Squirrel', emoji: '🐿️', hint: 'Add a Squirrel to your garden' },
]

export const BUILD_ITEMS = [
  { id: 'building', label: 'Building', emoji: '🏠', hint: 'Tap + drag footprint' },
  {
    id: '__decks', label: 'Decks', emoji: '🪵', group: true,
    children: [
      { id: 'deck-curved',   label: 'Curved Deck',   hint: 'Click points · Enter to close' },
      { id: 'deck-straight', label: 'Straight Deck', hint: 'Angular deck line' },
      { id: 'deck-square',   label: 'Square Deck',   hint: 'Tap + drag deck rect' },
    ],
  },
  { id: 'underground-electrical', label: '⚡ Electrical', hint: 'Freeform underground run' },
]

export const WATER_ITEMS = [
  { id: 'underground-plumbing', label: '🔵 Plumbing', hint: 'Freeform underground plumbing run' },
  {
    id: '__pools', label: 'Pools', emoji: '🏊', group: true,
    children: [
      { id: 'pool-circle',        label: 'Circular Pool', hint: 'Tap to place circular pool' },
      { id: 'pool-sq',            label: 'Square Pool',   hint: 'Tap + drag rectangular pool' },
      { id: 'decor-pool-railing', label: 'Pool Railing',  hint: 'Tap to place a pool railing', decorGroup: 'pool-railings' },
    ],
  },
  { id: 'pond', label: 'Pond', emoji: '🌊', hint: 'Freeform pond outline' },
]

export const DECOR_ITEMS = [
  { id: 'fountain-sm', label: 'Fountains', emoji: '⛲', hint: 'Tap to place a fountain', decorGroup: 'fountains' },
  { id: 'decor-rock-small', label: 'Rocks', emoji: '🪨', hint: 'Tap to place a rock', decorGroup: 'rocks' },
  { id: 'decor-wheelbarrow-default', label: 'Tools', emoji: '🪣', hint: 'Tap to place a garden tool', decorGroup: 'wheelbarrows' },
  { id: 'decor-shed-default', label: 'Sheds', emoji: '🛖', hint: 'Tap to place a garden shed', decorGroup: 'sheds' },
  { id: 'decor-bench-wood', label: 'Benches', emoji: '🪑', hint: 'Tap to place a garden bench', decorGroup: 'benches' },
  { id: 'decor-compost-wood', label: 'Compost Bins', emoji: '🌿', hint: 'Tap to place a compost bin', decorGroup: 'compost' },
  { id: 'decor-sundial-default', label: 'Sundials', emoji: '☀️', hint: 'Tap to place a sundial', decorGroup: 'sundials' },
  { id: 'decor-gnome-default', label: 'Gnomes', emoji: '🧌', hint: 'Tap to place a garden gnome', decorGroup: 'gnomes' },
  { id: 'decor-light-solar', label: 'Lights', emoji: '💡', hint: 'Tap to place a garden light', decorGroup: 'lights' },
  { id: 'decor-beehive-default', label: 'Beehives', emoji: '🐝', hint: 'Tap to place a beehive', decorGroup: 'beehives' },
  { id: 'decor-greenhouse-default', label: 'Greenhouses', emoji: '🌿', hint: 'Tap to place a greenhouse', decorGroup: 'greenhouses' },
  { id: 'decor-gazebo-square', label: 'Gazebos', emoji: '🗻', hint: 'Tap to place a gazebo', decorGroup: 'gazebos' },
  { id: 'decor-lounge-wood', label: 'Seating', emoji: '🪑', hint: 'Tap to place seating', decorGroup: 'seating' },
  { id: 'decor-umbrella', label: 'Beach Umbrella', emoji: '⛱', hint: 'Tap to place beach umbrella' },
  { id: 'decor-pot-red-round', label: 'Flower Pots', emoji: '🪴', hint: 'Tap to place a flower pot', decorGroup: 'pots' },
  { id: 'decor-stairs-stone', label: 'Stairs', emoji: '🪜', hint: 'Tap to place stairs', decorGroup: 'stairs' },
  { id: 'decor-arch-wood', label: 'Arches', emoji: '🌼', hint: 'Tap to place an arch', decorGroup: 'arches' },
  { id: 'decor-trellis-wood-default', label: 'Trellis', emoji: '🪴', hint: 'Tap to place a trellis', decorGroup: 'trellises' },
  { id: 'decor-gm-text', label: 'GM', emoji: '🌿', hint: 'Tap to place a Garden Mapper logo', decorGroup: 'gm' },
]

export const ITEMS_MAP = {
  beds: BED_SUBS, fences: FENCE_ITEMS, paths: PATH_SUBS,
  building: BUILD_ITEMS, water: WATER_ITEMS, decor: DECOR_ITEMS,
}
// Note: 'paths' mode ID is reused for Garden Friends (display label only changed in TOP_TOOLS).
// PATH_SUBS will be populated with creature entries in Phase 1.

// Helpers
export function getActiveSub(currentMode, bedSubTool, fenceSubTool, fenceType, pathSubTool, buildingSubTool, waterSubTool, decorSubTool) {
  if (currentMode === 'beds')     return bedSubTool
  if (currentMode === 'fences')   return fenceType === 'picket-fence' ? 'picket-fence' : fenceType === 'gate' ? 'gate' : fenceSubTool
  if (currentMode === 'paths')    return pathSubTool
  if (currentMode === 'building') return buildingSubTool
  if (currentMode === 'water')    return decorSubTool?.startsWith('decor-') ? decorSubTool : waterSubTool
  if (currentMode === 'decor')    return decorSubTool
  return null
}

// Pass id=null to deselect the current sub-tool
export function handleSubChange(id, currentMode, { onBedSubTool, onFenceType, onFenceSubTool, onPathSubTool, onBuildingSubTool, onWaterSubTool, onDecorSubTool }) {
  if (currentMode === 'beds')     { onBedSubTool(id); return }
  if (currentMode === 'fences')   {
    if (id === null)         { onFenceType(null); onFenceSubTool(null); return }
    if (id === 'picket-fence') { onFenceType('picket-fence'); return }
    if (id === 'gate')         { onFenceType('gate'); onDecorSubTool('gate-white'); return }
    if (id === 'rock-border-straight' || id === 'rock-border-curved') { onFenceType('rock-border'); onFenceSubTool(id); return }
    if (id === 'freeform') { onFenceType('freeform'); onFenceSubTool('freeform'); return }
    onFenceType('hedge'); onFenceSubTool(id); return
  }
  if (currentMode === 'paths')    { onPathSubTool(id); return }
  if (currentMode === 'building') { onBuildingSubTool(id); return }
  if (currentMode === 'water')    { if (id?.startsWith('decor-')) { onDecorSubTool(id); return } onWaterSubTool(id); return }
  if (currentMode === 'decor')    { onDecorSubTool(id); return }
}

// ── Shared ToolMenu component ─────────────────────────────────────────────────
// Used by RightPanel (desktop/tablet) and MobileSheet (mobile) 
// extraClass: optional CSS class added to the root panel-content div
export function ToolMenu({
  currentMode, onModeChange,
  bedSubTool, fenceSubTool, fenceType, pathSubTool, buildingSubTool, waterSubTool, decorSubTool,
  onBedSubTool, onFenceSubTool, onFenceType, onPathSubTool, onBuildingSubTool, onWaterSubTool, onDecorSubTool,
  showGrid, onToggleGrid, onResetView, onClearAll,
  panMode, onTogglePan,
  onUndo, canUndo,
  extraClass = '',
}) {
  const [openGroup, setOpenGroup] = useState(null)
  // Track which group is manually collapsed even if it has an active child
  const [collapsedGroups, setCollapsedGroups] = useState(new Set())
  const activeSub = getActiveSub(currentMode, bedSubTool, fenceSubTool, fenceType, pathSubTool, buildingSubTool, waterSubTool, decorSubTool)
  const items = ITEMS_MAP[currentMode] || []

  const doSubChange = (id) => handleSubChange(id, currentMode, {
    onBedSubTool, onFenceType, onFenceSubTool, onPathSubTool, onBuildingSubTool, onWaterSubTool, onDecorSubTool, onModeChange,
  })

  const groupHasActive = (g) =>
    g.children.some(c => c.id === activeSub ||
      (currentMode === 'fences' && fenceType === 'hedge' && c.id === fenceSubTool))

  const renderItem = (s) => (
    <button key={s.id}
      className={`tool-menu-btn${activeSub === s.id ? ' active' : ''}`}
      onClick={() => {
        if (activeSub === s.id) {
          // Clicking active item deselects it and collapses its group
          doSubChange(null)
          setCollapsedGroups(prev => { const n = new Set(prev); n.add(openGroup || '__all'); return n })
          setOpenGroup(null)
        } else {
          doSubChange(s.id)
          setCollapsedGroups(new Set()) // clear manual collapses when new item selected
        }
      }} title={s.hint}
    >
      {s.emoji && <span className="tool-menu-emoji" style={{marginRight: 4}}>{s.emoji}</span>}
      <span className="tool-menu-label">{s.label}</span>
    </button>
  )

  const renderGroup = (g) => {
    const hasActive = groupHasActive(g)
    // Allow manual collapse even if group has an active child
    const isOpen    = collapsedGroups.has(g.id) ? false : (openGroup === g.id || hasActive)
    return (
      <div key={g.id} className="tool-menu-group">
        <button
          className={`tool-menu-btn group-header${hasActive ? ' active' : ''}`}
          onClick={() => {
            if (isOpen) {
              setOpenGroup(null)
              setCollapsedGroups(prev => { const n = new Set(prev); n.add(g.id); return n })
              // Deselect active child when collapsing its group
              if (hasActive) doSubChange(null)
            } else {
              setOpenGroup(g.id)
              setCollapsedGroups(prev => { const n = new Set(prev); n.delete(g.id); return n })
              // Opening a new group clears any active selection from another group
              if (activeSub) doSubChange(null)
            }
          }}
        >
          {(g.svg || g.emoji) && <span className="tool-menu-emoji">{g.svg ?? g.emoji}</span>}
          <span className="tool-menu-label">{g.label}</span>
          <span className="tool-menu-chevron">{isOpen ? '▾' : '▸'}</span>
        </button>
        {isOpen && (
          <div className="tool-menu-group-children">
            {g.children.map(c => renderItem(c))}
          </div>
        )}
      </div>
    )
  }

  // Sub-menu level
  if (currentMode && items.length > 0) {
    return (
      <div className={`panel-content tool-menu ${extraClass}`}>
        <div className="panel-back-row">
          <button className="panel-back-btn" onClick={() => { onModeChange('select'); setOpenGroup(null) }}>← Back</button>
          {!extraClass.includes('mobile-tool-menu') && (
            <button className="panel-undo-btn" style={{visibility: canUndo ? 'visible' : 'hidden'}} onClick={() => onUndo?.()} title="Undo">↩</button>
          )}
        </div>
        <div className="panel-h2" style={{ marginTop: 2, flexShrink: 0 }}>
          {TOP_TOOLS.find(t => t.id === currentMode)?.svg ?? TOP_TOOLS.find(t => t.id === currentMode)?.emoji}{' '}
          {TOP_TOOLS.find(t => t.id === currentMode)?.label}
        </div>
        <div className="panel-sep" style={{ flexShrink: 0 }} />
        <div className="tool-menu-items tool-menu-items--sub">
          {items.map(item => item.group ? renderGroup(item) : renderItem(item))}
        </div>
      </div>
    )
  }

  // Top-level tool list
  return (
    <div className={`panel-content tool-menu ${extraClass}`}>
      <div className="panel-back-row" style={{ marginBottom: 2 }}>
        <div className="panel-h2" style={{ flexShrink: 0 }}>Tools</div>
        {!extraClass.includes('mobile-tool-menu') && (
          <button className="panel-undo-btn" style={{visibility: canUndo ? 'visible' : 'hidden'}} onClick={() => onUndo?.()} title="Undo">↩</button>
        )}
      </div>
      <div className="tool-menu-items">
        {TOP_TOOLS.map(t => (
          <button key={t.id}
            className={`tool-menu-btn${currentMode === t.id ? ' active' : ''}`}
            onClick={() => { onModeChange(t.id); setOpenGroup(null) }}
          >
            <span className="tool-menu-emoji">{t.svg ?? t.emoji}</span>
            <span className="tool-menu-label">{t.label}</span>
          </button>
        ))}
      </div>
      <div className="panel-sep menu-sep" />
      <div className="tool-menu-items">
        <button className={`tool-menu-btn utility${showGrid ? ' active' : ''}`} onClick={onToggleGrid}>
          <span className="tool-menu-emoji">⊞</span>
          <span className="tool-menu-label">Grid {showGrid ? 'On' : 'Off'}</span>
        </button>
        {onTogglePan && (
          <button className={`tool-menu-btn utility${panMode ? ' active' : ''}`} onClick={onTogglePan}>
            <span className="tool-menu-emoji">✋</span>
            <span className="tool-menu-label">Pan {panMode ? 'On' : 'Off'}</span>
          </button>
        )}
        <button className="tool-menu-btn utility" onClick={onResetView}>
          <span className="tool-menu-emoji">⊙</span>
          <span className="tool-menu-label">Reset View</span>
        </button>
        <button className="tool-menu-btn utility danger" onClick={onClearAll}>
          <span className="tool-menu-emoji">🗑</span>
          <span className="tool-menu-label">Clear All</span>
        </button>
      </div>
    </div>
  )
}
