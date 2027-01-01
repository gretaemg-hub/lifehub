import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { theme } from '../theme';

// Shown instead of the normal app the moment someone arrives here via
// a "forgot password" email link — see AuthContext's passwordRecovery
// state for why that has to pre-empt the usual "signed in -> show the
// app" check. Once they set a new password, completePasswordReset()
// flips passwordRecovery back off and App.jsx falls straight through
// into the app itself (they're already signed in at that point, via
// the same session the recovery link created).
export default function ResetPasswordScreen() {
  const { completePasswordReset, signOut } = useAuth();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError(null);
    if (password.length < 6) {
      setError('New password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError("Those passwords don't match — check both fields and try again.");
      return;
    }
    setBusy(true);
    const { error: resetError } = await completePasswordReset(password);
    setBusy(false);
    if (resetError) setError(resetError.message);
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        background: theme.bg,
        fontFamily: "'Inter', sans-serif",
        color: theme.ink,
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <style>{`
        .lh-reset-input::placeholder { color: #9AA79E; }
        .lh-reset-input:focus {
          outline: none;
          border-color: ${theme.pine} !important;
          box-shadow: 0 0 0 3px rgba(62, 98, 89, 0.15);
        }
        .lh-reset-submit:not(:disabled):hover { background: ${theme.pineDark} !important; }
        .lh-reset-cancel:hover { text-decoration: underline; }
      `}</style>

      <header
        style={{
          background: theme.pine,
          color: 'white',
          padding: '18px 24px',
          display: 'flex',
          alignItems: 'center',
          gap: 10,
        }}
      >
        <span style={{ fontSize: 26 }}>🏡</span>
        <div>
          <div style={{ fontFamily: "'Fraunces', serif", fontWeight: 600, fontSize: 22, letterSpacing: 0.3 }}>
            LifeHub
          </div>
          <div style={{ fontSize: 13, color: 'rgba(255,255,255,0.75)' }}>
            Everything the family needs to remember, in one place
          </div>
        </div>
      </header>

      <div
        style={{
          flex: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '48px 20px',
        }}
      >
        <div
          style={{
            width: '100%',
            maxWidth: 440,
            background: theme.surface,
            borderRadius: 20,
            boxShadow: '0 10px 30px rgba(38, 49, 43, 0.12)',
            padding: '44px 40px',
          }}
        >
          <div style={{ textAlign: 'center', marginBottom: 28 }}>
            <div style={{ fontSize: 34, marginBottom: 8 }}>🔑</div>
            <h1 style={{ fontFamily: "'Fraunces', serif", fontWeight: 600, fontSize: 26, color: theme.pineDark, marginBottom: 6 }}>
              Set a new password
            </h1>
            <p style={{ color: theme.inkSoft, fontSize: 15 }}>Choose a new password for your account.</p>
          </div>

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: theme.inkSoft, letterSpacing: 0.4, textTransform: 'uppercase' }}>
                New password
              </span>
              <input
                className="lh-reset-input"
                type="password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoFocus
                required
                minLength={6}
                style={{
                  fontFamily: 'inherit',
                  fontSize: 16,
                  padding: '14px 16px',
                  borderRadius: 12,
                  border: `1.5px solid ${theme.line}`,
                  background: theme.bg,
                  color: theme.ink,
                  transition: 'border-color 0.15s, box-shadow 0.15s',
                }}
              />
            </label>

            <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: theme.inkSoft, letterSpacing: 0.4, textTransform: 'uppercase' }}>
                Confirm new password
              </span>
              <input
                className="lh-reset-input"
                type="password"
                placeholder="••••••••"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                minLength={6}
                style={{
                  fontFamily: 'inherit',
                  fontSize: 16,
                  padding: '14px 16px',
                  borderRadius: 12,
                  border: `1.5px solid ${theme.line}`,
                  background: theme.bg,
                  color: theme.ink,
                  transition: 'border-color 0.15s, box-shadow 0.15s',
                }}
              />
            </label>

            {error && (
              <p style={{ color: '#C0392B', fontSize: 13, background: '#FBEAEA', borderRadius: 8, padding: '8px 12px' }}>{error}</p>
            )}

            <button
              className="lh-reset-submit"
              type="submit"
              disabled={busy}
              style={{
                fontFamily: 'inherit',
                marginTop: 6,
                padding: '15px 0',
                background: theme.pine,
                color: 'white',
                border: 'none',
                borderRadius: 12,
                cursor: busy ? 'default' : 'pointer',
                fontSize: 16,
                fontWeight: 600,
                opacity: busy ? 0.7 : 1,
                transition: 'background 0.15s',
              }}
            >
              {busy ? 'Please wait…' : 'Set new password'}
            </button>
          </form>

          <button
            type="button"
            className="lh-reset-cancel"
            onClick={() => signOut()}
            style={{
              display: 'block',
              margin: '18px auto 0',
              fontFamily: 'inherit',
              fontSize: 13,
              background: 'none',
              border: 'none',
              color: theme.inkSoft,
              cursor: 'pointer',
            }}
          >
            Cancel and sign out instead
          </button>
        </div>
      </div>
    </div>
  );
}
