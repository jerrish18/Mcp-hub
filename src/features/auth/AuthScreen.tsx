import React, { useState } from 'react';
import { motion } from 'motion/react';
import { AlertCircle, ArrowRight, Eye, EyeOff, Lock, Mail, User } from 'lucide-react';
import {
  loginAppAccount,
  loginWithGoogleAccount,
  registerAppAccount,
  type AuthUser,
} from '../../services/auth/appAuth';
import { BrandMark } from '../../ui/BrandMark';
import { M3_EMPHASIZED_EASE } from '../../utils/motion';

interface AuthScreenProps {
  onAuthenticated: (user: AuthUser) => void;
  onContinueGuest: () => void;
}

export function AuthScreen({ onAuthenticated, onContinueGuest }: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState('');

  const handleAppAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const user =
        mode === 'register'
          ? await registerAppAccount({
              displayName: displayName.trim(),
              email: email.trim(),
              password,
            })
          : await loginAppAccount({
              email: email.trim(),
              password,
            });
      onAuthenticated(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setError('');
    setGoogleLoading(true);
    try {
      const user = await loginWithGoogleAccount();
      onAuthenticated(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <main className="auth-layout">
      <div className="auth-cover" aria-hidden="true">
        <div className="dashboard-hero-pattern" />
        <div className="workspace-brand">
          <BrandMark />
          <span>MCP Hub</span>
        </div>
        <div className="relative space-y-4">
          <p>Calm, connected AI workspace.</p>
          <span className="inline-block text-sm text-[var(--hub-muted)] max-w-md leading-relaxed">
            Bring your own cloud keys, study tools, MCP servers, and multi-model coding workflows into one serene workspace.
          </span>
        </div>
      </div>

      <div className="auth-form-wrap">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={M3_EMPHASIZED_EASE}
          className="auth-form hub-glass-card"
        >
          <div className="space-y-2">
            <BrandMark className="mb-2" />
            <h1>{mode === 'register' ? 'Create your account' : 'Sign in to MCP Hub'}</h1>
            <p className="text-sm text-[var(--hub-muted)]">
              Sign in to sync your workspace, keys, and notes across devices.
            </p>
          </div>

          {/* Google Login Primary Option */}
          <button
            type="button"
            onClick={() => void handleGoogleLogin()}
            disabled={googleLoading || loading}
            data-testid="google-login-btn"
            style={{
              backgroundColor: 'var(--m3-surface)',
              borderColor: 'var(--m3-outline)',
            }}
            className="w-full min-h-[48px] px-4 rounded-full border text-sm font-semibold text-[var(--hub-ink)] flex items-center justify-center gap-2.5 hover:opacity-90 transition-opacity disabled:opacity-60"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-8.97Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
              />
            </svg>
            <span>{googleLoading ? 'Connecting Google…' : 'Continue with Google'}</span>
          </button>

          <div className="flex items-center gap-3 text-[11px] uppercase tracking-wider text-[var(--hub-muted)]">
            <div className="flex-1 h-px bg-[var(--m3-outline)]" />
            <span>or app account</span>
            <div className="flex-1 h-px bg-[var(--m3-outline)]" />
          </div>

          {/* App Login Mode Switcher */}
          <div
            style={{ backgroundColor: 'var(--m3-surface-container-high)' }}
            className="grid grid-cols-2 gap-1 p-1 rounded-full"
            role="tablist"
            aria-label="Account action"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              onClick={() => {
                setMode('login');
                setError('');
              }}
              style={
                mode === 'login'
                  ? {
                      backgroundColor: 'var(--m3-primary-container)',
                      color: 'var(--m3-on-primary-container)',
                    }
                  : undefined
              }
              className="min-h-[40px] rounded-full text-xs font-semibold text-[var(--hub-ink)] transition-colors"
            >
              Sign In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              onClick={() => {
                setMode('register');
                setError('');
              }}
              style={
                mode === 'register'
                  ? {
                      backgroundColor: 'var(--m3-primary-container)',
                      color: 'var(--m3-on-primary-container)',
                    }
                  : undefined
              }
              className="min-h-[40px] rounded-full text-xs font-semibold text-[var(--hub-ink)] transition-colors"
            >
              Create Account
            </button>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-2xl border border-rose-300 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-200 flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={(e) => void handleAppAuth(e)} className="space-y-3">
            {mode === 'register' && (
              <div>
                <label
                  htmlFor="auth-name"
                  className="block text-xs font-medium text-[var(--hub-ink)] mb-1"
                >
                  Display Name
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-[var(--hub-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="auth-name"
                    type="text"
                    required
                    minLength={2}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Alex Morgan"
                    style={{
                      backgroundColor: 'var(--m3-surface)',
                      borderColor: 'var(--m3-outline)',
                    }}
                    className="w-full min-h-[46px] pl-10 pr-3.5 rounded-2xl border text-sm text-[var(--hub-ink)]"
                  />
                </div>
              </div>
            )}

            <div>
              <label
                htmlFor="auth-email"
                className="block text-xs font-medium text-[var(--hub-ink)] mb-1"
              >
                Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[var(--hub-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  style={{
                    backgroundColor: 'var(--m3-surface)',
                    borderColor: 'var(--m3-outline)',
                  }}
                  className="w-full min-h-[46px] pl-10 pr-3.5 rounded-2xl border text-sm text-[var(--hub-ink)]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="block text-xs font-medium text-[var(--hub-ink)] mb-1"
              >
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[var(--hub-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === 'register' ? 'At least 8 characters' : 'Enter password'}
                  style={{
                    backgroundColor: 'var(--m3-surface)',
                    borderColor: 'var(--m3-outline)',
                  }}
                  className="w-full min-h-[46px] pl-10 pr-11 rounded-2xl border text-sm text-[var(--hub-ink)]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center absolute right-1 top-1/2 -translate-y-1/2 text-[var(--hub-muted)] hover:text-[var(--hub-ink)]"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || googleLoading}
              className="hub-btn-primary w-full min-h-[48px]"
            >
              <span>
                {loading
                  ? 'Please wait…'
                  : mode === 'register'
                    ? 'Create App Account'
                    : 'Sign In to MCP Hub'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="text-center pt-1">
            <button
              type="button"
              onClick={onContinueGuest}
              className="min-h-[44px] px-4 rounded-full text-xs font-medium text-[var(--hub-muted)] hover:text-[var(--hub-ink)] transition-colors"
            >
              Continue locally
            </button>
          </div>
        </motion.div>
      </div>
    </main>
  );
}
