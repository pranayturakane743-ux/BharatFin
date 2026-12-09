import { ArrowLeft, Lock, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface AuthGateProps {
  onBackToLanding: () => void;
}

export function AuthGate({ onBackToLanding }: AuthGateProps) {
  const { signInWithGoogle, authError, loading } = useAuth();

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#080F1C] px-6 py-12 text-[#F8FAFC]">
      <div className="w-full max-w-md rounded-xl border border-white/[0.1] bg-[#101B2D] p-8">
        <button
          type="button"
          onClick={onBackToLanding}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#94A3B8] hover:text-[#F8FAFC] transition-colors cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Overview
        </button>

        <div className="mt-6">
          <div className="font-display text-2xl font-bold tracking-tight">
            Bharat<span className="text-[#D4AF37]">Fin</span>
          </div>
          <h1 className="mt-3 font-display text-xl font-semibold text-[#F8FAFC]">
            Sign in to your financial intelligence workspace
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#94A3B8]">
            Authenticate with Google to access your isolated PostgreSQL ledger, run all five AI services, and consult the BharatFin Intelligence Assistant.
          </p>
        </div>

        {authError && (
          <div className="mt-5 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-200">
            {authError}
          </div>
        )}

        <button
          type="button"
          disabled={loading}
          onClick={signInWithGoogle}
          className="mt-6 flex w-full items-center justify-center gap-3 rounded-lg bg-[#FF9933] px-5 py-3 text-sm font-semibold text-[#080F1C] hover:bg-[#FFB366] disabled:opacity-60 transition-colors cursor-pointer"
        >
          <ShieldCheck className="h-4 w-4" />
          {loading ? 'Verifying session...' : 'Continue with Google'}
        </button>

        <div className="mt-6 space-y-2 border-t border-white/[0.08] pt-5 text-xs text-[#94A3B8]">
          <div className="flex items-center gap-2">
            <Lock className="h-3.5 w-3.5 text-[#10B981]" />
            <span>JWT verified server-side; tokens stay strictly in memory.</span>
          </div>
          <p>
            New accounts start with a clearly labeled Indian sample INR dataset so you can test every model immediately, and you can add or remove entries anytime.
          </p>
        </div>
      </div>
    </div>
  );
}
