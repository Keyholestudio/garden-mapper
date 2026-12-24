# Mobile Stripe + Auth Flow — Plan Notes
_Written 2026-12-10, session break before /new_

---

## The Problem We're Trying to Solve

On **mobile (Android native app)**, two things are broken:

1. **Email sign-in sends both a magic link button AND an OTP code** in the same email. If the user taps the magic link button, it opens in their phone browser (DuckDuckGo, Chrome, etc.), consumes the one-time token, and when they return to the app and try to enter the OTP code — it's expired/invalid because the token was already used.

2. **After signing in on mobile, "Get Pro Access" does nothing** — it doesn't open Stripe. This is because `purchase()` on native tries RevenueCat (Play billing, not wired yet = Session D), gets no offerings, and returns silently with `{ success: false, reason: 'no_offerings' }`. Stripe checkout was explicitly disabled on native with `if (isNative) return;`.

---

## Fix 1 — OTP Only (no magic link button in email)

**What:** Remove the clickable "Sign In" button ({{ .ConfirmationURL }}) from the Supabase email template. Keep only the 8-digit OTP code display.

**Why:** The magic link and OTP share the same token. If the user clicks the link, the OTP is consumed and expires. Removing the link eliminates this conflict entirely. All users (web + mobile) would use the OTP code — simpler, consistent across platforms.

**Where:** Supabase Dashboard → Authentication → Email Templates → Magic Link template (the one with {{ .Token }})

**What to change:** Rob needs to open the template and share the current HTML. We then remove the {{ .ConfirmationURL }} button block, leaving only the code display.

**Risk:** Low. Dashboard-only change, no code. Web users who currently click magic links would need to enter the code instead — slightly more friction but works on all platforms.

**Version note:** This change is independent of any code commit. Can be done on current version (44f7e2e) or any version.

---

## Fix 2 — Native Stripe Checkout via Capacitor Browser

**What:** When a signed-in non-Pro user on mobile taps "Get Pro Access", open Stripe checkout in the Capacitor Browser (an in-app browser window). After the browser closes (payment done or cancelled), refresh the subscription status from Supabase.

**Why:** Currently `purchase()` on native tries RevenueCat → silent fail. We need a path to Stripe on native until Play billing (RevenueCat) is wired in Session D.

**How it works:**
1. User taps "Get Pro Access" (signed in, non-Pro)
2. `purchase(plan)` called → RC has no offerings → falls back to `openCheckout(plan)`
3. `openCheckout` creates Stripe session (via Supabase edge function), gets back a Stripe HTTPS URL
4. `Browser.open(stripeUrl)` — Capacitor Browser opens showing Stripe payment page
5. User completes payment
6. Stripe redirects to `https://app.gardenmapper.ca/?stripe=success` (HTTPS — Stripe requires this)
7. Capacitor Browser page loads that URL, then `browserFinished` event fires
8. App detects `browserFinished`, waits 2s → calls `refreshStatus()` → checks Supabase subscription_flag
9. Waits 5s → calls `refreshStatus()` again (in case webhook was slow)
10. If flag = true → user is now Pro, UI updates

**Files to change:**
- `useStripe.js` — remove `if (isNative) return;` guard, add `Browser` import, use `Browser.open()` on native, add `browserFinished` listener with 2s + 5s refreshStatus calls
- `useSubscription.js` — when RC offerings unavailable on native, call `openCheckout(plan)` instead of returning silent failure

**Files NOT changed:** `useAuth.js`, edge function, Stripe webhook, web flow

**Key constraint confirmed:** Stripe requires HTTPS successUrl/cancelUrl — confirmed by reading the edge function. It passes our URL directly to Stripe API with no validation. `window.location.origin` on native Capacitor WebView returns `https://app.gardenmapper.ca` — so the same HTTPS URLs work for both web and native.

**Risk:** Medium. Touches billing-critical files. Must be tested on device before pushing to closed testers.

---

## What 0b3991e Was (the broken commit we reverted)

0b3991e attempted Fix 2 but had two critical errors:
- Used `ca.gardenmapper.app://stripe/success` as successUrl → Stripe rejects non-HTTPS
- Added unnecessary `opts.nativeFallback` flag complexity
- Added a deep-link handler in useAuth.js for the stripe scheme (not needed)

The good ideas from 0b3991e (Browser.open, RC fallback, browserFinished) are preserved in the plan above — just implemented correctly.

---

## Order of Operations

1. Rob shares current Supabase email template HTML → we give exact replacement text (Fix 1)
2. Rob approves Fix 2 plan → Computer writes code (2 files only)
3. Build + deploy to mobile
4. Rob tests: sign-in via OTP (no magic link confusion) + "Get Pro Access" → Stripe opens
5. If good → push to closed testers as new AAB

---

## Current Code Version
`44f7e2e` — web Stripe flow working, pendingPurchasePlan in sessionStorage working. Mobile auth/Stripe not yet fixed.
