// NewUserSignInModal.jsx — Modal 3: New User Sign In
// Entry points: Modal 2 "Get Pro Access" button
// Google path → Google account chooser → Stripe
// Email path → Modal 5 (NewUserEmailModal)

import './SignInModal.css';
import ModalBee from './ModalBee';

export default function NewUserSignInModal({ isOpen, onClose, onSignInGoogle, onOpenEmailModal }) {
  if (!isOpen) return null;

  function handleOverlayClick(e) {
    if (e.target === e.currentTarget) onClose();
  }

  return (
    <div className="signin-modal-overlay" onClick={handleOverlayClick}>
      <div className="signin-modal">
        {/* Shared branding header */}
        <button className="signin-modal-close signin-modal-close--abs" onClick={onClose} aria-label="Close">✕</button>
        <div className="signin-brand-header">
          <div className="signin-brand-icon">🌸</div>
          <div className="signin-brand-name">Garden Mapper Pro</div>
          <div className="signin-brand-tagline">Design without limits</div>
        </div>

        <div className="signin-modal-header">
          <div className="signin-modal-titles">
            <h2 className="signin-modal-title">Create Your Account</h2>
            <p className="signin-modal-subtitle signin-modal-subtitle--dark">Pro Membership is a short step away</p>
          </div>
        </div>

        <div className="signin-modal-body">
          <button
            className="signin-btn signin-btn--google"
            onClick={() => { onSignInGoogle?.(); onClose(); }}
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
            onClick={() => { onClose(); onOpenEmailModal?.(); }}
          >
            <span className="signin-btn-icon signin-btn-icon--email">✉️</span>
            Sign in with Email
          </button>
        </div>

        <ModalBee />
      </div>
    </div>
  );
}
