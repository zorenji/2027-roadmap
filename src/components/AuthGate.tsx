import { useState } from 'react';
import { ArrowRight, Calendar, Compass, LineChart, Moon, Sun } from 'lucide-react';
import { ThemeMode } from '../types/life';

interface AuthGateProps {
  onSignIn: () => Promise<void>;
  error: string | null;
  loading: boolean;
  theme: ThemeMode;
  onToggleTheme: () => void;
}

const SIGNIN_HERO_PATH = '/src/assets/images/horizon_signin_hero_1798095163073.jpg';

export function AuthGate({ onSignIn, error, loading, theme, onToggleTheme }: AuthGateProps) {
  const [imageFailed, setImageFailed] = useState(false);

  return (
    <div className="min-h-screen bg-[#F7F8FA] dark:bg-[#0B0F17] text-[#0F172A] dark:text-[#F1F5F9] flex flex-col">
      <header className="w-full max-w-[1440px] mx-auto px-6 lg:px-10 h-16 flex items-center justify-between gap-8 border-b border-[#E4E7EC] dark:border-[#1E293B]">
        <span className="font-display text-lg font-bold tracking-tight text-[#0F172A] dark:text-[#F1F5F9] whitespace-nowrap shrink-0">
          Horizon 2027
        </span>
        <div className="flex items-center gap-4 shrink-0">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="p-2 text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] rounded-lg hover:bg-[#E4E7EC]/60 dark:hover:bg-[#1E293B] transition-colors cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-[1440px] mx-auto px-6 lg:px-10 py-10 lg:py-14 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-7 flex flex-col justify-center py-2 lg:py-8 max-w-2xl">
            <p className="text-xs font-mono tracking-wide text-[#64748B] dark:text-[#94A3B8] mb-5">
              Personal annual workspace · 2027 edition
            </p>
            <h1 className="font-display text-4xl sm:text-5xl lg:text-[54px] font-semibold tracking-tight leading-[1.08] text-[#0F172A] dark:text-[#F1F5F9] [text-wrap:balance]">
              A calm command center for your year ahead.
            </h1>
            <p className="mt-6 text-base sm:text-lg text-[#475569] dark:text-[#94A3B8] leading-relaxed max-w-[56ch]">
              Set quarterly goals, build repeatable daily habits, map key 2027 milestones, and keep honest reflections and personal metrics synced securely to your account.
            </p>

            <div className="mt-9 flex flex-col sm:flex-row sm:items-center gap-4">
              <button
                type="button"
                onClick={() => void onSignIn()}
                disabled={loading}
                className="inline-flex items-center justify-center gap-2.5 px-6 py-3 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>{loading ? 'Signing in...' : 'Continue with Google'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <span className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                Private to your account · Cross-device sync
              </span>
            </div>

            {error && (
              <p className="mt-4 text-sm text-[#B91C1C] dark:text-[#F87171]" role="alert">
                {error}
              </p>
            )}

            <div className="mt-14 pt-8 border-t border-[#E4E7EC] dark:border-[#1E293B] grid grid-cols-1 sm:grid-cols-3 gap-6">
              <div>
                <Compass className="w-4 h-4 text-[#1D4ED8] dark:text-[#60A5FA] mb-2.5" />
                <h2 className="text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9]">Goals by quarter</h2>
                <p className="mt-1 text-xs text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
                  Track numeric progress across health, career, finance, relationships, and learning.
                </p>
              </div>
              <div>
                <Calendar className="w-4 h-4 text-[#1D4ED8] dark:text-[#60A5FA] mb-2.5" />
                <h2 className="text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9]">Habits and roadmap</h2>
                <p className="mt-1 text-xs text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
                  Daily habit streaks, monthly consistency grids, and a Jan–Dec milestone timeline.
                </p>
              </div>
              <div>
                <LineChart className="w-4 h-4 text-[#1D4ED8] dark:text-[#60A5FA] mb-2.5" />
                <h2 className="text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9]">Journal and metrics</h2>
                <p className="mt-1 text-xs text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
                  Check in on mood, energy, sleep, and personal KPI snapshots throughout 2027.
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 min-h-[340px] lg:min-h-[580px] rounded-xl overflow-hidden border border-[#E4E7EC] dark:border-[#1E293B] bg-[#E8ECF2] dark:bg-[#111827] relative">
            {!imageFailed ? (
              <img
                src={SIGNIN_HERO_PATH}
                alt="Minimalist morning desk with charcoal linen journal, brushed steel pen, and ceramic cup in natural window light"
                referrerPolicy="no-referrer"
                onError={() => setImageFailed(true)}
                className="w-full h-full object-cover object-center lg:h-full"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center p-10 text-center bg-gradient-to-br from-[#E2E8F0] via-[#F1F5F9] to-[#CBD5E1] dark:from-[#0F172A] dark:via-[#1E293B] dark:to-[#0B0F17]">
                <Compass className="w-10 h-10 text-[#1D4ED8] dark:text-[#60A5FA] mb-4" />
                <p className="font-display text-2xl font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                  2027 Annual Journal
                </p>
                <p className="mt-2 text-sm text-[#475569] dark:text-[#94A3B8]">
                  365 days of intentional progress
                </p>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
