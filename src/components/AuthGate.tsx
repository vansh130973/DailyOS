import { useState, type FormEvent } from 'react';
import { ArrowRight, CheckSquare, Calendar, Mail, Repeat } from 'lucide-react';
import type { EmailAuthAction } from '../hooks/useDailyOS';

interface AuthGateProps {
  onSignIn: () => void;
  onEmailAuth: (email: string, password: string, action: EmailAuthAction) => Promise<boolean>;
  onPasswordReset: (email: string) => Promise<boolean>;
  onExploreDemo: () => void;
  error: string | null;
}

export function AuthGate({ onSignIn, onEmailAuth, onPasswordReset, onExploreDemo, error }: AuthGateProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authAction, setAuthAction] = useState<EmailAuthAction>('sign-in');
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const submitEmailAuth = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setNotice(null);
    setSubmitting(true);
    try {
      if (await onEmailAuth(email, password, authAction)) setPassword('');
    } finally {
      setSubmitting(false);
    }
  };

  const submitPasswordReset = async () => {
    setNotice(null);
    if (!email.trim()) {
      setNotice('Enter your email address first.');
      return;
    }
    setSubmitting(true);
    try {
      if (await onPasswordReset(email)) {
        setNotice('If an account exists for that email, a password reset link is on its way.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F7F9] text-[#18181B] flex flex-col">
      <header className="w-full max-w-6xl mx-auto px-6 py-5 flex items-center justify-between gap-8">
        <span className="font-display text-lg font-bold tracking-tight text-[#18181B] whitespace-nowrap shrink-0">
          DailyOS
        </span>
        <nav className="hidden md:flex items-center gap-6 text-sm text-[#52525B]">
          <a href="#features" className="hover:text-[#18181B] transition-colors whitespace-nowrap shrink-0">
            Workspace
          </a>
          <a href="#features" className="hover:text-[#18181B] transition-colors whitespace-nowrap shrink-0">
            Automations
          </a>
        </nav>
        <button
          type="button"
          onClick={onSignIn}
          className="px-4 py-2 text-sm font-medium text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Sign in with Google
        </button>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-6 py-10 lg:py-16 flex flex-col justify-center">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <h1
              className="font-display text-[clamp(2.25rem,4vw,3.4rem)] font-bold leading-[1.1] tracking-[-0.025em] text-[#18181B]"
              style={{ textWrap: 'balance' }}
            >
              Tasks, habits, and schedule in one calm system.
            </h1>
            <p className="mt-5 text-base leading-relaxed text-[#52525B] max-w-[52ch]">
              DailyOS brings your daily planner, recurring habits, reminders, fitness logs, career tracking,
              learning, projects, and email notifications into one workspace.
            </p>

            {error && (
              <div
                role="alert"
                className="mt-5 px-4 py-3 text-sm text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg"
              >
                {error}
              </div>
            )}

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onSignIn}
                className="inline-flex items-center gap-2 px-5 py-3 text-sm font-medium text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Sign in with Google
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onExploreDemo}
                className="inline-flex items-center gap-2 px-5 py-3 text-sm font-medium text-[#18181B] bg-white hover:bg-[#F4F4F5] border border-[#E5E7EB] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Explore Demo Workspace
              </button>
            </div>

            <div className="mt-5 max-w-md rounded-xl border border-[#E5E7EB] bg-white p-4 sm:p-5">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-sm font-semibold text-[#18181B]">Continue with email</h2>
                <div className="flex items-center rounded-lg bg-[#F4F4F5] p-1 text-xs">
                  <button
                    type="button"
                    aria-pressed={authAction === 'sign-in'}
                    onClick={() => {
                      setAuthAction('sign-in');
                      setNotice(null);
                    }}
                    className={`rounded-md px-2.5 py-1.5 transition-colors cursor-pointer ${
                      authAction === 'sign-in' ? 'bg-white text-[#18181B] shadow-sm' : 'text-[#71717A] hover:text-[#18181B]'
                    }`}
                  >
                    Sign in
                  </button>
                  <button
                    type="button"
                    aria-pressed={authAction === 'sign-up'}
                    onClick={() => {
                      setAuthAction('sign-up');
                      setNotice(null);
                    }}
                    className={`rounded-md px-2.5 py-1.5 transition-colors cursor-pointer ${
                      authAction === 'sign-up' ? 'bg-white text-[#18181B] shadow-sm' : 'text-[#71717A] hover:text-[#18181B]'
                    }`}
                  >
                    Create account
                  </button>
                </div>
              </div>

              <form onSubmit={(event) => void submitEmailAuth(event)} className="mt-4 space-y-3">
                <label className="block text-xs font-medium text-[#52525B]">
                  Email
                  <input
                    type="email"
                    name="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="you@example.com"
                    className="mt-1 w-full rounded-lg border border-[#D4D4D8] bg-white px-3 py-2.5 text-sm text-[#18181B] placeholder:text-[#A1A1AA] outline-none focus:border-[#0F766E] focus:ring-2 focus:ring-[#CCFBF1]"
                  />
                </label>
                <label className="block text-xs font-medium text-[#52525B]">
                  Password
                  <input
                    type="password"
                    name="password"
                    autoComplete={authAction === 'sign-up' ? 'new-password' : 'current-password'}
                    required
                    minLength={authAction === 'sign-up' ? 6 : undefined}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder={authAction === 'sign-up' ? 'At least 6 characters' : 'Your password'}
                    className="mt-1 w-full rounded-lg border border-[#D4D4D8] bg-white px-3 py-2.5 text-sm text-[#18181B] placeholder:text-[#A1A1AA] outline-none focus:border-[#0F766E] focus:ring-2 focus:ring-[#CCFBF1]"
                  />
                </label>
                <div className="flex items-center justify-between gap-3 pt-1">
                  {authAction === 'sign-in' ? (
                    <button
                      type="button"
                      onClick={() => void submitPasswordReset()}
                      disabled={submitting}
                      className="text-xs font-medium text-[#0F766E] hover:text-[#115E59] disabled:opacity-50 cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  ) : (
                    <span className="text-xs text-[#71717A]">Use at least 6 characters.</span>
                  )}
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#0F766E] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#115E59] disabled:cursor-wait disabled:opacity-60 cursor-pointer"
                  >
                    {submitting ? 'Please wait…' : authAction === 'sign-up' ? 'Create account' : 'Sign in'}
                    {!submitting && <ArrowRight className="h-4 w-4" />}
                  </button>
                </div>
                {notice && <p role="status" className="text-xs text-[#0F766E]">{notice}</p>}
              </form>
            </div>
            <p className="mt-3 text-xs text-[#71717A]">
              Default timezone Asia/Kolkata · Currency INR · Sign in to save your workspace.
            </p>
          </div>

          <div className="lg:col-span-6 relative rounded-xl overflow-hidden border border-[#E5E7EB] bg-[#E5E7EB] min-h-[280px]">
            <img
              src="/src/assets/images/dailyos_morning_desk_1798711565174.jpg"
              alt="Minimal sunlit oak desk with a linen notebook and espresso cup"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
        </div>

        <section id="features" className="mt-14 pt-8 border-t border-[#E5E7EB] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
          <div>
            <CheckSquare className="w-4 h-4 text-[#0F766E] mb-3" />
            <h2 className="font-display text-sm font-semibold text-[#18181B]">Daily planner & subtasks</h2>
            <p className="mt-1.5 text-sm text-[#52525B] leading-relaxed">
              Priorities, due dates, overdue triage, and reminders organized cleanly by day.
            </p>
          </div>
          <div>
            <Repeat className="w-4 h-4 text-[#0F766E] mb-3" />
            <h2 className="font-display text-sm font-semibold text-[#18181B]">Habits & consistency</h2>
            <p className="mt-1.5 text-sm text-[#52525B] leading-relaxed">
              Seven-day check-off grids, weekly targets, and streak tracking without clutter.
            </p>
          </div>
          <div>
            <Calendar className="w-4 h-4 text-[#0F766E] mb-3" />
            <h2 className="font-display text-sm font-semibold text-[#18181B]">Conflict-aware schedule</h2>
            <p className="mt-1.5 text-sm text-[#52525B] leading-relaxed">
              Time-block your day with automatic overlap detection across scheduled commitments.
            </p>
          </div>
          <div>
            <Mail className="w-4 h-4 text-[#0F766E] mb-3" />
            <h2 className="font-display text-sm font-semibold text-[#18181B]">Email reminders</h2>
            <p className="mt-1.5 text-sm text-[#52525B] leading-relaxed">
              Get task reminders and a daily briefing at your sign-in email.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
