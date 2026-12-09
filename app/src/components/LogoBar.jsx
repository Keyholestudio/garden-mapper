// LogoBar.jsx — matches v8 #logo-bar exactly
// Left: scale display + season badge
// Center: logo (flex:1, centered)
// Right: garden name/dims + Save + Gardens + Profile circle
// Note: Export + YouTube hidden from top bar on web (accessible via profile menu)

import { useState, useRef } from 'react'
import { createPortal } from 'react-dom'
import './LogoBar.css'

const SEASON_NAMES       = ['🌸 Spring', '☀️ Summer', '🍂 Fall', '❄️ Winter']
const SEASON_BADGE_CLASS = ['spring', 'summer', 'fall', 'winter']

// Cell size display — matches v8 scale-display logic
const CELL_IN = 3  // 3 inches per cell at base zoom

const SYNC_ICONS = {
  idle:    null,
  syncing: { icon: '☁️', label: 'Syncing…',  color: '#888' },
  synced:  { icon: '✓',  label: 'Synced',    color: '#4CAF50' },
  error:   { icon: '⚠️', label: 'Sync failed', color: '#E53935' },
};

export default function LogoBar({
  gardenName, gardenW, gardenH, gardenUnit,
  currentSeason, onSeasonChange,
  onSave, onOpenSwitcher, onExport, saveFlash,
  scaleLabel,
  isMobile,
  isLandscapeMobile,
  onOpenSwitcherMobile,
  user,
  isSubscribed,
  onSignIn,
  onOpenSignIn,
  onOpenSubscribe,
  onSignOut,
  onOpenAccount,
  onOpenMore,
  syncStatus = 'idle',
  audio,
}) {
  // Hooks must always be called at the top level — never inside conditionals
  const [menuOpen, setMenuOpen] = useState(false)
  const logoBarRef = useRef(null)
  const closeMenu = () => setMenuOpen(false)

  // Mobile (portrait or landscape): season cycle button (left) + save + profile menu (right)
  if (isMobile || isLandscapeMobile) {
    const cycleSeason = () => onSeasonChange?.((currentSeason + 1) % 4)

    return (
      <div ref={logoBarRef} className="logo-bar logo-bar-mobile">
        {/* Season cycle — top left */}
        <button
          className={`season-cycle-btn season-cycle-${['spring','summer','fall','winter'][currentSeason]}`}
          onClick={cycleSeason}
          title={`Season: ${SEASON_NAMES[currentSeason]} — tap to advance`}
        >
          {SEASON_NAMES[currentSeason]}
        </button>

        <div className="logo-center logo-center-mobile">
          <img src="/Logo.png" alt="Garden Mapper" className="logo-img logo-img-mobile" />
        </div>

        {/* Right group: Save + Profile */}
        <div className="logo-mobile-right">
          {user && syncStatus !== 'idle' && SYNC_ICONS[syncStatus] && (
            <span
              className={`sync-pill sync-pill--${syncStatus}`}
              title={SYNC_ICONS[syncStatus].label}
            >
              {SYNC_ICONS[syncStatus].icon}
            </span>
          )}
          <button
            className={`logo-mobile-save${saveFlash ? ' flash' : ''}`}
            onClick={onSave}
            title="Save garden"
          >💾</button>

          <button
            className={`logo-profile-btn logo-profile-mobile${menuOpen ? ' active' : ''}`}
            onClick={() => setMenuOpen(v => !v)}
            title="Menu"
          >👤</button>
        </div>

        {/* Profile dropdown menu — portalled to document.body so it escapes all stacking contexts */}
        {menuOpen && createPortal(
          <>
            {/* Backdrop — tap outside to close */}
            <div className="profile-menu-backdrop" onClick={closeMenu} />

            <div className="profile-menu" style={{ top: (logoBarRef.current?.getBoundingClientRect().bottom ?? 90) + 4 + 'px' }}>
              {/* User info header */}
              <div className="profile-menu-header">
                <div className="profile-menu-avatar">{user ? '👋' : '👤'}</div>
                <div className="profile-menu-info">
                  <div className="profile-menu-garden">{gardenName || 'My Garden'}</div>
                  {user
                    ? <div className="profile-menu-dims" style={{color:'#11502A',fontWeight:600}}>✓ Signed in</div>
                    : <div className="profile-menu-dims">{gardenW}×{gardenH} {gardenUnit}</div>
                  }
                </div>
              </div>

              <div className="profile-menu-divider" />

              {/* Garden actions */}
              <button className="profile-menu-item" onClick={() => { onOpenSwitcher?.(); closeMenu() }}>
                <span className="profile-menu-icon">🌿</span>
                <span>Your Gardens</span>
              </button>

              <button className="profile-menu-item" onClick={() => { onExport?.(); closeMenu() }}>
                <span className="profile-menu-icon">🖨</span>
                <span>Print your Plan</span>
              </button>

              <div className="profile-menu-divider" />

              {/* Plants */}
              <a
                className="profile-menu-item"
                href="https://docs.google.com/forms/d/e/1FAIpQLScJ5k2ZNqP3SSWe9MwjJQCyIV5TqNDZyUk0Qnch8UjkAQfL8A/viewform"
                target="_blank"
                rel="noopener noreferrer"
                onClick={closeMenu}
              >
                <span className="profile-menu-icon">🌱</span>
                <span>Request a Plant</span>
              </a>

              <div className="profile-menu-divider" />

              {/* Account */}
              {user ? (
                <>
                  <div className="profile-menu-user">
                    <span className="profile-menu-icon">👤</span>
                    <span className="profile-menu-email">{user.email || 'Signed in'}</span>
                  </div>
                  {!isSubscribed && (
                    <button className="profile-menu-item profile-menu-item--member" onClick={() => { onOpenSubscribe?.(); closeMenu(); }}>
                      <span className="profile-menu-icon">🌟</span>
                      <span>Become a Member</span>
                    </button>
                  )}
                  <button className="profile-menu-item" onClick={() => { onOpenAccount?.(); closeMenu(); }}>
                    <span className="profile-menu-icon">⚙️</span>
                    <span>Account</span>
                  </button>
                  <button className="profile-menu-item" onClick={() => { onSignOut?.(); closeMenu(); }}>
                    <span className="profile-menu-icon">🚪</span>
                    <span>Sign Out</span>
                  </button>
                </>
              ) : (
                <>
                  <button className="profile-menu-item profile-menu-item--member" onClick={() => { onOpenSubscribe?.(); closeMenu(); }}>
                    <span className="profile-menu-icon">🌟</span>
                    <span>Become a Member</span>
                  </button>
                  <button className="profile-menu-item profile-menu-item--signin" onClick={() => { onOpenSignIn?.(); closeMenu(); }}>
                    <span className="profile-menu-icon">🔑</span>
                    <span>Sign In</span>
                    <span className="profile-menu-hint">Pro Members</span>
                  </button>
                </>
              )}
              <div className="profile-menu-divider" />

              {/* Sound */}
              {audio && (
                <div className="profile-menu-sound">
                  <div className="profile-menu-sound-row">
                    <span className="profile-menu-icon">{audio.sfxEnabled ? '🔊' : '🔇'}</span>
                    <span className="profile-menu-sound-label">Sound Effects</span>
                    <button className={`profile-menu-sound-toggle ${audio.sfxEnabled ? 'on' : 'off'}`} onClick={audio.toggleSfx}>
                      {audio.sfxEnabled ? 'ON' : 'OFF'}
                    </button>
                  </div>
                  <div className="profile-menu-sound-row">
                    <span className="profile-menu-icon">{audio.musicEnabled ? '🎵' : '🔇'}</span>
                    <span className="profile-menu-sound-label">Music</span>
                    <button className={`profile-menu-sound-toggle ${audio.musicEnabled ? 'on' : 'off'}`} onClick={audio.toggleMusic}>
                      {audio.musicEnabled ? 'ON' : 'OFF'}
                    </button>
                  </div>
                  {audio.musicEnabled && (
                    <div className="profile-menu-sound-player">
                      <button className="profile-menu-sound-btn" onClick={audio.prevTrack} title="Previous">⏮️</button>
                      <span className="profile-menu-sound-track">{audio.currentTrackLabel || '♫'}</span>
                      <button className="profile-menu-sound-btn" onClick={audio.nextTrack} title="Next">⏭️</button>
                      <button className={`profile-menu-sound-btn ${audio.shuffle ? 'active' : ''}`} onClick={audio.toggleShuffle} title="Shuffle">🔀</button>
                    </div>
                  )}
                </div>
              )}

              {/* More */}
              <button className="profile-menu-item" onClick={() => { onOpenMore?.(); closeMenu(); }}>
                <span className="profile-menu-icon">•••</span>
                <span>More</span>
              </button>
            </div>
          </>
        , document.body)}
      </div>
    )
  }

  return (
    <div ref={logoBarRef} className="logo-bar">

      {/* LEFT — scale display + season badge (matches v8 #logo-left) */}
      <div className="logo-left">
        <div className="scale-display">{scaleLabel || '1 cell = 3 in'}</div>
        <div className={`season-badge season-${SEASON_BADGE_CLASS[currentSeason]}`}>
          {SEASON_NAMES[currentSeason]}
        </div>
      </div>

      {/* CENTER — logo (matches v8 #logo-center) */}
      <div className="logo-center">
        <img src="/Logo.png" alt="Garden Mapper" className="logo-img" />
      </div>

      {/* RIGHT — garden info + buttons (matches v8 #logo-right) */}
      <div className="logo-right">
        <div className="garden-info">
          <span className="garden-name">{gardenName}</span>
          <span className="garden-dims">{gardenW}×{gardenH} {gardenUnit}</span>
        </div>

        {user && syncStatus !== 'idle' && SYNC_ICONS[syncStatus] && (
          <span
            className={`sync-pill sync-pill--${syncStatus}`}
            title={SYNC_ICONS[syncStatus].label}
          >
            {SYNC_ICONS[syncStatus].icon} {SYNC_ICONS[syncStatus].label}
          </span>
        )}
        <button
          className={`logo-btn${saveFlash ? ' flash' : ''}`}
          onClick={onSave}
          title="Save garden"
        >
          💾 Save
        </button>

        <button
          className="logo-btn"
          onClick={onOpenSwitcher}
          title="Switch gardens"
        >
          🌿 Gardens
        </button>

        {/* Profile circle (matches v8 #logo-profile-btn) */}
        <button className="logo-profile-btn" title="Profile" onClick={() => setMenuOpen(v => !v)}>👤</button>
      </div>

      {/* Profile dropdown — portalled so it escapes stacking contexts */}
      {menuOpen && createPortal(
        <>
          <div className="profile-menu-backdrop" onClick={closeMenu} />
          <div className="profile-menu" style={{ top: (logoBarRef.current?.getBoundingClientRect().bottom ?? 90) + 4 + 'px' }}>
            <div className="profile-menu-header">
              <div className="profile-menu-avatar">{user ? '👋' : '👤'}</div>
              <div className="profile-menu-info">
                <div className="profile-menu-garden">{gardenName || 'My Garden'}</div>
                {user
                  ? <div className="profile-menu-dims" style={{color:'#11502A',fontWeight:600}}>✓ Signed in</div>
                  : <div className="profile-menu-dims">{gardenW}×{gardenH} {gardenUnit}</div>
                }
              </div>
            </div>

            <div className="profile-menu-divider" />

            <button className="profile-menu-item" onClick={() => { onOpenSwitcher?.(); closeMenu() }}>
              <span className="profile-menu-icon">🌿</span>
              <span>Your Gardens</span>
            </button>

            <button className="profile-menu-item" onClick={() => { onExport?.(); closeMenu() }}>
              <span className="profile-menu-icon">🖨</span>
              <span>Print your Plan</span>
            </button>

            <div className="profile-menu-divider" />

            <a
              className="profile-menu-item"
              href="https://docs.google.com/forms/d/e/1FAIpQLScJ5k2ZNqP3SSWe9MwjJQCyIV5TqNDZyUk0Qnch8UjkAQfL8A/viewform"
              target="_blank"
              rel="noopener noreferrer"
              onClick={closeMenu}
            >
              <span className="profile-menu-icon">🌱</span>
              <span>Request a Plant</span>
            </a>

            <div className="profile-menu-divider" />

            {user ? (
              <>
                <div className="profile-menu-user">
                  <span className="profile-menu-icon">👤</span>
                  <span className="profile-menu-email">{user.email || 'Signed in'}</span>
                </div>
                {!isSubscribed && (
                  <button className="profile-menu-item profile-menu-item--member" onClick={() => { onOpenSubscribe?.(); closeMenu(); }}>
                    <span className="profile-menu-icon">🌟</span>
                    <span>Become a Member</span>
                  </button>
                )}
                <button className="profile-menu-item" onClick={() => { onOpenAccount?.(); closeMenu(); }}>
                  <span className="profile-menu-icon">⚙️</span>
                  <span>Account</span>
                </button>
                <button className="profile-menu-item" onClick={() => { onSignOut?.(); closeMenu(); }}>
                  <span className="profile-menu-icon">🚪</span>
                  <span>Sign Out</span>
                </button>
              </>
            ) : (
              <>
                <button className="profile-menu-item profile-menu-item--member" onClick={() => { onOpenSubscribe?.(); closeMenu(); }}>
                  <span className="profile-menu-icon">🌟</span>
                  <span>Become a Member</span>
                </button>
                <button className="profile-menu-item profile-menu-item--signin" onClick={() => { onOpenSignIn?.(); closeMenu(); }}>
                  <span className="profile-menu-icon">🔑</span>
                  <span>Sign In</span>
                  <span className="profile-menu-hint">Pro Members</span>
                </button>
              </>
            )}

            <div className="profile-menu-divider" />

            {/* Sound */}
            {audio && (
              <div className="profile-menu-sound">
                <div className="profile-menu-sound-row">
                  <span className="profile-menu-icon">{audio.sfxEnabled ? '🔊' : '🔇'}</span>
                  <span className="profile-menu-sound-label">Sound Effects</span>
                  <button className={`profile-menu-sound-toggle ${audio.sfxEnabled ? 'on' : 'off'}`} onClick={audio.toggleSfx}>
                    {audio.sfxEnabled ? 'ON' : 'OFF'}
                  </button>
                </div>
                <div className="profile-menu-sound-row">
                  <span className="profile-menu-icon">{audio.musicEnabled ? '🎵' : '🔇'}</span>
                  <span className="profile-menu-sound-label">Music</span>
                  <button className={`profile-menu-sound-toggle ${audio.musicEnabled ? 'on' : 'off'}`} onClick={audio.toggleMusic}>
                    {audio.musicEnabled ? 'ON' : 'OFF'}
                  </button>
                </div>
                {audio.musicEnabled && (
                  <div className="profile-menu-sound-player">
                    <button className="profile-menu-sound-btn" onClick={audio.prevTrack} title="Previous">⏮️</button>
                    <span className="profile-menu-sound-track">{audio.currentTrackLabel || '♫'}</span>
                    <button className="profile-menu-sound-btn" onClick={audio.nextTrack} title="Next">⏭️</button>
                    <button className={`profile-menu-sound-btn ${audio.shuffle ? 'active' : ''}`} onClick={audio.toggleShuffle} title="Shuffle">🔀</button>
                  </div>
                )}
              </div>
            )}

            {/* More */}
            <button className="profile-menu-item" onClick={() => { onOpenMore?.(); closeMenu(); }}>
              <span className="profile-menu-icon">•••</span>
              <span>More</span>
            </button>
          </div>
        </>,
        document.body
      )}

    </div>
  )
}
