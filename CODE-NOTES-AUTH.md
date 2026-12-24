# CODE-NOTES-AUTH.md — Auth & Email Sign-In Reference

_Last updated: 2026-12-10_

---

## Overview

Garden Mapper uses Supabase Auth for all authentication.
- **Google Sign-In** — via Supabase OAuth (Google provider)
- **Email Sign-In (Web + Native)** — OTP code only (8-digit code typed into app/browser)

> ⚠️ **2026-12-10:** Magic link removed from all flows. OTP is now universal (web + native).
> The Supabase email template no longer contains a `{{ .ConfirmationURL }}` button.
> Both `SignInModal.jsx` and `NewUserEmailModal.jsx` show OTP entry after sending, regardless of platform.

---

## Email Delivery — Resend SMTP

Supabase free tier SMTP cap: **2 emails/hour** (project-wide). Useless for real users.

**Fix:** Resend.com as custom SMTP provider.

| Setting | Value |
|---------|-------|
| Account | k3yh0l35tud10@gmail.com |
| Domain | gardenmapper.ca (verified ✅) |
| Supabase SMTP Host | smtp.resend.com |
| Port | 465 |
| Username | resend |
| Password | Resend API key (stored in Rob's password manager) |
| Sender email | noreply@gardenmapper.ca |
| Sender name | Garden Mapper |
| Open tracking | OFF |
| Click tracking | OFF |

**Free tier limits:** 3,000 emails/month, 100/day. Sufficient for launch (~50/day max).

**DNS records added to GoDaddy (2026-12-08):**
- TXT: `resend._domainkey.gardenmapper.ca` → DKIM key
- CNAME: `rsend.gardenmapper.ca` → SPF record
- CNAME: `send.gardenmapper.ca` → Return-Path

**Supabase dashboard path:**
Authentication → Emails → SMTP Settings (search "SMTP" in dashboard)

---

## OTP Flow — How It Works (web + native, 2026-12-10)

All platforms use OTP. Magic link is gone.

```js
// All platforms: OTP code (no emailRedirectTo = no magic link)
supabase.auth.signInWithOtp({
  email,
  options: { shouldCreateUser: true }
})
```

**Verifying OTP code:**
```js
supabase.auth.verifyOtp({
  email,
  token,      // the 8-digit code the user typed
  type: 'email'
})
```

**Why OTP-only:** Magic link and OTP share the same token. If a mobile user opened the email in their phone browser and tapped the link, the token was consumed — the OTP then failed with "invalid token". Removing the link eliminates the conflict entirely.

---

## OTP Code Details (Supabase Free Tier)

- **Length:** 8 digits (NOT 6 — not prominently documented by Supabase)
- **Expiry:** 1 hour
- **Rate limit:** 1 request per 60 seconds per email address
- **Configurable length/expiry:** Supabase Pro only. Free tier is fixed at 8 digits / 1hr.

---

## Supabase Email Template

Path: Supabase Dashboard → Authentication → Email Templates → Magic Link

Current template (updated 2026-12-10 — OTP only, no magic link button):
```html
<h2 style="font-family:sans-serif;color:#1a1a1a;">Your Garden Mapper sign-in</h2>

<p style="font-family:sans-serif;color:#444;font-size:15px;">
  Enter this code in the app to sign in — no password needed.
</p>

<p style="font-family:monospace;font-size:40px;font-weight:bold;color:#11502A;
  letter-spacing:6px;margin:8px 0;">
  {{ .Token }}
</p>

<p style="font-family:sans-serif;color:#aaa;font-size:11px;margin-top:16px;">
  This code expires in 1 hour. If you didn't request this, ignore this email.
</p>
```

`{{ .Token }}` = the 8-digit OTP code. No `{{ .ConfirmationURL }}` button — intentionally removed to prevent token conflicts on mobile.

---

## Code Locations

| File | Purpose |
|------|---------|
| `app/src/hooks/useAuth.js` | `sendMagicLink(email)` — web/native routing. `verifyOtp(email, token)` — native OTP verification |
| `app/src/components/SignInModal.jsx` | 4-state UI: buttons → email input → OTP entry (native) or check inbox (web) |
| `app/src/components/SignInModal.css` | `.signin-otp-input` — large 8-digit input styling |
| `app/src/components/GardenEditor.jsx` | Passes `onVerifyOtp={verifyOtp}` to SignInModal |

---

## SignInModal States (updated 2026-12-10 — OTP universal)

```
State 1: Google / Email buttons   (web + native)
State 2: Email input form          → "Send Code" (all platforms)
State 3: OTP input                 → emailSent (all platforms, no isNative gate)
```

The old `State 3b: Check inbox (web)` branch is gone. Both `SignInModal.jsx` and
`NewUserEmailModal.jsx` now show OTP entry unconditionally when `emailSent === true`.

**Platform detection:** `Capacitor.isNativePlatform()` from `@capacitor/core`
(still used for the Stripe/native billing flow, not for auth UI)

---

## Troubleshooting

**Emails not arriving:**
1. Check Resend dashboard → Emails → verify delivery status
2. Check Supabase Auth logs for errors
3. Confirm `smtp.resend.com:465` is not blocked (unlikely but possible on corporate networks)
4. Resend API key may need rotation if compromised — regenerate in Resend dashboard, update Supabase SMTP password

**OTP "Invalid token" error:**
1. Code expired (> 1 hour) — user needs to request a new code
2. Code already used — each code is single-use
3. Email mismatch — `verifyOtp` email must exactly match the email used in `signInWithOtp`
4. Wrong type — must be `type: 'email'` not `type: 'magiclink'`

**Magic link / redirect issues:**
- Magic link has been removed. If a user complains about a link in email, they have an old cached email. The current template sends OTP only.

**User signed in on browser but not in app:**
- Expected — web and native are separate sessions
- User needs to use OTP flow in the app to get an app session

---

## isNative Detection

```js
// In useAuth.js (top of file)
const isNative = !!(window.Capacitor?.isNative);

// In SignInModal.jsx (import)
import { Capacitor } from '@capacitor/core';
const isNative = Capacitor.isNativePlatform();
```

Both work. `Capacitor.isNativePlatform()` is more reliable — use it in components.
`window.Capacitor?.isNative` works fine in hooks where Capacitor import isn't set up.

---

## Native Stripe Checkout via Capacitor Browser (added 2026-12-10)

**Problem solved:** Non-Pro users on Android tapping "Get Pro Access" got nothing — modal closed silently. Root cause: `purchase()` in `useSubscription.js` tried RevenueCat → no offerings → silent `{ success: false, reason: 'no_offerings' }`. `openCheckout()` in `useStripe.js` had `if (isNative) return;` early exit.

**Fix:** Two files changed:

### useStripe.js
- Removed `if (isNative) return;` from `openCheckout()`
- On native: calls edge function to get Stripe URL, then `Browser.open({ url })` from `@capacitor/browser`
- Registers `browserFinished` listener → polls `fetchSubscriptionStatus()` at 2s + 5s after browser closes
- On web: unchanged (`window.location.href = data.url`)
- `refreshStatus` moved **above** `openCheckout` in file — was below, caused `Cannot access 'f' before initialization` crash on Android

```js
// Native Stripe flow
const uid = userId; // capture in closure
const listener = await Browser.addListener('browserFinished', async () => {
  await listener.remove();
  setTimeout(async () => { const flag = await fetchSubscriptionStatus(uid); if (flag) setIsSubscribed(true); }, 2000);
  setTimeout(async () => { const flag = await fetchSubscriptionStatus(uid); if (flag) setIsSubscribed(true); }, 5000);
});
await Browser.open({ url: data.url });
```

### useSubscription.js
- `purchase()` on native: tries RC first (future Session D). If no RC offerings → falls back to `openCheckout(plan)`
- Previously returned silent failure when RC unavailable

**successUrl / cancelUrl on native:**
`window.location.origin` on Capacitor WebView = `https://app.gardenmapper.ca` (HTTPS). Stripe accepts it. Same URL works web + native.

**Session D (future):** When RevenueCat Play billing is wired, `purchase()` will use RC first. The Stripe fallback will only trigger if RC has no offerings — which won't happen once Play billing is set up. No changes needed to the fallback path.

**Package installed:** `@capacitor/browser` v8.0.3 — already in package.json, no install needed.

**Key lesson:** `useCallback` deps must be defined before the callback that references them. If `refreshStatus` is below `openCheckout` in the file and `openCheckout` lists it as a dep, Vite's minifier renames both to single letters — causing `Cannot access 'f' before initialization` at runtime on Android (not caught by build).

---

## Privacy Policy Note

Required disclosure for Resend:
> "Authentication emails are delivered by Resend (Plus Five Five, Inc., USA). Your email address is transmitted to Resend solely for the purpose of delivering sign-in links and is not used for any other purpose."

Add to gardenmapper.ca/store-policy before public launch.

---

## Modal System — 5 Modals, 6 Flows (2026-12-08)

| Modal | File | Entry | Bee? |
|-------|------|-------|------|
| Modal 2 | `SubscribeModal.jsx` | Options Panel → Become a Member | ❌ |
| Modal 3 | `NewUserSignInModal.jsx` | Modal 2 → Get Pro Access | ✅ |
| Modal 5 | `NewUserEmailModal.jsx` | Modal 3 → Sign in with Email | ✅ |
| Modal 8 | `SignInModal.jsx` | Options Panel → Sign In / Pro Members | ✅ |
| Modal 10 | (state in SignInModal.jsx) | Modal 8 → Sign in with Email | ✅ |

**6 flows:** new user via My Gardens / Options Panel / Google / Email; returning Pro via Options Panel / Google / Email. See Google Doc for full diagram.

**Shared design:** 540×360px fixed size, flex-column, overlay scrollable (landscape-safe). Brand header + abs close button in all. `ModalBee` in Modals 3/5/8/10.

**SubscribeModal routing:** `onGetProAccess` prop → opens Modal 3 (new user). No prop → direct Stripe (signed-in upgrade).

**Options Panel signed-out:** "Become a Member" (→ Modal 2) + "Sign In / Pro Members" (→ Modal 8). Replaces old single "Sign In / Save to cloud" entry.

### ModalBee
- Files: `ModalBee.jsx` + `ModalBee.css`
- Route: 7 waypoints recorded by Rob 2026-12-08, speed 27px/s, size 36px, wing 6fps
- Canvas: 3× render (960×270) → CSS display 1× (320×90) for crispness
- Route tool: `modal-bee-test.html` in project root (serve via port 5210)

### Updated Code Locations

| File | Purpose |
|------|---------|
| `app/src/hooks/useAuth.js` | `sendMagicLink(email)`, `verifyOtp(email, token)` |
| `app/src/components/SignInModal.jsx` | Modal 8 + 10. Branding header + ModalBee. |
| `app/src/components/NewUserSignInModal.jsx` | Modal 3 — new user Google/Email |
| `app/src/components/NewUserEmailModal.jsx` | Modal 5 — new user email/OTP form |
| `app/src/components/SubscribeModal.jsx` | Modal 2 — features, pricing, Get Pro Access |
| `app/src/components/ModalBee.jsx` | Animated bee — canvas, Catmull-Rom, directional frames |
| `app/src/components/SignInModal.css` | Shared styles for all sign-in modals + brand header |
| `app/src/components/LogoBar.jsx` | Options Panel — Become a Member + Sign In / Pro Members |
| `app/src/components/GardenEditor.jsx` | State + wiring for all 5 modals |
