// SetupOverlay.jsx — Garden setup modal, styled to match v8 exactly
import { useState } from 'react'
import './SetupOverlay.css'

export default function SetupOverlay({
  gardenName, gardenW, gardenH, gardenUnit,
  onSetGardenName, onSetGardenW, onSetGardenH, onSetGardenUnit,
  onStart,
}) {
  // Local string state for dimension inputs — avoids controlled-input flicker on delete
  const [wStr, setWStr] = useState(String(gardenW))
  const [hStr, setHStr] = useState(String(gardenH))
  const [dimErr, setDimErr] = useState(false)

  const handleStart = () => {
    const w = parseFloat(wStr)
    const h = parseFloat(hStr)
    if (!(w >= 1) || !(h >= 1)) { setDimErr(true); return }
    setDimErr(false)
    onSetGardenW(w)
    onSetGardenH(h)
    onStart(gardenName, w, h, gardenUnit)
  }

  return (
    <div className="setup-overlay">
      <div className="setup-modal">
        <h2>🌿 Your Garden Map</h2>
        <p>Enter your property dimensions to calibrate the grid.</p>

        <div className="field-row">
          <label>Garden Name</label>
          <input
            type="text"
            value={gardenName}
            placeholder="My Garden"
            onChange={e => onSetGardenName(e.target.value)}
          />
        </div>

        <div className="field-row">
          <label>Units</label>
          <div className="unit-row">
            <button
              className={`unit-btn${gardenUnit === 'ft' ? ' active' : ''}`}
              onClick={() => onSetGardenUnit('ft')}
            >Feet</button>
            <button
              className={`unit-btn${gardenUnit === 'm' ? ' active' : ''}`}
              onClick={() => onSetGardenUnit('m')}
            >Metres</button>
          </div>
        </div>

        <div className="field-row">
          <label>Size <span className="field-hint">(width × depth in {gardenUnit === 'ft' ? 'ft' : 'm'})</span></label>
          <div className="dims-row">
            <input
              type="number" min="1" max="500"
              className={dimErr && !(parseFloat(wStr) >= 1) ? 'dim-input--error' : ''}
              value={wStr}
              onChange={e => { setWStr(e.target.value); setDimErr(false) }}
              onBlur={() => { const v = parseFloat(wStr); if (v >= 5) onSetGardenW(v) }}
            />
            <span>×</span>
            <input
              type="number" min="1" max="500"
              className={dimErr && !(parseFloat(hStr) >= 1) ? 'dim-input--error' : ''}
              value={hStr}
              onChange={e => { setHStr(e.target.value); setDimErr(false) }}
              onBlur={() => { const v = parseFloat(hStr); if (v >= 5) onSetGardenH(v) }}
            />
          </div>
          {dimErr && <div className="dim-error">⚠️ Must be greater than zero</div>}
        </div>

        <button className="btn-start" onClick={handleStart}>
          Create Garden →
        </button>
      </div>
    </div>
  )
}
