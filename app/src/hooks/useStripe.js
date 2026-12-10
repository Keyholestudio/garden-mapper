// useStripe.js — Stripe billing integration (web + native)
// Handles: Checkout redirect, subscription status from Supabase, success callback
//
// Web flow:
//   1. User clicks "Go Pro" → openCheckout(plan) → Stripe Checkout page (window.location.href)
//   2. Stripe redirects to /?stripe=success
//   3. Stripe webhook sets subscription_flag in Supabase
//   4. App polls fetchSubscriptionStatus() until flag = true
//
// Native flow:
//   1. User clicks "Get Pro Access" → purchase() → no RC offerings → openCheckout(plan)
//   2. openCheckout calls edge function → gets Stripe URL
//   3. Browser.open(url) — Capacitor in-app browser shows Stripe checkout
//   4. Stripe redirects to https://app.gardenmapper.ca/?stripe=success (HTTPS required)
//   5. browserFinished event fires → polls refreshStatus() at 2s + 5s

import { useState, useEffect, useCallback } from 'react';
import { loadStripe } from '@stripe/stripe-js';
import { Capacitor } from '@capacitor/core';
import { Browser } from '@capacitor/browser';
import { supabase, fetchSubscriptionStatus } from '../supabase';

const isNative = Capacitor.isNativePlatform();

// Stripe publishable key (sandbox — replace with live key before production)
const STRIPE_PK = import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY;

// Price IDs (sandbox) — created 2026-07-16
// Replace with live price IDs before going to production
export const STRIPE_PRICE_LIFETIME = 'price_1TttCpQlAMq7rOt83v0Vs9LD'; // $14.99 CAD one-time
export const STRIPE_PRICE_ANNUAL   = 'price_1TttCqQlAMq7rOt8ZCnIwnAJ'; // $9.99 CAD/yr

let stripePromise = null;
function getStripe() {
  if (!stripePromise && STRIPE_PK) {
    stripePromise = loadStripe(STRIPE_PK);
  }
  return stripePromise;
}

export function useStripe(userId) {
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [error, setError] = useState(null);

  // ── Fetch subscription status from Supabase on mount / userId change ──
  // Also listens to Supabase auth state changes so sign-in after mount triggers a re-check
  // Note: we always check Supabase regardless of platform. Supabase is the source of truth
  // for subscription_flag (set by Stripe webhook on web, and by RC webhook in Session D on native).
  // RevenueCat entitlement check (native only) will be added in Session D as an additional layer.
  useEffect(() => {
    async function checkStatus(uid) {
      if (!uid) {
        setIsSubscribed(false);
        setLoading(false);
        return;
      }
      try {
        const flag = await fetchSubscriptionStatus(uid);
        setIsSubscribed(flag);
      } catch (e) {
        console.error('[Stripe] fetchSubscriptionStatus error:', e);
      } finally {
        setLoading(false);
      }
    }

    // Check immediately with current userId
    checkStatus(userId);

    // Also listen for auth state changes (handles delayed session restore on page load)
    const { data: { subscription: authSub } } = supabase.auth.onAuthStateChange((_event, session) => {
      const uid = session?.user?.id ?? null;
      checkStatus(uid);
    });

    return () => authSub.unsubscribe();
  }, [userId]);

  // ── Check for Stripe success redirect ────────────────────────────────
  // When Stripe redirects back with ?stripe=success, re-fetch subscription status.
  // The webhook may take a few seconds to fire, so we poll briefly.
  useEffect(() => {
    if (isNative || !userId) return;

    const params = new URLSearchParams(window.location.search);
    if (params.get('stripe') !== 'success') return;

    // Clean URL immediately
    const cleanUrl = window.location.origin + window.location.pathname;
    window.history.replaceState({}, '', cleanUrl);

    let attempts = 0;
    const maxAttempts = 8;
    const pollInterval = setInterval(async () => {
      attempts++;
      const flag = await fetchSubscriptionStatus(userId);
      if (flag) {
        setIsSubscribed(true);
        clearInterval(pollInterval);
        console.log('[Stripe] Subscription confirmed after', attempts, 'poll(s)');
      } else if (attempts >= maxAttempts) {
        clearInterval(pollInterval);
        console.warn('[Stripe] Subscription not confirmed after', maxAttempts, 'polls — webhook may be delayed');
      }
    }, 2000);

    return () => clearInterval(pollInterval);
  }, [userId]);

  // ── Manually refresh subscription status ─────────────────────────────
  const refreshStatus = useCallback(async () => {
    if (!userId) return;
    const flag = await fetchSubscriptionStatus(userId);
    setIsSubscribed(flag);
    return flag;
  }, [userId]);

  // ── Open Stripe Checkout ──────────────────────────────────────────────
  // plan: 'lifetime' | 'annual'
  // Web:    redirects via window.location.href
  // Native: opens Stripe in Capacitor Browser; polls refreshStatus on browserFinished
  const openCheckout = useCallback(async (plan = 'lifetime') => {
    if (!userId) {
      setError('Sign in to subscribe');
      return;
    }

    setCheckoutLoading(true);
    setError(null);

    try {
      const priceId = plan === 'annual' ? STRIPE_PRICE_ANNUAL : STRIPE_PRICE_LIFETIME;
      // On native, window.location.origin = 'https://app.gardenmapper.ca' — valid HTTPS for Stripe
      const successUrl = `${window.location.origin}/?stripe=success`;
      const cancelUrl  = `${window.location.origin}/?stripe=cancel`;

      // Call our Supabase Edge Function to create a Checkout Session
      const { data, error: fnError } = await supabase.functions.invoke('create-checkout-session', {
        body: { priceId, userId, successUrl, cancelUrl },
      });

      if (fnError || !data?.sessionId) {
        throw new Error(fnError?.message || 'Failed to create checkout session');
      }

      if (!data.url) {
        throw new Error('No checkout URL returned from edge function');
      }

      if (isNative) {
        // Native: open Stripe in Capacitor in-app browser
        // When browser closes (paid, cancelled, or back), poll Supabase for subscription_flag
        // Capture userId in closure to avoid stale ref issues
        const uid = userId;
        const listener = await Browser.addListener('browserFinished', async () => {
          await listener.remove();
          // 2s poll — catches fast webhooks
          setTimeout(async () => {
            const flag = await fetchSubscriptionStatus(uid);
            if (flag) setIsSubscribed(true);
          }, 2000);
          // 5s poll — catches slow webhooks
          setTimeout(async () => {
            const flag = await fetchSubscriptionStatus(uid);
            if (flag) setIsSubscribed(true);
          }, 5000);
        });
        await Browser.open({ url: data.url });
      } else {
        // Web: standard redirect
        window.location.href = data.url;
      }

    } catch (e) {
      console.error('[Stripe] openCheckout error:', e);
      setError(e.message || 'Checkout failed — please try again');
    } finally {
      setCheckoutLoading(false);
    }
  }, [userId]);

  return {
    isSubscribed,   // boolean — true if user has active Pro subscription (web)
    loading,        // true while checking Supabase
    checkoutLoading, // true while redirecting to Stripe
    error,          // string or null
    openCheckout,   // (plan: 'lifetime' | 'annual') => void
    refreshStatus,
  };
}
