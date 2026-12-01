// GardenSwitcher.jsx — Phase 5: garden list modal
// Mirrors v8 showGardenSwitcher / garden-switcher panel

import { useState, useEffect } from 'react'
import { readGardens, deleteGarden, readBackupSlots } from '../hooks/useSaveLoad'
import './GardenSwitcher.css'

export default function GardenSwitcher({
  open,
  currentIndex,
  onLoad,
  onNew,
  onClose,
  // Cloud sync props
  ghostGardens = [],        // cloud-only gardens (array of cloud rows)
  onLoadGhost,              // (ghostItem) => void — load a ghost into local
  onDeleteGhost,            // (ghostItem) => void — soft-delete a ghost from cloud
  onDeleteLocal,            // (garden_id) => void — soft-delete a local garden from cloud after local removal
  isSubscribed = false,          // subscription status (used for ghost CTA + new garden limit)
  showSubscribeUpsell = false,   // true only when definitely not subscribed (computed in GardenEditor)
  onSubscribe,                   // () => void — open the subscribe modal
  onRenameGarden,                // (idx, newName) => void
  onResizeGarden,                // (idx, w, h) => void
}) {
  const [gardens, setGardens] = useState([])
  const [confirmDeleteIdx, setConfirmDeleteIdx] = useState(null)
  const [confirmDeleteGhost, setConfirmDeleteGhost] = useState(null)
  const [expandedBackups, setExpandedBackups] = useState({})
  const [backupSlots, setBackupSlots] = useState({})
  // Inline rename state
  const [editingNameIdx, setEditingNameIdx] = useState(null)
  const [editingNameVal, setEditingNameVal] = useState('')
  // Inline resize state
  const [editingDimsIdx, setEditingDimsIdx] = useState(null)
  const [editingW, setEditingW] = useState('')
  const [editingH, setEditingH] = useState('')
  const [resizeDimErr, setResizeDimErr] = useState(false)

  useEffect(() => {
    if (open) {
      const gs = readGardens()
      setGardens(gs)
      // Pre-load backup slots for all gardens
      const slots = {}
      gs.forEach((_, i) => { slots[i] = readBackupSlots(i) })
      setBackupSlots(slots)
    }
  }, [open])

  const toggleBackups = (i) => {
    setExpandedBackups(prev => ({ ...prev, [i]: !prev[i] }))
  }

  const formatBackupTime = (iso) => {
    if (!iso) return ''
    const d = new Date(iso)
    return d.toLocaleDateString('en-CA', { month: 'short', day: 'numeric' }) +
      ', ' + d.toLocaleTimeString('en-CA', { hour: 'numeric', minute: '2-digit', hour12: true })
  }

  if (!open) return null

  const handleDelete = (idx) => {
    setConfirmDeleteIdx(idx)
  }

  const confirmDelete = () => {
    const { gardens: updated, deletedGardenId } = deleteGarden(confirmDeleteIdx)
    setGardens([...updated])
    setConfirmDeleteIdx(null)
    // Soft-delete from cloud so it doesn't resurface on next sync
    if (deletedGardenId && onDeleteLocal) {
      onDeleteLocal(deletedGardenId)
    }
  }

  // Dream Garden is always index 0 (_isDreamGarden flag)
  const isDream = (g) => !!(g?._isDreamGarden)
  // Free tier: 1 user garden (Dream Garden doesn't count toward limit)
  const MAX_USER_GARDENS = 1
  const userGardens = gardens.filter((g) => !isDream(g))
  const atLimit = !isSubscribed && userGardens.length >= MAX_USER_GARDENS

  // Ghost CTA: recheck on every render based on current garden count
  const ghostCTA = (ghostItem) => {
    if (isSubscribed) return { label: 'Load', action: () => onLoadGhost?.(ghostItem), isUpsell: false };
    if (userGardens.length === 0) return { label: 'Load', action: () => onLoadGhost?.(ghostItem), isUpsell: false };
    return { label: 'Subscribe to load', action: () => { onClose?.(); onSubscribe?.(); }, isUpsell: true };
  }

  // ── Rename handlers ──
  const startRename = (i, currentName) => {
    setEditingNameIdx(i)
    setEditingNameVal(currentName || '')
    setEditingDimsIdx(null)
  }
  const commitRename = (i) => {
    const trimmed = editingNameVal.trim()
    if (trimmed && trimmed !== gardens[i]?.name) {
      const updated = [...gardens]
      updated[i] = { ...updated[i], name: trimmed }
      setGardens(updated)
      onRenameGarden?.(i, trimmed)
    }
    setEditingNameIdx(null)
  }

  // ── Resize handlers ──
  const startResize = (i, g) => {
    setEditingDimsIdx(i)
    setEditingW(String(g.w || 60))
    setEditingH(String(g.h || 40))
    setEditingNameIdx(null)
  }
  const commitResize = (i) => {
    const w = parseFloat(editingW)
    const h = parseFloat(editingH)
    if (!(w > 0) || !(h > 0)) { setResizeDimErr(true); return }
    setResizeDimErr(false)
    if (w !== gardens[i]?.w || h !== gardens[i]?.h) {
      const updated = [...gardens]
      updated[i] = { ...updated[i], w: Math.round(w), h: Math.round(h) }
      setGardens(updated)
      onResizeGarden?.(i, Math.round(w), Math.round(h))
    }
    setEditingDimsIdx(null)
  }

  const formatGhostTime = (iso) => {
    if (!iso) return ''
    const d = new Date(iso)
    return d.toLocaleDateString('en-CA', { month: 'short', day: 'numeric' })
  }

  return (
    <div className="switcher-overlay" onClick={onClose}>
      <div className="switcher-panel" onClick={e => e.stopPropagation()}>
        <div className="switcher-header">
          <span className="switcher-title">🌿 My Gardens</span>
          <button className="switcher-close" onClick={onClose}>✕</button>
        </div>

        <div className="switcher-list">
          {gardens.length === 0 && (
            <div className="switcher-empty">No saved gardens yet. Click Save first.</div>
          )}
          {gardens.map((g, i) => !g ? null : (
            <div key={i} className="switcher-garden-group">
              <div className={`switcher-row ${i === currentIndex ? 'current' : ''} ${isDream(g) ? 'dream' : ''}`}>
                {/* Pencil icon — left-aligned, only for non-Dream gardens */}
                {!isDream(g) ? (
                  <button
                    className="btn-rename"
                    onClick={() => editingNameIdx === i ? commitRename(i) : startRename(i, g.name || `Garden ${i + 1}`)}
                    title="Rename garden"
                    aria-label="Rename garden"
                  >
                    <svg width="13" height="13" viewBox="0 0 13 13" fill="none" xmlns="http://www.w3.org/2000/svg">
                      <path d="M9.5 1.5L11.5 3.5L4.5 10.5L2 11L2.5 8.5L9.5 1.5Z" fill="#11502A" stroke="#11502A" strokeWidth="0.5" strokeLinejoin="round"/>
                      <path d="M8 3L10 5" stroke="#fff" strokeWidth="0.8" strokeLinecap="round"/>
                    </svg>
                  </button>
                ) : (
                  <span className="btn-rename btn-rename--placeholder" />
                )}

                {/* Name — inline edit or display */}
                {editingNameIdx === i ? (
                  <input
                    className="switcher-name-input"
                    value={editingNameVal}
                    autoFocus
                    onChange={e => setEditingNameVal(e.target.value)}
                    onBlur={() => commitRename(i)}
                    onKeyDown={e => { if (e.key === 'Enter') commitRename(i); if (e.key === 'Escape') setEditingNameIdx(null) }}
                    onClick={e => e.stopPropagation()}
                  />
                ) : (
                  <span className="switcher-name">
                    {g.name || `Garden ${i + 1}`}
                  </span>
                )}

                {i === currentIndex && <span className="switcher-badge">current</span>}

                {/* Dims — inline edit or display, not for Dream Garden */}
                {!isDream(g) && editingDimsIdx === i ? (
                  <span className="switcher-dims-edit">
                    <input
                      className={`switcher-dim-input${resizeDimErr && !(parseFloat(editingW) > 0) ? ' dim-input--error' : ''}`}
                      type="number" min="1" max="999"
                      value={editingW}
                      onChange={e => { setEditingW(e.target.value); setResizeDimErr(false) }}
                      onKeyDown={e => { if (e.key === 'Enter') commitResize(i); if (e.key === 'Escape') { setEditingDimsIdx(null); setResizeDimErr(false) } }}
                    />
                    <span className="switcher-dim-sep">×</span>
                    <input
                      className={`switcher-dim-input${resizeDimErr && !(parseFloat(editingH) > 0) ? ' dim-input--error' : ''}`}
                      type="number" min="1" max="999"
                      value={editingH}
                      onChange={e => { setEditingH(e.target.value); setResizeDimErr(false) }}
                      onKeyDown={e => { if (e.key === 'Enter') commitResize(i); if (e.key === 'Escape') { setEditingDimsIdx(null); setResizeDimErr(false) } }}
                    />
                    <span className="switcher-dim-unit">{g.unit}</span>
                    {resizeDimErr && <span className="dim-error switcher-dim-error">⚠️ &gt;0</span>}
                  </span>
                ) : (
                  <span
                    className={`switcher-dims${!isDream(g) ? ' switcher-dims--editable' : ''}`}
                    onClick={() => !isDream(g) && startResize(i, g)}
                    title={!isDream(g) ? 'Click to resize' : ''}
                  >
                    {g.w}×{g.h} {g.unit}
                  </span>
                )}

                {isDream(g)
                  ? <button className="btn-load btn-load--disabled" disabled title="Dream Garden coming soon">Coming Soon</button>
                  : <button className="btn-load" onClick={() => { onLoad(i); onClose() }}>Load</button>
                }
                <button
                  className="btn-delete"
                  onClick={() => !isDream(g) && handleDelete(i)}
                  disabled={isDream(g)}
                  title={isDream(g) ? 'Dream Garden cannot be deleted' : ''}
                >🗑</button>
              </div>
              {/* Backup slots toggle — not shown for Dream Garden */}
              {!isDream(g) && (backupSlots[i]?.length > 0) && (
                <div className="switcher-backup-toggle" onClick={() => toggleBackups(i)}>
                  <span>{expandedBackups[i] ? '▾' : '▸'} Backups ({backupSlots[i].length})</span>
                </div>
              )}
              {!isDream(g) && expandedBackups[i] && (backupSlots[i] || []).map((slot, si) => (
                <div key={si} className="switcher-backup-row">
                  <span className="switcher-backup-time">{formatBackupTime(slot._backupAt)}</span>
                  <button className="btn-load btn-load--sm" onClick={() => { onLoad(i, slot); onClose() }}>Load</button>
                </div>
              ))}
            </div>
          ))}

          {/* Ghost gardens — cloud-only, shown greyed out below local list */}
          {ghostGardens.length > 0 && (
            <div className="switcher-ghost-section">
              <div className="switcher-ghost-label">Saved on another device</div>
              {ghostGardens.map((g) => {
                const cta = ghostCTA(g)
                const name = g.garden_name || g.garden_json?.name || 'Garden'
                const device = g.device_label || 'Another device'
                const time = formatGhostTime(g.updated_at)
                return (
                  <div key={g.garden_id} className="switcher-row switcher-row--ghost">
                    <div className="switcher-ghost-info">
                      <span className="switcher-name switcher-name--ghost">{name}</span>
                      <span className="switcher-ghost-meta">{device}{time ? ` · ${time}` : ''}</span>
                    </div>
                    <button
                      className={`btn-load ${cta.isUpsell ? 'btn-load--upsell' : ''}`}
                      onClick={() => { cta.action(); if (!cta.isUpsell) onClose(); }}
                    >
                      {cta.label}
                    </button>
                    <button
                      className="btn-delete btn-delete--ghost"
                      onClick={() => setConfirmDeleteGhost(g)}
                      title="Delete from cloud"
                    >🗑</button>
                  </div>
                )
              })}
            </div>
          )}

          {/* Unlock upsell — shown only when definitely not subscribed + no ghost gardens */}
          {showSubscribeUpsell && ghostGardens.length === 0 && (
            <a
              href="#"
              className="switcher-unlock-row"
              onClick={(e) => { e.preventDefault(); onClose?.(); onSubscribe?.(); }}
            >
              <span className="switcher-unlock-icon">🔒</span>
              <span className="switcher-unlock-text">Unlock more gardens</span>
              <span className="switcher-unlock-arrow">›</span>
            </a>
          )}
        </div>

        <div className="switcher-footer">
          <button className="btn-new" onClick={onNew} disabled={atLimit}>
            + New Garden
          </button>
          {atLimit && (
            <span className="switcher-limit-inline">Garden Limit Reached</span>
          )}
        </div>
      </div>

      {/* Delete confirm modal — local garden */}
      {confirmDeleteIdx !== null && (
        <div className="confirm-overlay" onClick={e => e.stopPropagation()}>
          <div className="confirm-box">
            <p>Delete <strong>{gardens[confirmDeleteIdx]?.name || `Garden ${confirmDeleteIdx + 1}`}</strong>?<br/>This cannot be undone.</p>
            <div className="confirm-actions">
              <button className="btn-cancel" onClick={() => setConfirmDeleteIdx(null)}>Cancel</button>
              <button className="btn-confirm-delete" onClick={confirmDelete}>Delete</button>
            </div>
          </div>
        </div>
      )}

      {/* Delete confirm modal — ghost (cloud) garden */}
      {confirmDeleteGhost !== null && (
        <div className="confirm-overlay" onClick={e => e.stopPropagation()}>
          <div className="confirm-box">
            <p>Delete <strong>{confirmDeleteGhost.garden_name || 'this garden'}</strong> from the cloud?<br/>It will be removed from all devices.</p>
            <div className="confirm-actions">
              <button className="btn-cancel" onClick={() => setConfirmDeleteGhost(null)}>Cancel</button>
              <button className="btn-confirm-delete" onClick={() => {
                onDeleteGhost?.(confirmDeleteGhost);
                setConfirmDeleteGhost(null);
              }}>Delete</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
