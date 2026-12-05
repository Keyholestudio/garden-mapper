# CODE-NOTES-LANDSCAPE.md
# Garden Mapper — Landscape & Responsive Layout Reference

_Created 2026-12-04 after a failed round of landscape fix attempts. Read this before touching any layout code._

---

## 1. The Three Layouts — What They Are

| Layout | Trigger | What the User Sees |
|--------|---------|-------------------|
| **Portrait Mobile** | `isMobile = true` (`window.innerWidth < 600px`) | Full canvas. MobileSheet bottom sheet for tools + plants. No sidebars. |
| **Landscape Mobile** | `isLandscapeMobile = true` (`innerWidth >= 600 AND innerHeight < 500`) | **Same as desktop/tablet**: plant tray LEFT, canvas CENTER, right tool panel RIGHT. LogoBar uses mobile branch (season cycle button, save, profile). No bottom sheet. No season slider. |
| **Tablet / Desktop** | `isMobile = false` and `isLandscapeMobile = false` | Plant tray LEFT, canvas CENTER, right tool panel RIGHT. Full LogoBar. Season slider shown. |

**Critical insight:** Landscape mobile is NOT a mobile layout. It is a tablet-width layout (phone in landscape = ~740px wide) with a shorter screen. The plant tray + canvas + right panel all render side by side. MobileSheet does NOT show in landscape.

---

## 2. The Layout Components

### `useBreakpoint.js`
```js
const MOBILE_MAX = 600   // px
const TABLET_MAX = 1024  // px

isMobile         = innerWidth < 600
isTablet         = 600 <= innerWidth < 1024
isDesktop        = innerWidth >= 1024
isLandscapeMobile = innerWidth >= 600 AND innerHeight < 500
```

`isLandscapeMobile` is **independent** of `isMobile`. On a phone in landscape: `isMobile = false`, `isLandscapeMobile = true`. Both flags can coexist.

### `GardenEditor.jsx` — Layout Render Logic (CORRECT state as of 0ca5439)

```jsx
<div className={`editor-layout bp-${breakpoint}`}>
  <LogoBar isMobile={isMobile} isLandscapeMobile={isLandscapeMobile} ... />

  <div className="editor-body">
    {/* Plant tray — shows when NOT portrait mobile */}
    {!isMobile && <PlantTray ... />}

    {/* Canvas — always */}
    <div className="canvas-wrap">
      <GardenCanvas ... />

      {/* MobileSheet — portrait mobile ONLY */}
      {isMobile && <MobileSheet ... />}
    </div>

    {/* Right panel — shows when NOT portrait mobile */}
    {!isMobile && <RightPanel ... />}
  </div>

  {/* Season slider — tablet/desktop only, hidden in landscape mobile */}
  {!isMobile && !isLandscapeMobile && <BottomBar ... />}
</div>
```

**In landscape mobile:** `isMobile = false` → PlantTray shows, RightPanel shows. `isLandscapeMobile = true` → MobileSheet does NOT show. Season slider hidden.

### `LogoBar.jsx` — Branch Logic
```jsx
if (isMobile || isLandscapeMobile) {
  // Mobile branch: season cycle button (left) + logo (center) + save + profile (right)
  // height: 48px
} else {
  // Desktop/tablet branch: full left nav + logo + right controls
  // height: 56px
}
```

---

## 3. CSS — Sizing at Each Breakpoint

### Plant Tray
| Context | Width |
|---------|-------|
| Base (`.plant-tray`) | 154px |
| Tablet (`.bp-tablet .plant-tray`) | 175px |

### Right Panel
| Context | Width | flex-shrink |
|---------|-------|-------------|
| Base (`.right-panel`) | 200px | 1 |
| Tablet (`.bp-tablet .right-panel`) | 220px | 1 (inherited) |

### Canvas Wrap
`.canvas-wrap { flex: 1 }` — takes all remaining space after sidebars.

### Total at landscape phone (~740px wide):
- Plant tray: 175px + margin ~8px = ~183px
- Right panel: 220px + margin ~16px = ~236px
- Canvas: 740 - 183 - 236 = **~321px** — this SHOULD fit.

---

## 4. What Went Wrong Today — The Actual Root Cause (UNSOLVED)

The landscape right panel was working before today's first Android deploy (`db7e393`). After that deploy it stopped being visible on Rob's phone.

### What `db7e393` changed (landscape scroll fix):
- `ExportModal.css` — added `max-height: 90dvh`
- `GardenSwitcher.css` — added `max-height: 90dvh`
- `LogoBar.css` — changed profile menu `max-height: calc(100vh - 80px)` → `min(calc(100dvh - 70px), 90dvh)`
- `MoreModal.css` — added `max-height: 90dvh`, changed `overflow: hidden` → `overflow-y: auto`
- `MobileSheet.css` — added `.mobile-plant-search-btn` styles (new CSS class, additive only)

**None of these changes touch the right panel, plant tray, or editor-body layout.**

### My failed attempts (all reverted):
1. Added `.landscape-mobile` class to editor-layout div + compact CSS — wrong, also incorrectly narrowed plant tray
2. Changed `flex-shrink: 1` → `flex-shrink: 0` on `.right-panel` — caused panel to push off-screen in portrait
3. Switched landscape to MobileSheet (hid plant tray + right panel) — Rob explicitly said wrong UX

### What I still don't know:
- **Why** the right panel stopped appearing after `db7e393` on Rob's specific device, since no layout code changed
- Whether it's a **rendering/paint issue** (panel exists in DOM but off-screen) vs a **flex layout collapse** (panel squeezed to 0)
- What Rob's exact phone screen dimensions are in landscape (need `window.innerWidth` / `window.innerHeight` values at runtime)
- Whether `isLandscapeMobile` is actually firing on Rob's phone in landscape or not

### Leading hypothesis for next session:
The `dvh` unit introduced in `db7e393` (in `LogoBar.css` and modal CSS) may be causing an issue on Rob's Samsung WebView. `dvh` (dynamic viewport height) accounts for browser chrome shrinking/growing — but in Capacitor's WebView, `dvh` may compute differently than `vh`, potentially causing the LogoBar to render taller than expected and pushing the `editor-body` below the fold. If `editor-body` is shifted down even 20–30px, the right panel could appear to be missing even though it's technically in the DOM.

**Things to check next session (DO NOT TOUCH CODE — research only first):**
1. Add a debug overlay showing `window.innerWidth`, `window.innerHeight`, `isMobile`, `isLandscapeMobile`, and actual `logoBar.clientHeight` on the device
2. Inspect whether `.logo-bar` is rendering at 48px or taller in landscape
3. Check if any `dvh` unit is computing unexpectedly in Capacitor Android WebView
4. Compare computed `editor-body` height between working portrait and broken landscape

---

## 5. What Was Working Before + When It Broke

| Commit | Date | Landscape Status |
|--------|------|-----------------|
| `aa64ac2` | Dec 1 | ✅ Working — landscape first introduced here (M-06 fix) |
| `964d704` | Dec 4 AM | ✅ Working — last confirmed working state AM |
| `db7e393` | Dec 4 4:31pm | ⚠️ First deploy with `dvh` units — landscape broken after this |
| `0ca5439` | Dec 4 ~5pm | ⚠️ Reverted to this state — landscape still broken |

---

## 6. Standing Rules for Layout Changes

1. **Never change flex-shrink on `.right-panel` without testing both portrait AND landscape on a physical device**
2. **Never use `dvh` in a component that affects layout height (LogoBar, editor-layout) without testing Capacitor WebView**
3. **`isLandscapeMobile` does NOT mean "use mobile layout"** — it means "tablet layout, short screen, no season slider"
4. **MobileSheet is portrait-only** — it must never render in landscape
5. **Before any landscape fix: add a debug overlay, confirm actual px values on device, then write the fix**
6. **One change at a time** — build, deploy to phone, confirm, THEN commit. Never chain 3 layout changes in one session.

---

## 7. Files That Control Landscape Layout

| File | What It Controls |
|------|-----------------|
| `src/hooks/useBreakpoint.js` | `isLandscapeMobile` detection threshold (height < 500px) |
| `src/components/GardenEditor.jsx` | Which panels render based on `isMobile` / `isLandscapeMobile` |
| `src/components/GardenEditor.css` | `editor-layout`, `editor-body`, `canvas-wrap`, `bp-tablet` overrides |
| `src/components/RightPanel.css` | Right panel width + flex behaviour |
| `src/components/PlantTray.css` | Plant tray width + flex behaviour |
| `src/components/LogoBar.jsx` | Which LogoBar branch renders in landscape |
| `src/components/LogoBar.css` | Logo bar height + profile menu positioning |

---

_Next session: start with a debug overlay on device before making any code changes._
