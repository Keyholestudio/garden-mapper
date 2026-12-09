# CODE-NOTES-AUTH.md — Auth & Email Sign-In Reference

_Last updated: 2026-12-08_

---

## Overview

Garden Mapper uses Supabase Auth for all authentication.
- **Google Sign-In** — via Supabase OAuth (Google provider)
- **Email Sign-In (Web)** — Magic link (clickable link in email, opens browser session)
- **Email Sign-In (Native/Android)** — OTP code (8-digit code typed into app, no app switching)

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

## OTP vs Magic Link — How It Works

Both use the same Supabase call: `supabase.auth.signInWithOtp({ email, options: {...} })`

**The key difference is `emailRedirectTo`:**
- **With `emailRedirectTo`** → Supabase sends a magic link (clickable URL)
- **Without `emailRedirectTo`** → Supabase sends an OTP code (8-digit number)

```js
// Web: magic link
supabase.auth.signInWithOtp({
  email,
  options: { emailRedirectTo: 'https://app.gardenmapper.ca/auth/callback' }
})

// Native (Android): OTP code — no emailRedirectTo
supabase.auth.signInWithOtp({
  email,
  options: { shouldCreateUser: true }
})
```

**Verifying OTP code (native only):**
```js
supabase.auth.verifyOtp({
  email,
  token,      // the 8-digit code the user typed
  type: 'email'
})
```

---

## OTP Code Details (Supabase Free Tier)

- **Length:** 8 digits (NOT 6 — not prominently documented by Supabase)
- **Expiry:** 1 hour
- **Rate limit:** 1 request per 60 seconds per email address
- **Configurable length/expiry:** Supabase Pro only. Free tier is fixed at 8 digits / 1hr.

---

## Supabase Email Template

Path: Supabase Dashboard → Authentication → Email Templates → Magic Link

Current template (2026-12-08):
```html
<h2>Your Garden Mapper sign-in code</h2>
<p>Enter this code in the app to sign in:</p>
<h1 style="font-size:48px;letter-spacing:8px;color:#11502A;">{{ .Token }}</h1>
<p>This code expires in 1 hour. If you didn't request this, ignore this email.</p>
```

`{{ .Token }}` = the OTP code on native, or a link on web (same template, Supabase decides which based on whether emailRedirectTo was set in the API call).

---

## Code Locations

| File | Purpose |
|------|---------|
| `app/src/hooks/useAuth.js` | `sendMagicLink(email)` — web/native routing. `verifyOtp(email, token)` — native OTP verification |
| `app/src/components/SignInModal.jsx` | 4-state UI: buttons → email input → OTP entry (native) or check inbox (web) |
| `app/src/components/SignInModal.css` | `.signin-otp-input` — large 8-digit input styling |
| `app/src/components/GardenEditor.jsx` | Passes `onVerifyOtp={verifyOtp}` to SignInModal |

---

## SignInModal States

```
State 1: Google / Email buttons  (isNative or web)
State 2: Email input form         → "Send Code" (native) / "Send Sign-In Link" (web)
State 3a: OTP input               → isNative && emailSent
State 3b: Check inbox             → !isNative && emailSent
```

**Platform detection:** `Capacitor.isNativePlatform()` from `@capacitor/core`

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

**Magic link opens browser instead of app (web):**
- Expected behaviour on web — session created in browser, not app
- If happening on Android: check that `isNative` detection is correct (`window.Capacitor?.isNative`)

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
