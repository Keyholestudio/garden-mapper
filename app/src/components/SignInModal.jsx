// SignInModal.jsx — Sign In options modal
// Web: sends magic link (user clicks link in email, signs in on web)
// Native: sends 8-digit OTP code (user types code in app, signs in without leaving app)

import { useState } from 'react';
import { Capacitor } from '@capacitor/core';
import './SignInModal.css';
import ModalBee from './ModalBee';

const isNative = Capacitor.isNativePlatform();

export default function SignInModal({ isOpen, onClose, onSignInGoogle, onSendMagicLink, onVerifyOtp, onUpgradePro }) {
  const [email, setEmail]               = useState('');
  const [otp, setOtp]                   = useState('');
  const [emailSent, setEmailSent]       = useState(false);
  const [loading, setLoading]           = useState(false);
  const [verifying, setVerifying]       = useState(false);
  const [error, setError]               = useState(null);
  const [showEmailForm, setShowEmailForm] = useState(false);

  if (!isOpen) return null;

  function handleOverlayClick(e) {
    if (e.target === e.currentTarget) onClose();
  }

  async function handleSendLink(e) {
    e.preventDefault();
    if (!email.trim()) return;
    setLoading(true);
    setError(null);
    try {
      await onSendMagicLink(email.trim());
      setEmailSent(true);
    } catch (err) {
      setError(err.message || 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyOtp(e) {
    e.preventDefault();
    if (!otp.trim() || otp.length < 8) return;
    setVerifying(true);
    setError(null);
    try {
      await onVerifyOtp(email.trim(), otp.trim());
      handleClose(); // success — close modal, auth state updates automatically
    } catch (err) {
      setError(err.message || 'Invalid code. Please check and try again.');
    } finally {
      setVerifying(false);
    }
  }

  function handleClose() {
    setEmail('');
    setOtp('');
    setEmailSent(false);
    setError(null);
    setShowEmailForm(false);
    onClose();
  }

  return (
    <div className="signin-modal-overlay" onClick={handleOverlayClick}>
      <div className="signin-modal">
        {/* Shared branding header */}
        <button className="signin-modal-close signin-modal-close--abs" onClick={handleClose} aria-label="Close">✕</button>
        <div className="signin-brand-header">
          <div className="signin-brand-icon">🌸</div>
          <div className="signin-brand-name">Garden Mapper Pro</div>
          <div className="signin-brand-tagline">Design without limits</div>
        </div>

        <div className="signin-modal-header">
          <div className="signin-modal-titles">
            <h2 className="signin-modal-title">Welcome Back</h2>
            <p className="signin-modal-subtitle signin-modal-subtitle--dark">Sign in to access your gardens</p>
          </div>
        </div>

        <div className="signin-modal-body">
          {emailSent && isNative ? (
            /* ── Native: OTP code entry ── */
            <form className="signin-email-form" onSubmit={handleVerifyOtp}>
              <div className="signin-email-sent-icon">📬</div>
              <p className="signin-email-form-label">
                Enter the 8-digit code sent to <strong>{email}</strong>.
              </p>
              <input
                type="number"
                className="signin-email-input signin-otp-input"
                placeholder="00000000"
                value={otp}
                onChange={e => setOtp(e.target.value.slice(0, 8))}
                inputMode="numeric"
                pattern="[0-9]*"
                autoFocus
                required
              />
              {error && <div className="signin-email-error">{error}</div>}
              <button
                type="submit"
                className="signin-btn signin-btn--primary"
                disabled={verifying || otp.length < 8}
              >
                {verifying ? 'Verifying…' : 'Verify Code'}
              </button>
              <button
                type="button"
                className="signin-btn signin-btn--secondary"
                onClick={() => { setEmailSent(false); setOtp(''); setError(null); }}
              >
                Resend Code
              </button>
            </form>
          ) : emailSent && !isNative ? (
            /* ── Web: magic link sent confirmation ── */
            <div className="signin-email-sent">
              <div className="signin-email-sent-icon">✉️</div>
              <div className="signin-email-sent-title">Check your inbox</div>
              <div className="signin-email-sent-text">
                We sent a sign-in link to <strong>{email}</strong>.<br />
                Click the link to sign in — no password needed.
              </div>
              <button className="signin-btn signin-btn--secondary" onClick={handleClose}>
                Done
              </button>
            </div>
          ) : !showEmailForm ? (
            /* ── Main options ── */
            <>
              <button
                className="signin-btn signin-btn--google"
                onClick={() => { onSignInGoogle(); handleClose(); }}
              >
                <img
                  src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg"
                  alt=""
                  className="signin-btn-icon"
                />
                Sign in with Google
              </button>

              <button
                className="signin-btn signin-btn--email"
                onClick={() => setShowEmailForm(true)}
              >
                <span className="signin-btn-icon signin-btn-icon--email">✉️</span>
                Sign in with Email
              </button>

              <p className="signin-modal-note">
                Not a Pro member yet?{' '}
                <button className="signin-upgrade-link" onClick={onUpgradePro}>Upgrade to Pro</button>
              </p>
            </>
          ) : (
            /* ── Email input form ── */
            <form className="signin-email-form" onSubmit={handleSendLink}>
              <p className="signin-email-form-label">
                {isNative
                  ? "Enter your email and we'll send you an 8-digit sign-in code."
                  : "Enter your email and we'll send you a sign-in link — no password needed."}
              </p>
              <input
                type="email"
                className="signin-email-input"
                placeholder="you@example.com"
                value={email}
                onChange={e => setEmail(e.target.value)}
                autoFocus
                required
              />
              {error && <div className="signin-email-error">{error}</div>}
              <button
                type="submit"
                className="signin-btn signin-btn--primary"
                disabled={loading || !email.trim()}
              >
                {loading ? 'Sending…' : isNative ? 'Send Code' : 'Send Sign-In Link'}
              </button>
              <button
                type="button"
                className="signin-btn signin-btn--secondary"
                onClick={() => { setShowEmailForm(false); setError(null); }}
              >
                Back
              </button>
            </form>
          )}
        </div>
        <ModalBee />
      </div>
    </div>
  );
}
