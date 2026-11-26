# Garden Mapper — Creature Animations Project

_Created: 2026-11-06_
_Status: Planning — not yet started_
_Research brief: `../research/CREATURE-ANIMATIONS.md`_

---

## Vision

Add charming ambient "living garden" animations to the Konva canvas. Creatures appear occasionally, move naturally, and disappear. No interaction required from the user — they're a delight layer.

**Planned creatures (in priority order):**
1. 🐝 Bumblebee — zigzags across the canvas, wiggles organically
2. 🐦 Bird — flies in from offscreen, arcs down to land on a flower, flies away
3. 🐿️ Chipmunk — pops up from the ground, looks around, hops left/right, dives back in

---

## Monetization Model

Creatures are a **premium cosmetic feature** — a "Garden Life Pack" sold as an in-app purchase.

### Tiers (proposed)

| Tier | Contents | Price (suggested) |
|------|----------|------------------|
| Free | No creatures (or 1 ambient bee, very occasional) | — |
| Garden Life Pack | All 3 creatures, all seasonal variants, trigger events | ~$2.99 one-time or bundled with annual sub |
| Future expansion | Additional creature packs (butterflies, fox, frog, dragonfly) | ~$0.99–$1.99 per pack |

### Payment Flow

**Web (Stripe):**
- Add "Garden Life Pack" as a Stripe product (one-time or as an add-on to subscription)
- On successful payment: Supabase `user_subscriptions` gets a new flag e.g. `creatures_enabled = true`
- App reads this flag at load → unlocks creature scheduler

**Android (RevenueCat → Play Billing):**
- Create a RevenueCat entitlement: `garden_life_pack`
- Wire to Google Play in-app product (non-consumable)
- `useRevenueCat().entitlements.active['garden_life_pack']` → unlock

**Gating logic (in app):**
```js
// creatureScheduler.js
export function startAmbientCreatures(stage, creatureLayer, { isSubscribed, hasCreaturePack }) {
  if (!isSubscribed && !hasCreaturePack) return () => {}  // no-op, return empty cleanup
  // ... rest of scheduler
}
```

### What triggers the unlock
1. User purchases Garden Life Pack (Stripe/Play Billing)
2. RevenueCat/Stripe webhook → Supabase function sets `creatures_enabled = true`
3. App's `useSubscription` hook reads the flag
4. `startAmbientCreatures` receives `hasCreaturePack: true` and starts scheduling

---

## Technical Architecture

_Full details in `../research/CREATURE-ANIMATIONS.md`_

| Concern | Decision |
|---------|----------|
| Animation system | `Konva.Sprite` (native frame animation) |
| Movement | `Konva.Animation` + manual bezier/waypoint math |
| State machine | Plain JS object FSM (no library) |
| Canvas layer | Dedicated `Konva.Layer({ listening: false })` |
| Graphics format | PNG sprite sheets (4 frames per animation) |
| Trigger | Ambient timer (every 4 min) + plant placement trigger |
| Season awareness | Yes — creature type selected by season |

---

## Sprite Sheet Specs

All sheets: horizontal layout, `64×64` per frame, transparent PNG, magenta-free.

| Creature | Animations | Sheet size |
|----------|-----------|------------|
| Bumblebee | `fly` (4f), `idle-hover` (2f) | 384×64 |
| Bird | `fly` (6f), `land` (3f), `perch` (2f) | 576×64 (fly) + 192×64 (land/perch) |
| Chipmunk | `emerge` (4f), `idle` (2f), `look-left` (3f), `look-right` (3f), `dive` (3f) | 512×64 |

**Sprite sheet storage:** `app/public/sprites/creatures/`
- `bumblebee-sheet.png`
- `bird-sheet.png`
- `chipmunk-sheet.png`

**NOT in `/stickers/`** — these are creature assets, separate from plant stickers. No L114 concern.

---

## Trigger Design

| Trigger | Creature | Condition |
|---------|----------|-----------|
| Ambient timer | Random (season-weighted) | Every 3–6 min, 70% spawn chance |
| Plant placed | Bumblebee | Flower/herb placed, 40% chance, 5–15s delay |
| Idle (60s no input) | Any | User hasn't interacted in 60s |
| Season | Bee/butterfly = spring+summer; Chipmunk = fall; Bird = all | Month-based |

---

## Implementation Phases

### Phase 1 — Bumblebee MVP (1 session)
- [ ] Generate bumblebee sprite sheet (spritesheets.ai or Aseprite)
- [ ] Create `src/creatures/` folder in app
- [ ] `BumblebeeCreature.js` — Konva.Sprite + zigzag Konva.Animation
- [ ] `creatureStateMachine.js` — entering → idle → wander → exit FSM
- [ ] `creatureScheduler.js` — ambient timer, season lookup, spawn logic
- [ ] Wire into `GardenEditor.jsx` with `hasCreaturePack` gate
- [ ] Test on desktop + mobile WebView

### Phase 2 — Bird + Chipmunk (1–2 sessions)
- [ ] Generate bird and chipmunk sprite sheets
- [ ] `BirdCreature.js` — bezier arc landing on flower node
- [ ] `ChipmunkCreature.js` — Konva.Tween for pop-up, state sequence
- [ ] Hook bird into plant-placement trigger
- [ ] Seasonal selection logic

### Phase 3 — Monetization wiring (1 session)
- [ ] Add Stripe product: "Garden Life Pack" (one-time, $2.99)
- [ ] Add RevenueCat entitlement: `garden_life_pack`
- [ ] Supabase: add `creatures_enabled` boolean to `user_subscriptions`
- [ ] Update `useSubscription` hook to expose `hasCreaturePack`
- [ ] Gate `startAmbientCreatures` on `hasCreaturePack || isSubscribed`
- [ ] Add upsell prompt in profile dropdown (below music controls)

### Future
- [ ] Additional creature packs (butterfly, dragonfly, fox, frog)
- [ ] CSS overlay layer for screen-spanning birds (edge-to-edge)
- [ ] Sound triggers — creature appears when certain music plays

---

## Files

| File | Purpose |
|------|---------|
| `../research/CREATURE-ANIMATIONS.md` | Full research brief — read before coding |
| `sprites/` | Sprite sheet source files (before moving to app/public/) |
| `PROJECT.md` | This file |

---

## Creature Naming & Branding

### Bumblebee — Character Names (Phase 1 variants)

| Variant | Name | Subtitle |
|---------|------|----------|
| Classic yellow & black | **Clover** | *Follows the flowers, finds the fun* |
| Rusty/orange tones | **Ember** | *Warm as the garden in July* |
| Paler/white banding | **Frost** | *Cool, calm, and very busy* |
| Darker/melanistic | **Dusk** | *Prefers the shady corners* |
| Bright/golden | **Goldie** | *Sun-chaser. Pollen hoarder.* |
| Tiny/smaller variant | **Pip** | *Small bee, big opinions* |

### General Creature Name Candidates (broader pool)

| Name | Subtitle |
|------|----------|
| **Bumbler** | *Your garden's fuzzy explorer* |
| **Buzzy** | *The world's busiest gardener* |
| **The Fuzz** | *Always on pollen patrol* |
| **Velvet** | *A bumblebee of distinction* |
| **Clover** | *Follows the flowers, finds the fun* |

**Naming rationale:** Character names instead of generic labels ("Add Clover" vs "Add a Bumblebee") create personality, marketing hooks, and something worth sharing. Each colour picker variant gets its own name + subtitle — same creature, different personality.

---

## Notes & Decisions Log

- **2026-11-06:** Project created. Research complete. Architecture decided: Konva.Sprite + Konva.Animation + plain JS FSM. Monetization: Garden Life Pack as one-time IAP, gated via `hasCreaturePack` flag in Supabase.
- **L114 note:** Creature sprites live in `app/public/sprites/creatures/` — entirely separate from `/stickers/`. No WebP migration concern, no AAB coordination required.
- **WebP migration:** Independent of this project. Can be done in parallel (creature sprites are new files, not renames of existing stickers).
