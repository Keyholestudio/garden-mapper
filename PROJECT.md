# Garden Mapper - Project Status

_Last updated: 2026-12-08 (Modal system + animated bee)_

### ✅ Modal System + Animated Bee (2026-12-08)
- **5-modal auth system** built and deployed: Modal 2 (Subscribe), Modal 3 (New User Sign In), Modal 5 (New User Email), Modal 8 (Returning Pro Sign In), Modal 10 (Returning Pro Email)
- **Options Panel** updated: "Become a Member" (→ Modal 2) + "Sign In / Pro Members" (→ Modal 8) replace old single entry
- **6 flows** fully wired end-to-end in GardenEditor. See `CODE-NOTES-AUTH.md` for full flow diagram.
- **Unified modal shell:** 540×360px fixed, flex-column, overlay scrollable (landscape-safe). Brand header (🌸 / Garden Mapper Pro / Design without limits) + abs close button shared across all sign-in modals.
- **ModalBee:** animated bee component (canvas, Catmull-Rom spline, directional frames). Rob recorded route 2026-12-08 via `modal-bee-test.html`. 3× render for crisp quality. Used on Modals 3, 5, 8, 10.
- **Modal 2 fixes:** no bee, body scroll locked (`overflow-y: hidden`), "Best value" badge nowrap, spacing tightened to eliminate scrollbar
- **Commits:** `92ab521`, `efa2beb`, `1d171be`, `f3eedb0`
- **Files:** `NewUserSignInModal.jsx`, `NewUserEmailModal.jsx`, `ModalBee.jsx/css`, `modal-bee-test.html`
- **Next:** Push to Google Play Production tomorrow

### ✅ Landscape Right Panel Fix (2026-12-05 evening)
- **Problem:** Right tool panel invisible in landscape on Android. Canvas too wide, pushing panel off-screen.
- **Root cause 1:** `#app` and `.editor-layout` used `width: 100vw` — on Capacitor WebView `100vw` includes system chrome, making the layout wider than the visible area.
- **Root cause 2:** `.canvas-wrap` had no `min-width: 0` — the Konva stage's intrinsic pixel size prevented flex shrinking, blocking the right panel.
- **Fix:** `width: 100%` on `#app` + `.editor-layout`, plus `min-width: 0` on `.canvas-wrap`. Commits `3c6aadf`, `8ea63ea`, `560d09e`.
- **Confirmed working** on Samsung S23 landscape ✅
- **Lessons:** G-048 (never 100vw in Capacitor), G-049 (min-width:0 on flex canvas containers)

### ✅ Landscape Modal Scrolling (2026-12-04 evening)
- **Problem:** Profile dropdown, MoreModal, ExportModal, GardenSwitcher all clipped below viewport in landscape mode
- **Fix A (commit `db7e393`):** `max-height: 90dvh` + `overflow-y: auto` on all 4 surfaces. ExportModal/GardenSwitcher: header/footer pinned, only body scrolls.
- **Fix B (commit `8b27705`):** Profile dropdown `top` position now reads `logoBarRef.current.getBoundingClientRect().bottom + 4px` at render time instead of hardcoded `top: 90px`. Works correctly in both portrait and landscape.
- **Code notes:** `CODE-NOTES-MENUS.md` — full reference for all menu/modal patterns
- Deployed web + Android (✅)

### ✅ Plant Picker — New Full-Height Search Panel (2026-12-03)
- **Problem:** Picking a plant from the search-focused expanded tray always lost the selection before placement. Root cause: `addRecent()` without `{ defer: true }` triggered synchronous re-render mid-click, killing `pendingPlantRef`. Secondary: image async load race collapsed sheet before `pendingPlantRef` was armed.
- **Solution:** Replaced broken `searchFocused` expand behaviour with new `MobilePlantPicker` component.
- **Files:** `src/components/MobilePlantPicker.jsx`, `src/components/MobilePlantPicker.css`
- **Layout:** Handle bar (← Back | ↓ Menu | ↩ Undo) → Search input → Filter chips (All/Veg/Herbs/Flowers/Fruit/Trees/Shrubs/Grasses/Decor) → 3-col plant grid
- **Positioning:** `position: absolute; top: -4px; bottom: 0` on `.canvas-wrap` (which starts below logo bar)
- **Key rule:** Image must finish loading BEFORE `onDismiss()` is called — never the reverse
- **`addRecent` rule:** Always `{ defer: true }` in any click/tap handler on mobile
- See `memory/2026-12-03.md` for full diagnosis, naming glossary, and lessons

### ✅ Android Bug Fixes (2026-12-03 morning)
- Buildings: black fill on placement → placeholder fill + `preloadAllTextures` on mount
- Paths: Disconnect showing instead of Edit Points → added `!isPath` guard
- Paths: Edit Points not rendering → `isLine || isPath` condition
- Paths: width slider stuck after placement → re-call `onStructSelect` after `applyPathTexture`
- `fillPatternOpacity` crash → removed (not in Konva 10.3.0)
- Commits: `1908496`, `6885d9f`

### ✅ Garden Friends — Bumbler Bee (2026-11-26)
- **Bumbler** fully integrated as Phase 1 Garden Friend. Free for all users, no paywall.
- Placed like Decor (`family: 'Garden Friend'`). Full panel: Copy, Lock, Drag, Forward/Back, Transparent, Delete.
- **Route picker:** S (5ft) / M (10ft) / L (20ft) colour swatches labelled with letter + "ROUTE" header
- **Anchor crosshair:** yellow crosshair on `uiLayer` shows path centroid when bee is selected
- **Drag to reposition:** drag bee to new spot, route recentres on drop point
- **Random start:** each bee starts at random point on route — no lockstep on refresh
- **Coordinate system:** paths stored in FEET in `creatures.js`, multiplied by `UNIT_PX=32` → world pixels
  - S = 5ft = 160px | M = 10ft = 320px | L = 20ft = 640px
  - Bee display: 15px, speed 22px/s (~0.69 ft/s), wingFps 5
- **All 3 paths recorded by Rob** 2026-11-26 and stored in `src/data/creatures.js`
- **Key files:** `src/data/creatures.js`, `src/hooks/useCreatures.js`, `app/public/creatures/bee/`
- Changes on dev (localhost:5200). Not yet committed or pushed.
- **AAB v3 (~Dec 9):** include Garden Friends with other Nov 26 fixes

### 🔄 Creature System — Bee Animation (2026-11-25)
- Proof of concept complete at localhost:9000 (`creature-test.html`)
- 8 bee frames processed (white BG removed) → `creature-bees/transparent/`
- Record mode built: click waypoints → Enter/button to close → Copy Path JSON
- Catmull-Rom spline smoothing, direction-aware frame switching, wing flap timer
- **Next:** Rob records bee path → pastes JSON → integrate into app
- Reference: `creatures/CREATURE-SYSTEM.md`

### ✅ Audio Fix — Android First Launch (2026-11-25)
- AudioContext now created + resumed synchronously in gesture handler
- Commit `9bfb1af` — web deployed, Android gets fix in AAB v3

### ✅ Garden Rename + Resize (2026-11-20)
- Inline rename: green SVG pencil left of name in switcher, Enter/blur to save
- Inline resize: click dims → W×H inputs, top-left anchor, boundary redraws live on canvas
- Pencil icon: solid SVG, zero padding, tight row spacing
- Last commits: `cd76077` – `ea266f2` — live on web ✅

### ✅ Auth + Sign In Modal + Garden Limit Fixes (2026-11-20)
- New `SignInModal.jsx`: title "Sign In", subtext "Back up your garden", equal-weight Google + Email buttons
- Magic link (passwordless) email auth wired via `useAuth.sendMagicLink()` → Supabase OTP
- Profile dropdown "Sign in with Google" → "Sign In · Save to cloud" (opens modal)
- Garden limit bug fixed: Dream Garden was being counted toward free tier cap — now excluded consistently
- `showSubscribeUpsell` now shows to signed-out users (was signed-in only)
- New Garden button on limit now opens SignInModal (signed out) or SubscribeModal (free user)
- Last commits: `0ec6f33`, `40d846f`, `e35e579` — live on web + Android ✅

### ✅ Building Tool Texture Cleanup (2026-11-19)
- Removed 3 old non-roofStrip textures (cedar-shingles, asphalt, terracotta) from colour picker
- Reordered: 3 new roofStrip textures first (terracotta-tiles, cedar-shingles-strip, grey-shingles), then 4 flat colours
- New buildings now default to terracotta tiles on draw
- Save/load migration added for any saved gardens using old keys
- Last commits: `3c1312a`, `23204da` — live on web ✅

### ✅ WebP Migration — COMPLETE (2026-11-19)
- **Started:** 2026-11-18 11:37 EST | **Tag:** `pre-webp-migration` → `a32ac6a`
- **Final deploy:** commit `6e92ece` — web live + Android installed
- **Result:** 714 WebPs on disk, 0 validator errors, grey placeholder bug fixed
- **PNG backup:** `C:\Users\RG\Pictures\stickers-png-backup-2026-11-19\` (717 files)

### ✅ Resolved Watch Item — pack-core removal (2026-11-16)
- Removed `core` from `PACK_REGISTRY` in `index.js` (commit `404d663`)
- Save/load confirmed working with core catalog plants — Rob tested 2026-11-16 ✅
- Revert instructions still in `memory/2026-11-16.md` if ever needed
_Change history archived at: `memory/deep/garden-planner/project-history.md`_

---

## What It Is
A web-based garden planner - React + Vite + Konva canvas, colour variant picker, freeform/rect/circle draw tools, save/load, season theming, textures. Live at https://app.gardenmapper.ca.

---

## Current Phase: Plant Catalog Expansion + Colour Variants

### Resume Phrase
`resume Garden Mapper React scaffold`

### ✅ WebP Migration — All Code + Assets Complete (2026-11-18/19)

714 WebPs live. 0 validator errors. Grey placeholder fix deployed. Android installed. See daily log 2026-11-19.md.

**8 locations (L112):**
1. `usePlantCatalog.js` — all `src:` fields
2. `pack-*.js` (41 files) — explicit `src:` fields only
3. `GardenEditor.jsx` — getSrc fallback string
4. `cdnUtils.js` — stickerSrc() hardcoded .png check
5. `toolMenuData.jsx` — decor/tool icon src paths
6. `useSaveLoad.js` — baseSrc lookup ~L1672
7. `useGardenState.js` — DECOR_VARIANTS, PLANT_VARIANTS explicit src fields
8. Validator script — switch to .webp + fix key-as-filename blind spot

---

## Dev Setup
```
cd projects/garden-planner/app && npm run dev
```
- **Dev:** http://localhost:5200 (pinned - never floats)
- **Live:** https://app.gardenmapper.ca (Vercel, auto-deploys from GitHub main ~15s)
- **GitHub:** https://github.com/Keyholestudio/garden-mapper
- **Reference prototype:** `prototype/index-v8.html`
- **Garden Organizer doc:** `1F3mA5UZw1qo2wxd3pqMuSvyph3L4biChiJ18kbhRf5Q`

## ✅ Dev / Test / Deploy Workflow

| Step | Where | How |
|------|-------|-----|
| Write + hot-reload | **5200** (dev) | Computer writes code, changes appear instantly in browser |
| Test under load / prod build | **5201** (preview) | Say **"prepare 5201"** → Computer runs build + starts preview server |
| Approve a feature | git commit | Say **"I approve the feature"** → Computer commits to git (checkpoint) |
| Push to production | Vercel deploy | Say **"push to live"** or **"deploy"** → Computer pushes to GitHub → app.gardenmapper.ca live in ~15s |

**Trigger phrases (unambiguous):**
- `"prepare 5201"` → build dist + start preview at localhost:5201
- `"I approve the feature"` → commit current work to git, nothing else
- `"push to live"` / `"deploy"` → git push to GitHub → Vercel auto-deploys
- `"back to 5200"` / `"dev mode"` → ensure dev server is running at localhost:5200
- `"upload to my mobile"` / `"my phone is connected"` / `"deploy to mobile"` / any USB deploy phrase → **run `deploy-android.bat` AND push to live (web + mobile together)**

**Rules:**
- Computer always states what action it's about to take before doing it (build? commit? deploy?)
- "I approve" alone = feature sign-off only, NOT a deploy trigger
- dist/ is generated output — Computer never edits it directly, never treats it as source
- **Mobile deploy = BOTH** — any request to deploy to phone always includes a `git push` (web) + `deploy-android.bat` (phone). Never one without the other unless Rob explicitly says web-only or phone-only.
- Future staging option: Vercel preview branch (separate URL, cloud-hosted) — set up closer to launch

## Dream Garden Update Workflow
1. Design at localhost:5200 - full canvas access, save works, no sandbox restriction
2. Say **"update the Dream Garden to the website"** - I pull JSON, validate, bump `_dreamVersion`, write to `src/data/dreamGarden.json`, commit + push
3. Web live at https://app.gardenmapper.ca in ~15s (auto-deploy)
4. Android: connect USB → double-click **Deploy Garden Mapper (Android)** shortcut on desktop

**Overwrite protection (built in):** If local Dream Garden has more plants/structs than the repo version, `fetchDreamGardenUpdate()` skips the remote update automatically. Your edits are safe even if a deploy happens mid-session. Always say the trigger phrase to publish when ready.

**Rules:**
- localhost:5200 is the master - design here, publish after
- Users see read-only Dream Garden (sandbox-restricted, no saves)
- Never edit `dreamGarden.json` directly - always use the trigger phrase
- After publishing: test on local:5200 AND mobile before calling done

---

## Android Deploy
**One-click:** `app/deploy-android.bat` - builds web, syncs Capacitor, builds APK, installs via adb.
**Requirements:** Phone connected via USB with USB Debugging enabled (Developer Options).
**Manual steps:**
1. Enable Developer Options: Settings → About Phone → tap Build Number 7×
2. Enable USB Debugging in Developer Options
3. Connect USB → tap Allow on phone → run `deploy-android.bat`
**APK location:** `app/android/app/build/outputs/apk/debug/app-debug.apk`
**JAVA_HOME:** `C:\Program Files\Android\Android Studio\jbr`
**Android SDK:** `C:\Users\RG\AppData\Local\Android\Sdk`
**adb:** `C:\Users\RG\AppData\Local\Android\Sdk\platform-tools\adb.exe`
**Note:** USB only needed for install. App runs standalone on device after.

---

## 🚀 Production Launch Checklist (added 2026-11-16)

> Sequential. Do NOT skip steps. L114 stays in effect until Step 5 is complete.
> Goal: Push the cleanest, most up-to-date build to Google Play Production.

---

### STAGE 1 — Sticker Catalog Cleanup (prerequisite for everything else)

**✅ STAGE 1 COMPLETE (2026-12-06)**
- **1a.** 0 MISSING sticker errors confirmed by validator run.
- **1b.** 55 "orphan" warnings are a validator blind spot — `useGardenState.js` PLANT_VARIANTS/DECOR_VARIANTS reference stickers via `src:` but validator doesn't scan that file. All flagged files are actively used as colour-picker variants. 3 genuinely inert files (`Logo.png`, old `hydrangea.png`, old `fountain.png`) — safe to delete, low priority.
- **1c.** All sticker regens approved and committed (2026-11-19). 714 WebPs on disk.
- **Validator gap (TODO low priority):** Update `validate-tray.ps1` to also scan `useGardenState.js` DECOR_VARIANTS and PLANT_VARIANTS `src:` fields to eliminate false orphan warnings.

---

### STAGE 2 — WebP Migration (L114 deploy, coordinated)

> ⚠️ This is the highest-risk step. Vercel deploy + new AAB must ship together.

**2a. Pre-work (safe to do now)**
- 748 WebPs already converted at Q85 → `C:\Users\RG\webp-stickers\output\`
- 62 regen replacements in `output\replacement\` — copy these over the matching files in `output\` first
- Run a final visual spot-check on a sample from each category

**2b. Update the 8 code locations (L112)**
1. `usePlantCatalog.js` — all `src:` fields: `.png` → `.webp`
2. `pack-*.js` (41 files) — explicit `src:` fields: `.png` → `.webp`
3. `GardenEditor.jsx` — `getSrc` fallback: `` `/stickers/${p.key}.png` `` → `.webp`
4. `cdnUtils.js` — check `stickerSrc()` for hardcoded `.png`
5. `toolMenuData.jsx` — decor/tool icon `src` paths
6. `useSaveLoad.js` — `baseSrc` lookup at line ~1672
7. `useGardenState.js` — `DECOR_VARIANTS`, `PLANT_VARIANTS` explicit `src` fields
8. Android APK rebuilds automatically via `deploy-android.bat`

**2c. Replace PNGs with WebPs**
- Copy `C:\Users\RG\webp-stickers\output\*.webp` → `app/public/stickers/`
- Delete all `.png` files from `app/public/stickers/`
- Run validator → 0 errors (now checking for `.webp` files)

**2d. Build and test locally**
- `npm run build` → check for errors
- `npm run preview` at localhost:5201 — test plant tray, place stickers, save/load
- Test on Android via USB: `deploy-android.bat` → verify stickers load on device

**2e. Coordinated deploy**
- Push to GitHub (Vercel auto-deploys web)
- Build and upload new signed AAB to Play Console → Internal Testing track
- Verify on web + device before marking done

---

### STAGE 3 — Feature Parity (web changes → mobile)

> All web changes from Oct–Nov 2026 that haven't been in a mobile build yet.

**3a. Audit web-only changes since last AAB**
- Struct multiselect (lasso, dblclick, long-press) — `6f93ec3`
- Music resumes from position on tab return — `43bdbdd`
- Roof strip texture system — `626019b`
- Building border removed, group merge overhaul
- ✅ Rock border mobile drag (fixed — confirmed by Rob 2026-12-06)
- SFX clips (source from freesound.org/mixkit.co — pending)
- Strip sound controls from MoreModal (now in profile dropdown — redundant section)
- Garden rename (pencil icon in My Gardens)

**3b. Decide what ships in this build**
- Rock border drag on mobile: fix or hold? (marked HIGH priority, still jumpy)
- SFX: source clips first, then wire — or ship without and add in next build?
- Garden rename: low risk, include
- Strip MoreModal sound section: low risk, include

**3c. Test on device (USB)**
- All new features verified on Android before AAB upload

---

### STAGE 4 — Play Store Production Application

> Per Google's requirements (personal accounts post Nov 13 2023):
> ✅ Closed testing track published
> ✅ 12+ testers opted in continuously for 14+ days
> → Ready to apply

**4a. Apply for Production access**
- Play Console → Dashboard → Apply for Production
- Answer Google's questions about app design, testing process, production readiness
- Typical review time: 7 days (can vary)

**4b. During review**
- Supabase: free tier is fine for launch (Pro NOT required — login appearance was a Google Play Branding issue, resolved 2026-12-02). Monitor for auto-pause if traffic spikes post-launch.
- Privacy policy: confirm gardenmapper.ca/store-policy is live and current
- If enabling Vercel Analytics: update store-policy to disclose it first

**4c. On approval**
- Create Production release in Play Console
- Upload the latest signed AAB (from Stage 2 or Stage 3)
- Set rollout percentage (start at 20% → watch for crashes → increase)
- Monitor Play Console for ANRs/crashes in first 48h

---

### STAGE 5 — Internal Testing Fast-Track (ongoing)

> You're right: once approved for Production, future builds don't need 14-day closed testing.
> Internal Testing → Production is a direct path with no waiting period.

- For every future release: build AAB → upload to Internal Testing (immediate) → promote to Production when ready
- Closed Testing is only required for the initial Production access unlock (which is now done)
- Keep at least 2-3 internal testers active so you can verify before each Production push

---

### Current Blockers Summary

| # | Blocker | Blocks | Status |
|---|---------|--------|--------|
| 1 | 39 missing PNGs (approve regens) | Stage 1, validator clean | ✅ DONE |
| 2 | 250 orphan PNGs (audit + clean) | Validator clean, clean deploy | ✅ DONE (validator blind spot — not real orphans) |
| 3 | WebP code changes (8 files) | Stage 2 deploy | ✅ DONE (2026-11-19) |
| 4 | Rock border mobile drag (jumpy) | Stage 3 quality gate | ✅ DONE |
| 5 | SFX clips not sourced | Stage 3 (optional for this build) | 🔴 Still pending |
| 6 | Supabase Pro upgrade | Stage 4 (before launch) | ✅ N/A — Google Play Branding fixed the login appearance. Supabase free tier sufficient until launch. |

---

## Phase Status

| Phase | Status |
|-------|--------|
| Phase 1-6 | ✅ Complete (canvas, plants, draw tools, select/edit, save/load, seasons) |
| Phase 7 - Mobile & App Readiness | ✅ Complete |
| Capacitor.js - Android/iOS wrapper | 🔴 Next |
| V1 Backend - Supabase + Google/Apple auth | 🔲 After Capacitor |
| Phase 8 - Textures & Visual Polish | 🔲 Planned |

---

## Architecture - Key Components

| Component | Role |
|-----------|------|
| `GardenEditor.jsx` | Top-level shell, owns all state |
| `RightPanel.jsx` | Desktop/tablet: properties + tool menu |
| `MobileSheet.jsx` | Mobile: bottom sheet with plant grid + tools |
| `toolMenuData.jsx` | Shared tool menu data + ToolMenu component |
| `LogoBar.jsx` | Top bar; mobile: season cycle (left) + profile (right) |
| `BottomBar.jsx` | Season slider (desktop/tablet floating pill) |
| `GardenCanvas.jsx` | Konva stage, grid, pan/zoom, touch, drag-drop target |
| `useSaveLoad.js` | Versioned save/load, backup slot, migration |
| `useDreamGarden.js` | Baked-in seed + silent background fetch from GitHub |

## Layout by Breakpoint

| Breakpoint | Layout |
|---|---|
| Mobile (< 600px) | Full canvas + MobileSheet bottom sheet |
| Tablet / Desktop (≥ 600px) | Left plant tray + canvas + right panel + floating season slider |

## Save System (v2)
- Schema v2, backup slot (`gardenData_backup`), migration on load
- Dream Garden always at index 0, protected from deletion, `_isDreamGarden: true`
- Free tier = 1 user garden (Dream Garden excluded from count)

---

## Open Items

### 🔴 Pre-Launch (Business/Legal)
- **[TODO] Incorporate in Quebec** — Liability protection before accepting real revenue. Numbered company ~$300. Keeps personal assets separate. Not a blocker for soft launch but do before any marketing push. Federal incorporation is an alternative (national presence, no provincial strings) — worth 1hr with a Quebec lawyer to decide.
- **[TODO] French ToS + Privacy Policy** — Translate both documents to French. Required under Bill 96 (s.55) for contracts of adhesion served to Quebec users. Wix has multilingual built-in — use that for Privacy Policy. Save French ToS alongside English draft in `tmp/`. Trigger: before any Quebec-targeted marketing.

### 🔲 Deferred — Quebec French Marketing Prep
- **[TODO - deferred until Quebec marketing begins]** French in-app UI, French Wix website pages, French ad creative. Only relevant when actively marketing to French-speaking Quebec users. Good-faith clause already in ToS covers the interim period. Don't start this until Rob decides to go local.

### 🔴 Immediate
- **[✅ DONE - 2026-12-03] Buildings black fill on Android** — `addRectStruct` now uses neutral placeholder fill for `#TX:` tokens. `preloadAllTextures()` on mount puts all textures in RAM before first placement. Commits `1908496`, `6885d9f`.
- **[✅ DONE - 2026-12-03] Paths: Disconnect showing / Edit Points missing / width slider stuck** — All 3 root-caused to `applyPathTexture` wrapping Line in `ptxg_` Group. MobileSheet disconnect guard `!isPath` added; Edit Points changed to `(isLine || isPath)`; `useDrawTools` re-selects with Group after placement. Commit `1908496`.

- **[✅ DONE - 2026-12-08] Set up Resend as Supabase SMTP provider** — Fixes magic link / OTP emails not delivering (Supabase free tier cap is 2 emails/hour). Resend free tier: 3,000/month, 100/day — sufficient for launch volume. Steps: (1) Create free account at resend.com, (2) Verify gardenmapper.ca domain in Resend, (3) Generate API key, (4) Enter SMTP credentials in Supabase Dashboard → Authentication → SMTP Settings, (5) Disable open tracking for auth emails, (6) Add one line to privacy policy: "Authentication emails are delivered by Resend (Plus Five Five, Inc., USA)." (7) Test magic link end-to-end. No code changes required.

- **[TODO - cleanup] Remove debug `console.warn` / `onerror` from `applyRoofStripTexture` in `drawUtils.js`** — added for diagnosis, not needed now that fix is confirmed.

- **[✅ DONE - 2026-12-08] PDF export quality note on Android** — Note now shows in ExportModal on native only. Commit `1265b8a`.

- **[✅ DONE - QA M-01] Bed dimension validation** — Fixed 2026-12-01. Inline red error on all 5 dimension input locations (RightPanel, MobileSheet, SetupOverlay, GardenSwitcher). Commit `54304eb`.
- **[✅ DONE - QA M-02] Google sign-in shows Supabase URL** — Fixed 2026-12-02. Root cause: Google branding not verified. Fix: verified gardenmapper.ca ownership via Google Search Console + GoDaddy DNS TXT record → submitted branding verification in Google Cloud Console. Logo + "Garden Mapper" now display correctly on sign-in screen. Supabase Pro / custom domain NOT required for this.
- **[✅ DONE - QA M-04] Back button + Menu collapse from expanded plant tray** — Fixed and confirmed by Rob 2026-12-06.
- **[✅ DONE - QA S-01] Mobile drawing hints** — `useDrawTools.js` now receives `isMobile`; gate hint suppressed; path/fence/border hints use double-tap language on mobile. MobileSheet insert text updated. Commit `9660b28`.
- **[✅ DONE - QA M-05] Privacy Policy renders raw Markdown** — Fixed and confirmed by Rob 2026-12-06.
- **[✅ DONE - QA M-06] Landscape overlap** — Fixed 2026-12-01. `isLandscapeMobile` detection in `useBreakpoint.js`. Season slider hidden, tappable season button shown top-left, promo banner hidden via CSS media query. Commit `aa64ac2`.
- **[TODO - pre-launch] Privacy Policy — confirm Google Play data disclosure** — Google Play exposes to us as developer: purchase tokens, order IDs, country code, product ID. No billing name or email. Already covered correctly in the third-party table as "purchase receipt and transaction ID only." Confirm this is still accurate when Play Billing goes live and no additional fields are exposed via RevenueCat webhook or Play Developer API.

- **[TODO - pre-launch] Privacy Policy — confirm Vercel log access disclosure** — Vercel server logs (IP address, URL path, timestamp) are accessible in the Vercel dashboard. Already disclosed in the third-party table: "Server access logs including IP addresses (Vercel-only, we do not access these)." Confirm this is accurate — if we ever use Vercel Log Drains or actively review access logs, update wording to reflect that we do access them.

- **[TODO - pre-launch] Update Privacy Policy — data disclosure** — Add explicit disclosure that through Supabase (auth/storage) and Stripe (payments), we collect/have access to: user email address, billing name, and contact details. Specify these are stored securely and not shared with third parties beyond what's required for service delivery. Update gardenmapper.ca/store-policy before launch.

- **[TODO - pre-launch] Business + Tax Registration sequence** — Must complete in order before Stripe can go live:
  1. ✅ PO box (Canada Post, St-Bruno) — DONE 2026-12-17
  2. Register business — NEQ (sole proprietor, REQ ~$35) or INC (corporation, ~$500–1,500). Leaning INC.
  3. Register for GST/HST — CRA Business Registration Online (BRO), free. Get 9-digit Business Number.
  4. Register for QST — Revenu Québec online, free. Required for Quebec-based digital goods sellers.
  5. Enter GST + QST registration numbers in Stripe Tax → enable automatic tax calculation.
  6. ⚠️ Do NOT enable tax collection in Stripe before registration numbers are obtained — collecting tax without authority to remit is a compliance violation.

- **[TODO - pre-launch] Evaluate Stripe Managed Payments** — Stripe offers a 3.5% add-on that handles: tax compliance in 80+ countries, fraud prevention, dispute management, and customer support. Key question: do we need international tax compliance at launch? If selling to US/CA/EU users, there are sales tax / GST / VAT obligations depending on revenue thresholds. Managed Payments auto-calculates and remits these — otherwise it's manual or requires a separate service (e.g. TaxJar). Docs: https://docs.stripe.com/payments/managed-payments. Decide before activating live mode — easier to enable at setup than to add later. Tradeoff: 3.5% per transaction vs. manual tax compliance overhead.

- **[TODO - pre-launch] Activate Stripe live mode** — Currently in sandbox/test mode only. Steps: (1) Complete Stripe account activation (business details, banking info, identity verification), (2) Switch app to use live Stripe publishable + secret keys (update Supabase edge function env vars + any frontend key references), (3) Recreate the product/price in live mode (test mode products don't carry over), (4) Test a real $1 charge end-to-end before launch. Requires PO box + bank account to be set up first.

- **[TODO - pre-launch] Increase pricing to $30 one-time license** — Update in 4 places: (1) **Stripe** — update the product price in the Stripe dashboard (live mode), (2) **Google Play Console** — update the in-app product price under Monetize → Products → In-app products or Subscriptions, (3) **Supabase** — check if price is hardcoded anywhere in the DB or edge functions, (4) **App/website UI** — update any hardcoded price text in SubscribeModal, pricing display, gardenmapper.ca website copy. Confirm all 4 are consistent before launch.

- **[TODO - pre-launch] Transfer Google Cloud project ownership to `garden.mapper.app@gmail.com`** — This makes it available as the user support email in Google Auth Platform branding. Steps: IAM & Admin → IAM → change `garden.mapper.app@gmail.com` from Viewer to Owner → demote `k3yh0l35tud10@gmail.com` to Editor. Then update support email in Branding page. Users will see `garden.mapper.app@gmail.com` as the contact.
- **[✅ DONE] Google Auth Platform branding verification** — Verified 2026-12-02 via Google Search Console + GoDaddy DNS TXT record. gardenmapper.ca confirmed as owned domain.
- **[TODO - low priority] Investigate Google Search Console** — Domain now verified via GSC. Explore how it can be useful: search traffic, indexing status, page performance, SEO insights for gardenmapper.ca. Could be valuable for tracking organic discovery of the app.
- **[TODO - pre-launch] Google Play Trader Status** — Must declare trader status before Feb 27 deadline. Requires: (1) Register a business name, (2) Get a PO box for public address, (3) Return to Play Console → Advanced Settings → Trader Status → select "This is a trader account" and enter business details. Business name + address will be publicly visible to EU/UK users only.
- **[TODO - January 2027] Rent a PO box** — Canada Post, 50 Chemin de la Rabastalière Ouest, St-Bruno-de-Montarville (Succ Bureau-Chef). Small box sufficient — just needs to be a legal mailing address for Trader Status. Hours: Mon–Fri 9am–5pm. Check availability online (J3V postal code) or call 1-800-267-1177. ~$100–130/yr. Required before Feb 27 Trader Status deadline.

- **[TODO] Better background removal tool** - current pipeline (chroma key) struggles with ombre/gradient Gemini backgrounds. Investigate `rembg` (AI-based, local) or Remove.bg API for Rob-provided images with complex backgrounds.
- **[TODO] Full sticker catalog audit** — fine-tooth comb of all images in `app/public/stickers/`. Process: (1) run validator to get 0-error baseline, (2) for each plant in the tray, grep catalog + packs to confirm exactly ONE entry exists, (3) cross-check that the PNG on disk matches what the catalog references (not a stale June version when Sept regen exists), (4) check for core catalog entries that have a newer pack equivalent and remove the duplicate via L119, (5) check `stickers/generated/pending/` for approved regens not yet deployed. This is the same process used 2026-11-16 but applied systematically to all plants, not just the ones Rob noticed.
- **[TODO] Validator blind spot: key-as-filename pack entries** — 	ools/validate-tray.ps1 only checks explicit src: fields. Pack entries without src: (key-as-filename convention) show as false orphan warnings. Fix: update validator to also check <key>.png for entries missing src:. Option B (longer): add explicit src: to all such pack entries. Do Option A first. See session notes 2026-11-16.
- **[TODO] Enable Vercel Analytics** - one toggle in Vercel dashboard (Project → Analytics → Enable). Free on hobby plan. Gives country-level web traffic passively. **Privacy policy impact:** must disclose that anonymous usage data (page views, country, referrer) is collected via Vercel Analytics and processed by Vercel Inc. No IP addresses stored. Add a bullet to the Analytics/Tracking section of gardenmapper.ca/store-policy before enabling. Low effort - Vercel provides standard disclosure language. Do this before or same session as enabling the toggle.

- **[DONE] Lotus** - Rob provided image (cyan BG), processed + committed. Live on web. Android deploy pending USB.
- **[DONE] water-mint PNG** - generated + committed. Live on web. Commit: `fc01fba`.
- **[MISSING] water-iris PNG** - registered in pack-aquatics but no sticker generated yet.
- **[PENDING] Strawberry tree + Eucalyptus** - raws sent to Rob for manual generation.
- **[DONE] CDN delivery for Android** - stickers load from Vercel, APK is 28 MB. Commits: 728d03d, 3b3382f.
- **[DONE] Signed AAB** - generated 2026-10-06 via Android Studio. Ready to upload to Play Console.
- **[DONE] Play Store Internal Testing** — signed AAB (36.7MB) uploaded, Internal Testing track live ✅. Testers added. Opt-in link working after ~1hr propagation. 2026-10-29.
- **[NEXT] Play Store Closed Testing** — set up closed test track, add 12 testers, run 14 continuous days. Required before production (accounts post Nov 13 2023). Can reuse internal testers. No minimum for internal testing itself.
- **[DONE] Store listing text** - short + full description submitted 2026-10-08.
- **[DONE] Greenhouses decor** - 6 variants live. `decor_greenhouse-*`. Wired in all 4 files.
- **[DONE] Beehives decor** - 2 variants live. `decor_beehive-*`. Wired in all 4 files.
- **[DONE] Benches decor** - 3 variants live (wood default, stone, iron). Added 2026-10-17.
- **[DONE] Sheds decor** - 3 variants live (weathered default, cedar, pine). Added 2026-10-17.
- **[DONE] Wheelbarrows decor** - 2 variants live (side default, front). Added 2026-10-17.
- **[DONE] Gnomes decor** - 2 variants live (classic red-hat default, green-hat female). Added 2026-10-17.
- **[DONE] Sundial decor** - 1 variant live (stone). Added 2026-10-17.
- **[DONE] Compost Bins decor** - 2 variants live (wood default, plastic green). Added 2026-10-17.
- **[DONE] Lights decor** - 3 variants live (solar stake default, Victorian lantern, stone lantern). Added 2026-10-17.
- **[DONE] Rock Borders tool icon** - custom PNG icon wired into Fences → Rock Borders group header. Commit `fbf6d64`. 2026-10-19.
- **[DONE] Trellis decor category** - 3 variants (Wooden Trellis default, Wooden Lattice, Metal Trellis). Commit `7f2c56d`. 2026-10-20.
- **[DONE] Tools category** - renamed from Wheelbarrows (keys/filenames untouched). Shovel added as first tool sticker. Commit `0fd4ec3`. 2026-10-20.
- **[DONE] Tree Trunks plant pack** - new pack, 1 tray entry (Oak default), 4 colour picker variants (Dead, Birch, Cherry, Cedar). Commit `dfafca4`. 2026-10-20.
- **[DONE] 7 Tool stickers** - Shovel (replaced), Trowel, Watering Can, Garden Fork, Rake, Hose, Garden Hoe. Flood-fill shadow removal added to pipeline permanently. Commits: `f1e9a62`, `b9ff45b`. 2026-10-21.
- **[DONE] False Sunflower** - `flower-daisy_false-sunflower_L`. pack-flowers-perennials. Commit `b9c0129`. 2026-10-21.
- **[DONE] Pool Railing sticker** - `decor_pool-railing_M`. Water menu. Commit `2b1b007`. 2026-10-21.
- **[DONE] Rock border stone picker** - 8 options: 4 natural, 2 stepping, Mixed Natural, Mixed Sandstone. Grey River Stone default. Commits `051dc91`, `4706d88`. 2026-10-21.
- **[DONE] Rock border spacing control** - ◀ ↻ ▶ buttons, step 0.1, range -1.5→0.25, persisted per border. Commit `4706d88`. 2026-10-21.
- **[NEXT] Decor category icon** - Rob will share an image next session. Process + wire into toolMenuData.jsx using `0d` workflow in DECOR-PROMPT-GUIDE.md.
- **[TODO] Decor gaps (pending images from Rob):**
  - 🔴 Raised bed (wood) - essential for veggie planners
  - 🔴 Pergola / arbour - major structural focal point
  - 🟡 Cold frame
  - 🟡 Half barrel / large urn planter
  - 🔲 Solar stake lights / lantern (more variants)
  - 🔲 Trellis arch / tunnel
  - 🔲 Rain barrel
  - 🔲 Hammock
  - _(Bird bath covered by Fountain)_
- **[TODO] Better background removal tool** - current chroma key pipeline can't handle ombre/gradient Gemini backgrounds without clipping art. Investigate `rembg` (AI-based, local pip install).
- **[TODO] Yarrow Pink Cassis PLANT_VARIANTS** — colour picker not yet wired. Use L109 checklist before editing useGardenState.js.
- **[DONE] Transparent plants becoming visible when clicked** — stale `currentSeason` closure in `applySeasonOpacity`. Fixed via `currentSeasonRef`. Commit `495efea`. 2026-10-22.
- **[DONE] Pool Railing** — moved into Pools group; placement + highlight fixed via water-mode decor pattern (same as gate). Commits `43599f0`, `cc4e80d`. 2026-10-22.
- **[DONE] Pergola stickers** — 3 variants (Corner, Cedar, White) added to Gazebos colour group, subtitle "Pergola". Commit `a37c458`. 2026-10-22.
- **[DONE] Option A startup flow** - new users see SetupOverlay until garden created; Dream Garden hidden as Coming Soon. Commits `eee3441`, `a0e89aa`. 2026-10-28.
- **[DONE] Lasso select tool** - activate from multiselect panel, drag to select plants. Desktop + mobile touch. Commits `e0d052b`, `cd27848`. 2026-10-28.
- **[DONE] Multiselect stability fixes** - pan/pinch don't close panel; non-selected plants can't be dragged; double-click/tap exits; single-click plant panel restored. Commits `db08cfc`–`3003eb7`. 2026-10-28.
- **[DONE] Splash screen** - web overlay (2s hold, 1.2s fade, `splash-web.jpg`) + Android native splash (`splash-mobile.jpg`, `CENTER_INSIDE`, `#B2D798` launch bg). Commits `85707cb`–`6499085`. 2026-10-28.
- **[DONE] Load priority** - garden-first queue, full PLANT_CATALOG_TRAY coverage, search priority, 1-year cache headers. All commits live. ✅
- **[NEXT] WebP sticker compression** - 237MB → ~38MB, 83% reduction. Q85 quality confirmed by Rob. Migration map in LESSONS.md L112. Script ready in `stickers-test/`. Resume: `resume WebP sticker compression`
  - ⚠️ **HOLD — do not start without Rob's explicit go-ahead.** This task renames every sticker `.png` → `.webp`. The Vercel deploy AND a new AAB upload must ship together or Android users lose all stickers. See L114 for full safety rules.
- **[DONE] Music expanded to 12 tracks** — 5 new tracks added (track-08 through track-12). Shuffle on by default. First-launch plays Dream of a Garden Reprise; returning users start random. `audio_launched` localStorage flag controls first-launch detection. Commits `f88dcae`, `b4bfc86`, `47d3a62`.
- **[DONE] Audio system** - `useAudio.js` hook live. Web Audio API, zero deps. Music playing, next/prev/shuffle working. Controls in profile dropdown. See L115. Commits `c6c74e5`. Live on web ✅
  - 7 tracks loaded in `public/sounds/music/free/` (128kbps MP3, ~16.8MB total). CDN-delivered (Vercel), WebView cache on Android.
  - SFX registered in hook but MP3 files not yet sourced (silent fail)
  - Premium music slot ready (`PLAYLIST_PREMIUM` array, gated by `isSubscribed`)
  - **[DONE] Splash extended to 3s hold + 1.2s fade** — music overlaps exit. Commit `ee7f1ea`. Live ✅
  - **[DONE] Page Visibility pause/resume** — music pauses when tab hidden, resumes on return. `wasPlayingRef` respects manual pause. Commit `de5cd19`. Live ✅
  - **[NEXT] Source SFX clips** - need MP3s for: plant-place, plant-remove, plant-select, decor-place, ui-click, save, season-change. Free libraries: freesound.org, mixkit.co
  - **[NEXT] Strip sound controls from MoreModal** - now lives in profile dropdown, MoreModal section is redundant
- **[DONE] Path colour picker** — Clay Brick, Grey Brick, Warm/Cedar/Dark Woodchip, Straw added. Red brick, flagstone, stepping stones, 3 flat colours removed.
- **[DEFERRED] Woodchip/Straw textures** — current placeholders clash with PvZ cartoon style. Need regeneration with dark outlines, flat colours, magenta BG. Prompts in DECOR-PROMPT-GUIDE.md Section 6.
- **[DONE] Path snap bug** — colour change no longer snaps moved path back to origin. Fixed in drawUtils.js (`99ec269`).
- **[DONE] Bed colour picker** — removed Dark Soil, Red Mulch, Cedar Mulch, Hay. Brown Soil + 6 flat colours remain.
- **[DONE] Roof strip texture system** — new repeating pattern mode for buildings. Tiles L-R or T-B (Rotate button). Edges locked to bounding box. Live resize refreshes tile. 3 textures: Terracotta Roof, Grey Shingles, Cedar Shingles. See L117.
- **[DONE] Building border removed** — all building rects now borderless.
- **[DONE] Building group merge overhaul** — textures preserved on merge, drag stays locked, save/load works. See session log 2026-11-06.
- **[DONE] Struct multiselect** — lasso, dblclick, mobile long-press now selects fences/beds/pools/paths/buildings. Multi-move + multi-delete work for structs. Commit `6f93ec3`.
- **[DONE] Music resume from position** — tab switch no longer restarts track from beginning. Commit `43bdbdd`.
- **[DONE] stickers-test/ gitignored** — removed from deploys, saves ~3 MB/build. Commit `f8cc93f`.
- **[DONE] Vercel Pro** — upgraded 2026-11-06. Was hitting 10 GB free tier storage cap (11.53 GB used).
- **[FUTURE ⭐] Grouped building resize** — resizing a building group while keeping shared edges locked is not solved. Requires custom transform interception. For now: disconnect → resize → rejoin.
  - **[DEFER] Music pack upsell UI** - premium track gate is wired, upsell UI comes later
- **[NEXT] Garden rename** - pencil icon in My Gardens, updates name in localStorage + cloud sync. Medium effort, low risk.
- **[DEFER] Resize canvas** - modal approach to change garden w/h. After launch.
- **[HIGH] Forward/Back ripple on touching plants** - TOUCH_PAD changed to -1 (require genuine overlap) but ripple still exists. z-index swap approach in place. Root cause not yet isolated — needs fresh investigation. Resume: read handleLayerMove in GardenEditor.jsx.
- **[HIGH] Rock border drag on mobile - border doesn't follow finger** - Jumps to new location on release instead of smooth drag. Root issue: coordinate system for rock border Group children vs fence Line is not reconciled. Last commit (`1926d59`) changed to local-coord model (like fence) but still not smooth. Next session: read fence dragmove code, match rock border exactly to it. Do NOT mix Model A (world coords, normalize on dragend) and Model B (local coords, group accumulates).
- **[HIGH] L061 in LESSONS.md is stale** - reflects old Model A. Update once coordinate model is settled next session.
- **Rock border colour variants** - brown, white, sandstone PNGs needed. Colour picker in panel wired but all variants use grey sticker for now. Generate next session.
- **Stepping stone path** - same Group architecture, different preset (stoneSize: 48, overlap: -0.40). Add to Fences menu under Rock Borders.
- **Picket fence** - same system, bottom-edge anchor calc different from centre-anchor stones.
- **Android APK rebuild** - all rock border fixes need USB deploy.

- **[HIGH] Texture opacity not applying on live/cached site** - 10% opacity set in `drawUtils.js` but not rendering correctly on mobile. Suspected cache issue.
- **[HIGH] Merging textured beds goes black** - `tryMergeRects` uses `d.colour + 'CC'` where colour is `#TX:soil-brown` - not valid CSS. Fix: exclude texture beds from merge or apply texture to each child rect.
- **Android APK rebuild** - all rock border + bundle fixes need USB deploy.
- **Dream Garden resize** - Pull current JSON from local:5200, update w/h, re-lock. Do as part of next Dream Garden update trigger.

### 🟡 In Progress
- **Sticker count:** 684 built + live. 0 orphans. All registered.
- **Pack system:** 41 packs total. ALL_PACK_ENTRIES static merge in index.js. PLANT_CATALOG_TRAY covers all 684. Search works on web + Android. See L093, L094, WORKFLOWS.md Workflow 13.
- **Next batch:** Batch 5 dual-tab (`--tab 0 / --tab 1`). Remaining: more wildflowers, aquatics regens, architectural. water-mint needs generating.
- **Wildflowers:** Field poppy + California poppy decision pending (Option A vs B).
- **Colour variant rollout** - plan in `COLOUR-VARIANTS.md`. Chunk 1 next: Ornamental Cherry + Magnolia.
- **In-app icon updates** - bed icons, printer icon etc (from Garden Organizer doc)
- **Gift cards** - $13/yr, $25/2yr purchasable gift cards (from Garden Organizer doc)
- **RevenueCat Pub/Sub API** - GCP service account needs Pub/Sub permissions (from Garden Organizer doc)

### 🟡 Play Store Submission (in progress)
**All declarations complete.** Remaining tasks:
- ✅ Privacy policy URL - gardenmapper.ca/store-policy live, submitted to Play Console
- ✅ Government apps, Financial features, Health, Sign-in details, Ads, Content rating, Target audience, Data safety, Advertising ID, External marketing, App category (House & Home) + contact details
- **Store listing** ✅ DONE - screenshots, feature graphic (1024×500), icon (512×512), short desc, full desc — all uploaded to Play Console.
- **Release build** - signed AAB required (not debug APK)
- **Closed test** - ≥12 testers, ≥14 days → then apply for production
- **More modal** ✅ - `MoreModal.jsx` live. Privacy Policy + Delete Account + Visit site. Satisfies Google Play in-app requirements.
- **AccountModal** ✅ - legal links updated (Privacy Policy + Delete Account, correct URLs)

### 🔲 Low Priority
- **[TODO] Plant request workflow** — Build end-to-end workflow for "Want us to add a plant on Garden Mapper?" form responses:
  1. Receive new form submission (monitor `garden.mapper.app@gmail.com` or form notifications)
  2. Generate sticker from plant name/description
  3. Get Rob's approval on the generated sticker
  4. Add to app + deploy to Vercel
  5. If user included their email in the form, send them a note that their plant was added
  - Form ID: `1acUeT_CJ3ZSmzEI4Y0j2q4tWtampGlRS94Recx7BdS8` (shared with garden.mapper.app@gmail.com as editor)

### 🔲 Low Priority / Not Urgent
- **[TODO] CIPO trademark registration** — Register "Garden Mapper" with the Canadian Intellectual Property Office. Not urgent but cheap insurance once launched. There is a UK indie developer using the same name for a related (but different) product — registration gives standing if a conflict ever arises. See ToS notes from 2026-12-03.

### 🔲 Post-Launch TODOs
- **[POST-LAUNCH] Customer garden support tool** — Build a read-only internal view of a user's garden JSON. Workflow: (1) user emails garden.mapper.app@gmail.com with issue, (2) confirm their email, (3) look up user_id in Supabase Auth, (4) pull their `garden_json` from the gardens table, (5) open it in a read-only viewer (could be a local dev build with save/write disabled, or a dedicated internal admin page). **Critical rule: never modify or overwrite a user's cloud garden during a support session.** Options to build: (a) simple local HTML viewer that accepts a pasted JSON, (b) internal admin route in the app gated behind a developer flag. Add before significant user base grows.

- **[POST-LAUNCH] Smarter garden backup versioning** — Currently users have 3 backup slots that cycle on every save. Problem: a user who moves 3 plants gets 3 backups from the last 30 seconds — useless if they need to recover from yesterday. Proposed approach: replace rolling 3-slot backup with **time-spaced backups**: Slot 1 = last save, Slot 2 = last save from >1 hour ago, Slot 3 = last save from >24 hours ago. This way users always have a recent, medium, and older restore point, and rapid saves don't flush all history. Implementation: on each save, check timestamp of Slot 2 — only overwrite if current save is >1hr newer; same logic for Slot 3 with 24hr threshold. Slot 1 always gets the latest. Consider post-launch v2 feature.
- **[POST-LAUNCH — early Jan 2027] R8/ProGuard obfuscation fix** — DEX obfuscation currently at 4% (Play Store threshold: 25%). Fix: enable `minifyEnabled true` + `shrinkResources true` in `android/app/build.gradle` release block, add Capacitor ProGuard keep rules to `proguard-rules.pro`, smoke test full app (sign in, plant placement, Stripe, PDF export, auth), upload as v1.4 (versionCode 5). Deadline: Feb 2027.
- **[POST-LAUNCH — early Jan 2027] Edge-to-edge Android 15 fix** — Android 15 (SDK 35) forces edge-to-edge by default; system bars can overlap UI. Fix: add `EdgeToEdge.enable(this)` in `MainActivity.java` + verify logo bar / bottom sheet / modals aren't clipped by status/nav bars on Android 15 devices. Ship in same build as R8 fix.
- **[POST-LAUNCH] Free user cloud storage accumulation** — Non-Pro users who sign in get their gardens synced to Supabase but can't access them (gated behind Pro). Over time this wastes cloud storage. Options: (a) gate `syncToCloud` behind `isSubscribed` check so free users never push to cloud, or (b) add a cleanup job that purges cloud gardens for accounts that have never had an active subscription. Decide which approach before Supabase costs become a concern. (Flagged 2026-12-06)
- **[POST-LAUNCH] Verify "Get Pro" button on Android opens Play Store subscription page** — Closes modal silently in closed testing (Play billing sandboxed). Confirm it works correctly once on Production track.
- **[POST-LAUNCH] Supabase Pro upgrade** — Monitor free tier usage post-launch. Upgrade if traffic spikes cause auto-pause risk.
- **[POST-LAUNCH] Enable Vercel Analytics** — One toggle in Vercel dashboard. Update privacy policy to disclose anonymous usage data before enabling.
- **[POST-LAUNCH] Mobile subscription billing strategy** — Figure out how Google Play and/or Stripe will handle in-app subscriptions on Android. Current state: web billing via Stripe is live; Android `isSubscribed` via RevenueCat is wired but Play Billing not set up. Options to evaluate: (a) Google Play Billing (required if distributing via Play Store — Google takes 15–30% cut), (b) Stripe via Capacitor Browser (current web flow, avoids Play cut but against Play policy if app is on Play Store), (c) RevenueCat as the billing abstraction layer across both. Decision needed before promoting any Android subscription flow to production users.

### 🔲 Deferred
- **Wire `isSubscribed` from RevenueCat (Android)** - web billing live via Stripe. Android: wire `useRevenueCat().isSubscribed` when Play Billing is set up (Session D).
- **[TODO - verify on Production track] "Get Pro" button on Android closes modal without action** — Confirmed in closed testing (2026-12-06). Play Store billing is sandboxed in closed testing so purchase flows don't complete. Verify button correctly opens Play Store subscription page once app is on Production track.
- **Google Sign-In** - Supabase `unexpected_failure`, needs device + USB to debug Auth logs.
- **Google Play Developer account** - ✅ complete (2026-07-16, $25 paid)
- **Capacitor.js Android/iOS** - deferred until catalog expansion stable.
- **App icons + splash screen** - Rob designing.
- Phase 8 Textures, Dream Garden update, multi-device sync, SM campaign - all deferred.
- Parabolic Stocks crons disabled - re-enable when Rob says go.

### Architecture (June 2026)
- Auth: Google (Android) + Apple (iOS). Billing: Play/StoreKit. Backend: FastAPI + Supabase. Anon-first. Web = try-it only.

---

## Key Files
| File | Purpose |
|------|---------|
| `ARCHITECTURE.md` | Component tree, hooks, refs, layers - read before touching code |
| `LESSONS.md` | Project-specific bugs and patterns |
| `WORKFLOWS.md` | How-to guides for every repeatable task - start here |
| `REVISION-LOG.md` | Version history |
| `GAP-ANALYSIS.md` | Feature status |
| `SYNC-POLICY.md` | Cloud/local sync rules - read before any auth/storage work |
| `SYNC-PLAN.md` | Multi-device sync + billing build plan (Phases 1-4, sessions A-E) |
| `prototype/index-v8.html` | Working reference - read before any canvas/Konva work |
| `research/DECOR-PROMPT-GUIDE.md` | Decor sticker prompts + specs |

---

## Supabase
- **Project ID:** oxecjcdxkmtdgmdxlxyt
- **URL:** https://oxecjcdxkmtdgmdxlxyt.supabase.co
- **Anon key:** in `app/src/supabase.js`
- **Tables:** `gardens` (per-garden sync) + `user_subscriptions` (billing flag)
- **RLS:** on - users read own rows; service role writes via `SVC_ROLE_KEY` secret
- **Dashboard:** https://supabase.com/dashboard/project/oxecjcdxkmtdgmdxlxyt
- **Sync policy:** `SYNC-POLICY.md` - read before touching any auth/storage code
- **Billing archive:** `memory/deep/garden-planner/stripe-supabase-setup.md` - full setup notes, issues, SQL

## ⚠️ Large File Warnings - Confirm Before Loading
| File | Size | Rule |
|------|------|------|
| `research/PLANT-STAGING.md` | ~1 KB | Index only (split complete 2026-09-08). Load the category file, not this. |
| `research/PLANT-STAGING-flowers-grasses-climbers-groundcovers.md` | 52 KB | Use offset/limit - read only the target pack section. |
| `research/PLANT-PACK-RESEARCH.md` | 60 KB | Read-only reference. Use offset/limit or grep. |
| `app/src/components/GardenEditor.jsx` | 72 KB | Grep or offset/limit first. Consider splitting into smaller modules. |
_Split completed 2026-09-08. GardenEditor split plan TBD._

## Standing Rules
1. Read `ARCHITECTURE.md` at session start
0. **PLANT_CATALOG_TRAY is static - DO NOT revert to dynamic-only loading.** All pack entries are statically imported via `ALL_PACK_ENTRIES` in `packs/index.js` and merged into `PLANT_CATALOG_TRAY` at module load. This is what makes all plants visible on mobile. When adding new packs, add their static import + spread to `ALL_PACK_ENTRIES`. See L093.
2. Read v8 before solving any canvas/visual/coordinate problem
3. One fix at a time - verify compile + behaviour before moving on
4. Commit after every confirmed working change
5. No session ends with uncommitted changes or stale docs
6. Port = 5200 always (never float)
7. Garden Organizer doc = `1F3mA5UZw1qo2wxd3pqMuSvyph3L4biChiJ18kbhRf5Q`
