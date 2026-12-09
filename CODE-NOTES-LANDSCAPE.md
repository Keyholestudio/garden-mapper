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

## 3b. THE ACTUAL FIX (2026-12-05 evening) — CONFIRMED WORKING

### Three CSS changes, all in combination:

**1. `src/index.css` — `#app` width**
```css
/* Before: */
#app { width: 100vw; }
/* After: */
#app { width: 100%; }
```
`100vw` on Android Capacitor WebView includes the system navigation bar / status bar inset area, making `#app` a few px wider than the visible screen. This caused the entire flex layout to overflow.

**2. `src/components/GardenEditor.css` — `.editor-layout` width**
```css
/* Before: */
.editor-layout { width: 100vw; max-width: 100vw; }
/* After: */
.editor-layout { width: 100%; max-width: 100%; }
```
Same reason — inheriting from `#app` which was already `100vw`. Both had to change.

**3. `src/components/GardenEditor.css` — `.canvas-wrap` min-width**
```css
/* Before: */
.canvas-wrap { flex: 1; }
/* After: */
.canvas-wrap { flex: 1; min-width: 0; }
```
This was the **key fix**. Konva renders a `<canvas>` element with an intrinsic pixel size (e.g. 800px). Without `min-width: 0`, a `flex: 1` child will NOT shrink below its content's intrinsic size. The Konva stage was holding `.canvas-wrap` at its natural canvas size, pushing `.right-panel` off the right edge of the screen even though there was technically enough total space. `min-width: 0` tells flexbox: ignore the content's intrinsic size, shrink as needed to fit siblings.

### What is the "flex chain"?
The flex chain is the parent-to-child sequence of flex containers and their children that together determine how layout space is divided on screen. For this app in landscape:

```
<html>  (browser root)
  <body>  (height: 100vh, overflow: hidden)
    <div id="app">  (display: flex, flex-direction: column, width: 100vw → THE BUG SOURCE)
      <div class="editor-layout">  (display: flex, flex-direction: column, width: 100vw → inherited bug)
        <LogoBar />  (flex-shrink: 0, fixed height)
        <div class="editor-body">  (display: flex, flex-direction: row, overflow: hidden)
          <PlantTray />  (width: 175px, flex-shrink: 1)
          <div class="canvas-wrap">  (flex: 1, NO min-width → THE KEY BUG)
            <GardenCanvas />  (Konva stage → renders a <canvas> with fixed pixel width)
          </div>
          <RightPanel />  (width: 220px, flex-shrink: 1)
        </div>
      </div>
    </div>
```

When `#app` is `100vw` (wider than visible screen on Android), the entire chain is wider than the screen. When `.canvas-wrap` lacks `min-width: 0`, the Konva canvas's intrinsic pixel width prevents the flex row from shrinking canvas-wrap far enough to give RightPanel its space. Both bugs had to be fixed together.

**Rule:** When diagnosing layout overflow, trace the full flex chain from `<html>` down to the problem element. A `100vw` or missing `min-width: 0` anywhere in the chain propagates the problem to every descendant.

### Why this took so long
Fixes 1 and 2 (`100vw → 100%`) were necessary to stop the layout from being wider than the screen, but alone they weren't sufficient. The right panel was still off-screen because the Konva canvas's intrinsic size was blocking the flex shrink. Fix 3 was the actual unlocker. We found it by reading the screenshot carefully — the canvas clearly ended well before the screen edge, meaning space existed but wasn't being used by the right panel.

### Standing rules derived from this fix
1. **Never use `100vw` on `#app` or any top-level container in a Capacitor app.** Use `100%`. On Android, `100vw` includes system chrome (nav bar, status bar insets) and is wider than the actual WebView.
2. **Any `flex: 1` child that contains a canvas or other intrinsic-size element MUST have `min-width: 0` (horizontal flex) or `min-height: 0` (vertical flex).** Without it, the child won't shrink below the canvas's natural pixel size.
3. **These rules apply to all Android users, not just one device.** The vw/intrinsic-size issues are universal Capacitor WebView behaviour.

### Workflow lessons from this debugging session

**1. Read the screenshot before writing code.**
The last screenshot before the fix showed the canvas ending well before the right edge of the screen — meaning the right panel wasn't missing, it was pushed *past* the visible area. That image contained the answer. We spent too long guessing before reading it carefully.

**2. Trace the full flex chain before touching any CSS.**
The fix required changes at two levels (`#app` and `.canvas-wrap`). We only found this by reading `index.css` and `GardenEditor.css` together. Never diagnose a flex layout issue by looking at a single component in isolation.

**3. When a flex child is off-screen, check these in order:**
   - Is the parent container wider than the screen? (`100vw` bug)
   - Does the displaced child have `min-width: 0`? (intrinsic size bug)
   - Only after those: consider `flex-shrink` overrides on siblings

**4. Don't shotgun layout changes.**
This session saw 10+ commits before the fix because each attempt changed something without fully understanding the chain. Each revert cost a deploy cycle (~5 min). One careful read of the full CSS chain at the start would have found it in 1 attempt.

**5. `flex-shrink: 0` on siblings is never the right fix for this class of bug.**
Multiple attempts tried locking sidebar widths with `flex-shrink: 0`. This can mask the symptom on one device but breaks another breakpoint or creates new overflow. The correct fix is always at the flex container level (parent width) or the flex child level (min-width: 0).

---

## 4. All Fix Attempts So Far — What Was Tried and Why It Failed

| Commit | What | Result |
|--------|------|--------|
| `aa64ac2` | M-06: Hide season slider + promo banner in landscape via `isLandscapeMobile` (height < 500px) | ✅ Last confirmed working state (Dec 1) |
| `db7e393` | Landscape scroll fix: `dvh` units in modal CSS + `LogoBar.css` | ⚠️ First deploy after which landscape was reported broken |
| `8f2ec5d` | Added `.landscape-mobile` CSS class + compact overrides | ❌ Narrowed plant tray, root cause not found — reverted |
| `989eeea` | `flex-shrink: 0` on `.right-panel`, removed plant tray width override | ❌ Fixed landscape but broke portrait (panel too wide) — reverted |
| `8351ec0` | Switched landscape to MobileSheet UX | ❌ Wrong UX — reverted |
| `5207ac0` | Reverted all 3 above | — |
| `b1f8fbe` | Reverted `dvh` → `vh` in `LogoBar.css` only | ❌ No change on device |
| `43421a2` | `flex-shrink:0` + fixed widths via `.landscape-mobile` CSS class | ❌ Class never fired — `isLandscapeMobile` threshold (height < 500) wrong for Rob's phone |
| `54dd23f` | `flex-shrink:0` on `.bp-tablet` unconditionally | ❌ Plant tray too wide (applies to all tablets) — reverted |
| `2af4db6` | Reverted `54dd23f` | — back to `43421a2` state |

---

## 4b. The Promo Banner Hypothesis (Rob, Dec 5)

- `PromoBanner` is 42px tall, renders above `LogoBar` inside `editor-layout`
- Hidden in landscape ONLY via CSS: `@media (max-height: 500px) and (orientation: landscape)`
- If Rob's phone landscape height > 500px: **promo banner still renders in landscape**
- Same 500px threshold gates `isLandscapeMobile` — if phone is taller, the flag is always `false`, meaning no landscape-specific JS behaviour ever fires
- The promo banner was hidden by JS in `aa64ac2` via `LogoBar` receiving `isLandscapeMobile` — but only if the flag is true

---

## 4c. What We Still Don't Know (must resolve before next fix)

1. Rob's phone actual `window.innerWidth` / `window.innerHeight` in landscape
2. Whether `isLandscapeMobile` has ever fired on Rob's phone (probably never has if height > 500)
3. Whether the right panel is off-screen or not in DOM
4. Whether landscape was actually working between Dec 1–Dec 4

**Correct next step:** Add a debug overlay showing live values on device. Read them. Write one fix based on real data.

---

## 5. What Went Wrong — The Actual Root Cause (UNSOLVED)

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
