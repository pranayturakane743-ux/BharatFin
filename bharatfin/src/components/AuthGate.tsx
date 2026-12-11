import { ArrowLeft, Lock, Moon, ShieldCheck, Sun } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';

interface AuthGateProps {
  onBackToLanding: () => void;
}

export function AuthGate({ onBackToLanding }: AuthGateProps) {
  const { signInWithGoogle, authError, loading } = useAuth();
  const { isDark, toggleTheme } = useTheme();

  return (
    <div className="bf-canvas-bg flex min-h-screen flex-col items-center justify-center px-6 py-12 text-[var(--bf-ink)]">
      <div className="bf-card w-full max-w-md rounded-2xl p-8">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onBackToLanding}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--bf-muted)] hover:text-[var(--bf-ink)] transition-colors cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Overview
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle theme"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--bf-border)] bg-[var(--bf-elevated)] px-2.5 py-1.5 text-xs font-medium text-[var(--bf-muted)] hover:text-[var(--bf-ink)] cursor-pointer"
          >
            {isDark ? <Sun className="h-3.5 w-3.5 text-[var(--bf-gold)]" /> : <Moon className="h-3.5 w-3.5 text-[var(--bf-indigo)]" />}
            {isDark ? 'Light' : 'Dark'}
          </button>
        </div>

        <div className="mt-6">
          <div className="font-display text-2xl font-bold tracking-tight text-[var(--bf-ink)]">
            Bharat<span className="text-[var(--bf-saffron)]">Fin</span>
          </div>
          <h1 className="mt-3 font-display text-xl font-bold text-[var(--bf-ink)]">
            Sign in to your financial intelligence workspace
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[var(--bf-muted)]">
            Authenticate with Google to access your isolated PostgreSQL ledger, run all five Python-powered AI services, and consult the BharatFin Intelligence Assistant.
          </p>
        </div>

        {authError && (
          <div className="mt-5 rounded-lg border border-[var(--bf-danger)]/35 bg-[var(--bf-danger-soft)] px-4 py-3 text-xs text-[var(--bf-danger)]">
            {authError}
          </div>
        )}

        <button
          type="button"
          disabled={loading}
          onClick={signInWithGoogle}
          className="mt-6 flex w-full items-center justify-center gap-3 rounded-lg bg-[var(--bf-saffron-cta)] px-5 py-3 text-sm font-semibold text-[var(--bf-saffron-cta-ink)] hover:opacity-95 disabled:opacity-60 transition-opacity cursor-pointer"
        >
          <ShieldCheck className="h-4 w-4" />
          {loading ? 'Verifying session...' : 'Continue with Google'}
        </button>

        <div className="mt-6 space-y-2 border-t border-[var(--bf-border)] pt-5 text-xs text-[var(--bf-muted)]">
          <div className="flex items-center gap-2">
            <Lock className="h-3.5 w-3.5 text-[var(--bf-emerald)] shrink-0" />
            <span>JWT verified server-side; tokens stay strictly in memory.</span>
          </div>
          <p>
            New accounts include a clearly labeled Indian sample INR ledger so you can test every AI model immediately, and you can add or remove entries anytime.
          </p>
        </div>
      </div>
    </div>
  );
}
