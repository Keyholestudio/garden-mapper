# CODE-NOTES-MENUS.md
# Garden Mapper — Menus & Modals Reference

_Last updated: 2026-12-04_

---

## Overview

There are 4 menu/modal surfaces that open from the logo bar on mobile. All 4 were updated 2026-12-04 to support landscape mode scrolling via `max-height: 90dvh` + `overflow-y: auto`.

| Surface | File | Trigger | Portal? |
|---------|------|---------|---------|
| Profile Dropdown | `LogoBar.jsx` / `LogoBar.css` | 👤 button (top-right) | ✅ Yes — `createPortal(…, document.body)` |
| MoreModal | `MoreModal.jsx` / `MoreModal.css` | "More" item in profile dropdown | ❌ No — inline in component tree |
| ExportModal | `ExportModal.jsx` / `ExportModal.css` | "Print your Plan" in profile dropdown | ❌ No — inline in component tree |
| GardenSwitcher | `GardenSwitcher.jsx` / `GardenSwitcher.css` | "Your Gardens" in profile dropdown | ❌ No — inline in component tree |

---

## 1. Profile Dropdown (`LogoBar.jsx` / `LogoBar.css`)

### Why it's portalled
The profile button lives inside `.logo-bar` which has `overflow: hidden` and stacking context issues. Without a portal, the dropdown clips behind the canvas or other fixed elements. `createPortal(…, document.body)` escapes all of that.

### Positioning — dynamic ref approach (2026-12-04)
Previously used hardcoded `top: 90px` in CSS — assumed promo banner (36px) + logo bar (48px) + gap (6px). This broke in landscape where the bar is shorter and no promo banner exists.

**Fix:** `useRef` on the logo bar `<div>`, inline `style` on the dropdown reads `getBoundingClientRect().bottom` at render time.

```jsx
// LogoBar.jsx
const logoBarRef = useRef(null)

// Mobile branch:
<div ref={logoBarRef} className="logo-bar logo-bar-mobile">

// Desktop branch:
<div ref={logoBarRef} className="logo-bar">

// Portal in both branches:
<div
  className="profile-menu"
  style={{ top: (logoBarRef.current?.getBoundingClientRect().bottom ?? 90) + 4 + 'px' }}
>
```

- `?? 90` is the fallback if ref hasn't measured yet (first render edge case)
- `+ 4` is the gap between bar bottom and dropdown top
- CSS `top: 90px` comment kept as documentation fallback but overridden by inline style

### Scroll behaviour
```css
/* LogoBar.css */
.profile-menu {
  position: fixed;
  top: 90px;   /* fallback — overridden inline by JS (logoBarRef.bottom + 4px) */
  right: 10px;
  z-index: 1000;
  min-width: 240px;
  max-height: min(calc(100dvh - 70px), 90dvh);  /* ← landscape scroll cap */
  overflow-y: auto;
  animation: menuSlideIn 0.15s ease;
}
```

`min(calc(100dvh - 70px), 90dvh)` — the first value prevents the menu from extending below the viewport even when the bar is very short (landscape); the second caps it at 90% of viewport height on larger screens.

---

## 2. MoreModal (`MoreModal.jsx` / `MoreModal.css`)

### Structure
```
.more-modal-overlay   ← full-screen backdrop, flex center
  .more-modal         ← the card (scrollable container)
    .more-modal-header
    .more-modal-sound  ← sound controls section
    .more-modal-list   ← links (ToS, Privacy, etc.)
    .more-modal-footer ← version/copyright
```

### Landscape scroll fix (2026-12-04)
Before: `overflow: hidden` on `.more-modal` — content clipped in landscape.

After:
```css
.more-modal {
  max-height: 90dvh;       /* ← added */
  overflow-y: auto;        /* ← was: overflow: hidden */
  display: flex;           /* ← added — required for column scroll to work */
  flex-direction: column;  /* ← added */
}
```

**Why `display: flex` + `flex-direction: column`?** Without it, `overflow-y: auto` on a block container works, but adding it makes the header/footer sticky-within-scroll behaviour easier to add later if needed.

---

## 3. ExportModal (`ExportModal.jsx` / `ExportModal.css`)

### Structure
```
.export-overlay   ← full-screen backdrop, flex center
  .export-panel   ← the card (fixed height, flex column)
    .export-header  ← pinned — title + close button
    .export-body    ← scrollable — options + tip text
```

### Landscape scroll fix (2026-12-04)
Two changes — panel gets the height cap, body gets the scroll:

```css
.export-panel {
  max-height: 90dvh;   /* ← added — panel won't exceed viewport */
  overflow: hidden;    /* ← unchanged — clips children, body handles scroll */
  display: flex;
  flex-direction: column;
}

.export-body {
  overflow-y: auto;    /* ← added — only the body scrolls, header stays pinned */
}
```

**Pattern:** panel caps height + hides overflow, body scrolls. Header never scrolls away. This is the preferred pattern for any new modal with a pinned header.

---

## 4. GardenSwitcher (`GardenSwitcher.jsx` / `GardenSwitcher.css`)

### Structure
```
.switcher-overlay   ← full-screen backdrop, flex center
  .switcher-panel   ← the card (flex column)
    .switcher-header  ← pinned — "My Gardens" title + close
    .switcher-list    ← scrollable — garden rows
    .switcher-footer  ← pinned — "+ New Garden" button
```

### Landscape scroll fix (2026-12-04)
```css
.switcher-panel {
  max-height: 90dvh;   /* ← added — panel won't clip in landscape */
  overflow: hidden;    /* ← unchanged */
  display: flex;
  flex-direction: column;
}

.switcher-list {
  max-height: 280px;   /* ← pre-existing — limits list height in portrait */
  overflow-y: auto;    /* ← added — was missing, list content clipped */
}
```

**Note:** `.switcher-list` already had `max-height: 280px` but was missing `overflow-y: auto`, so content was silently clipping even in portrait with many gardens. The landscape fix also fixed a latent portrait bug.

**Footer pinning:** `.switcher-footer` stays at the bottom of the panel because `.switcher-panel` is `flex-direction: column` and footer is a direct child after `.switcher-list`. No special CSS needed — flex handles it.

---

## Pattern Summary — New Modal Checklist

When adding a new modal/dropdown that may have tall content:

```
1. Overlay:  position: fixed; inset: 0; display: flex; align-items: center; justify-content: center;
2. Panel:    max-height: 90dvh; overflow: hidden; display: flex; flex-direction: column;
3. Header:   (no overflow rules — pinned by flex)
4. Body:     overflow-y: auto; (flex: 1 if you want it to fill remaining space)
5. Footer:   (no overflow rules — pinned by flex)
```

For **dropdowns** (not centred modals — anchored to a button):
- Use `createPortal(…, document.body)` to escape stacking contexts
- Position with `getBoundingClientRect()` on the trigger element ref, not hardcoded CSS `top`
- Cap with `max-height: min(calc(100dvh - <bar-height>px), 90dvh)` + `overflow-y: auto`

---

## dvh vs vh

`dvh` (dynamic viewport height) is used throughout instead of `vh`. On mobile browsers, `vh` includes the browser chrome (address bar, navigation bar) which causes modals to extend behind the UI. `dvh` adjusts dynamically as the browser chrome shows/hides. All modern Android WebViews support `dvh`.

---

## Commits

| Commit | Change |
|--------|--------|
| `db7e393` | Landscape scroll: `max-height` + `overflow-y` on all 4 menus |
| `8b27705` | Profile dropdown: dynamic `top` via `logoBarRef.getBoundingClientRect().bottom` |

---

## 5. Auth Modals — Shared Design System (2026-12-08)

All 5 auth modals (2, 3, 5, 8, 10) use a unified shell. See CODE-NOTES-AUTH.md for flow details.

### Dimensions
- Fixed size: `540px` height × `360px` max-width
- `display: flex; flex-direction: column` — brand header pinned top, bee pinned bottom, body scrolls

### Overlay pattern (landscape-safe)
`css
.signin-modal-overlay {
  align-items: flex-start;  /* not center — allows scroll from top */
  overflow-y: auto;         /* modal scrolls within viewport in landscape */
}
.signin-modal {
  margin: auto;             /* centers when viewport is tall enough */
}
`

### Brand header (shared across Modals 3, 5, 8, 10)
`jsx
<button className="signin-modal-close signin-modal-close--abs" onClick={onClose}>✕</button>
<div className="signin-brand-header">
  <div className="signin-brand-icon">🌸</div>
  <div className="signin-brand-name">Garden Mapper Pro</div>
  <div className="signin-brand-tagline">Design without limits</div>
</div>
`
- `.signin-modal-close--abs` — position: absolute, top-right, doesn't displace brand header
- `.signin-brand-header` — `flex-shrink: 0`, padding `32px 28px 0`

### Bee footer
`<ModalBee />` replaces the emoji `🐝`. Canvas animation, Rob's recorded route. Modals 3/5/8/10 only — NOT Modal 2.

### Modal 2 (SubscribeModal) differences
- Uses `.subscribe-modal-overlay` / `.subscribe-modal` (separate CSS file)
- Same 540×360 dimensions, same flex-column structure
- Has `.subscribe-modal-top` (brand) + `.subscribe-modal-body` (scrollable) instead of signin CSS classes
- No bee

### Options Panel — signed-out state (LogoBar.jsx, 2026-12-08)
Replaced single "Sign In / Save to cloud" with two entries:
`jsx
// Become a Member → Modal 2
<button className="profile-menu-item profile-menu-item--member"
  onClick={() => { onOpenSubscribe?.(); closeMenu(); }}>
  🌟 Become a Member
</button>
// Sign In → Modal 8
<button className="profile-menu-item profile-menu-item--signin"
  onClick={() => { onOpenSignIn?.(); closeMenu(); }}>
  🔑 Sign In  <span className="profile-menu-hint">Pro Members</span>
</button>
`
`onOpenSubscribe` prop added to LogoBar, wired to `setSubscribeModalOpen(true)` in GardenEditor.
Applied in both mobile and desktop dropdown blocks.

---

## Commits (2026-12-08)

| Commit | Change |
|--------|--------|
| `92ab521` | Full modal system: Modal 3, 5, Options Panel, ModalBee, unified sizing |
