import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft, Eye, EyeOff, Loader2, LocateFixed, MapPin, User, Users, Sparkles, Gauge, Rocket, Check,
} from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import Logo from '@/components/Logo';
import ThemeToggle from '@/components/ThemeToggle';
import VerifyEmailScreen from '@/components/VerifyEmailScreen';
import { detectPlace } from '@/lib/geolocate';
import { cn } from '@/lib/utils';

type Tier = 'individual' | 'team';

const CAD_LEVELS = [
  { value: 'none', label: 'No prior knowledge' },
  { value: 'beginner', label: 'Beginner' },
  { value: 'intermediate', label: 'Intermediate' },
  { value: 'advanced', label: 'Advanced' },
] as const;

const PROFESSIONS = ['Student', 'Startup founder', 'Engineer', 'Researcher', 'Hobbyist / maker', 'Educator', 'Other'];

const REASONS = [
  { value: 'startup', label: 'Startup' },
  { value: 'work', label: 'Work' },
  { value: 'hobby', label: 'Hobby' },
  { value: 'experience', label: 'Experience' },
] as const;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'press inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-sm font-medium transition-all',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        active
          ? 'border-primary bg-primary/10 text-primary shadow-sm'
          : 'border-border bg-card text-muted-foreground hover:border-primary/50 hover:text-foreground',
      )}
    >
      {active && <Check className="h-3.5 w-3.5" />}
      {children}
    </button>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label className="block text-sm font-medium">{label}</label>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      {children}
    </div>
  );
}

export default function AuthPage() {
  const { toast } = useToast();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const isSignIn = params.get('mode') !== 'signup';

  const [tier, setTier] = useState<Tier | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [teamName, setTeamName] = useState('');
  const [place, setPlace] = useState<{ label: string; country: string | null; lat: number | null; lng: number | null }>({
    label: '', country: null, lat: null, lng: null,
  });
  const [locating, setLocating] = useState(false);
  const [cad, setCad] = useState<string>('');
  const [profession, setProfession] = useState('');
  const [reason, setReason] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [verifyFor, setVerifyFor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isTeam = tier === 'team';

  const setMode = (mode: 'signin' | 'signup') => {
    setError(null);
    setParams(mode === 'signup' ? { mode: 'signup' } : {}, { replace: true });
  };

  const useMyLocation = async () => {
    setLocating(true);
    try {
      const p = await detectPlace();
      setPlace({ label: p.label, country: p.country, lat: p.lat, lng: p.lng });
    } catch (e: any) {
      toast({ title: e.message || 'Could not get your location', variant: 'destructive' });
    } finally {
      setLocating(false);
    }
  };

  const problems = useMemo(() => {
    const list: string[] = [];
    if (!tier) list.push('Choose Individual or Team.');
    if (!EMAIL_RE.test(email.trim())) list.push(isTeam ? "Enter the team leader's email." : 'Enter a valid email.');
    if (password.length < 8) list.push('Password needs at least 8 characters.');
    if (isTeam && teamName.trim().length < 2) list.push('Enter your team or organisation name.');
    if (place.label.trim().length < 2) list.push('Add your location (tap "Use my location" or type it).');
    if (!cad) list.push('Select your CAD knowledge.');
    if (!profession) list.push('Select your profession.');
    if (!reason) list.push('Tell us why you want to use Dynaxor.');
    return list;
  }, [tier, isTeam, email, password, teamName, place.label, cad, profession, reason]);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!EMAIL_RE.test(email.trim()) || !password) { setError('Enter your email and password.'); return; }
    setSubmitting(true);
    try {
      const { error: err } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (err) {
        if (/not confirmed/i.test(err.message)) { setVerifyFor(email.trim()); return; }
        throw err;
      }
      navigate('/');
    } catch (err: any) {
      setError(/invalid login/i.test(err.message) ? 'Email or password is incorrect.' : err.message || 'Sign-in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (problems.length) { setError(problems[0]); return; }
    setSubmitting(true);
    try {
      const { data, error: err } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          // after the verification link the user comes back to the app and lands on the dashboard
          emailRedirectTo: window.location.origin,
          data: {
            account_type: tier,
            team_name: isTeam ? teamName.trim() : null,
            location_label: place.label.trim(),
            location_lat: place.lat,
            location_lng: place.lng,
            country: place.country,
            cad_knowledge: cad,
            profession,
            use_reason: reason,
          },
        },
      });
      if (err) throw err;
      // Supabase answers an already-registered email with an empty identities list
      if (data.user && data.user.identities && data.user.identities.length === 0) {
        throw new Error('An account with this email already exists. Try signing in.');
      }
      if (data.session) { navigate('/'); return; }   // project has email confirmation switched off
      setVerifyFor(email.trim());
    } catch (err: any) {
      setError(err.message || 'Sign-up failed.');
    } finally {
      setSubmitting(false);
    }
  };

  if (verifyFor) {
    return <VerifyEmailScreen email={verifyFor} onBack={() => setVerifyFor(null)} />;
  }

  return (
    <div className="relative grid min-h-screen lg:grid-cols-[0.9fr_1.1fr]">
      {/* Brand panel */}
      <aside className="relative hidden flex-col justify-between overflow-hidden border-r border-sidebar-border bg-sidebar p-10 lg:flex">
        <div aria-hidden className="pointer-events-none absolute -left-24 -top-24 h-96 w-96 rounded-full bg-primary/10 blur-3xl" />
        <Link to="/" aria-label="Dynaxor home" className="relative w-fit">
          <Logo className="h-24" gearSeconds={9} />
        </Link>

        <div className="relative space-y-8">
          <h2 className="max-w-md text-4xl font-medium leading-tight">
            Build hardware with an engineer in your corner.
          </h2>
          <ul className="space-y-5">
            {[
              { icon: Sparkles, title: 'Design', text: 'Describe an idea and get a real build plan and parts list.' },
              { icon: Gauge, title: 'Simulate', text: 'Check stress and fit before you spend on materials.' },
              { icon: Rocket, title: 'Innovate', text: 'Iterate with an AI coach all the way to a working prototype.' },
            ].map(({ icon: Icon, title, text }, i) => (
              <li key={title} className="reveal flex gap-4" style={{ '--i': i + 2 } as React.CSSProperties}>
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10">
                  <Icon className="h-5 w-5 text-primary" />
                </span>
                <div>
                  <p className="font-display text-lg font-medium">{title}</p>
                  <p className="text-sm text-muted-foreground">{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-muted-foreground">© {new Date().getFullYear()} Dynaxor</p>
      </aside>

      {/* Form side */}
      <main className="relative flex items-start justify-center px-4 py-14 sm:py-16 lg:items-center">
        <div className="absolute right-4 top-4 flex items-center gap-2">
          <Link to="/" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground">
            <ArrowLeft className="h-4 w-4" /> Home
          </Link>
          <ThemeToggle />
        </div>

        <div className="animate-page-in w-full max-w-lg">
          <div className="mb-8 flex justify-center lg:hidden">
            <Logo className="h-24" />
          </div>

          <div className="mb-6">
            <h1 className="text-3xl font-medium">{isSignIn ? 'Welcome back' : 'Create your account'}</h1>
            <p className="mt-1.5 text-sm text-muted-foreground">
              {isSignIn ? 'Sign in to your Dynaxor workspace.' : 'Pick how you will use Dynaxor, then tell us a little about you.'}
            </p>
          </div>

          {isSignIn ? (
            <form onSubmit={handleSignIn} className="space-y-4 rounded-2xl border border-border bg-card p-6 shadow-sm">
              <Field label="Email">
                <Input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" required />
              </Field>
              <Field label="Password">
                <div className="relative">
                  <Input
                    type={showPassword ? 'text' : 'password'} autoComplete="current-password"
                    value={password} onChange={(e) => setPassword(e.target.value)} className="pr-10" required
                  />
                  <button
                    type="button" onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </Field>
              {error && <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
              <Button type="submit" className="press w-full" disabled={submitting}>
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Sign in'}
              </Button>
            </form>
          ) : (
            <form onSubmit={handleSignUp} className="space-y-6">
              {/* Tier */}
              <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Account type">
                {([
                  { value: 'individual', icon: User, title: 'Individual', text: 'Just you, your projects.' },
                  { value: 'team', icon: Users, title: 'Team', text: 'A group or organisation.' },
                ] as const).map(({ value, icon: Icon, title, text }) => {
                  const active = tier === value;
                  return (
                    <button
                      key={value} type="button" role="radio" aria-checked={active}
                      onClick={() => setTier(value)}
                      className={cn(
                        'press lift rounded-xl border bg-card p-4 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                        active ? 'border-primary ring-2 ring-primary/25' : 'border-border',
                      )}
                    >
                      <span className={cn('mb-3 flex h-10 w-10 items-center justify-center rounded-lg', active ? 'bg-primary text-primary-foreground' : 'bg-primary/10 text-primary')}>
                        <Icon className="h-5 w-5" />
                      </span>
                      <p className="font-display text-lg font-medium">{title}</p>
                      <p className="text-xs text-muted-foreground">{text}</p>
                    </button>
                  );
                })}
              </div>

              {tier && (
                <div key={tier} className="reveal space-y-5 rounded-2xl border border-border bg-card p-6 shadow-sm">
                  <Field
                    label={isTeam ? 'Team leader email' : 'Email'}
                    hint={isTeam ? 'This is the leader who will pay the subscription.' : undefined}
                  >
                    <Input
                      type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)}
                      placeholder={isTeam ? 'leader@yourteam.com (pays the subscription)' : 'you@example.com'}
                    />
                  </Field>

                  <Field label="Create a password" hint="At least 8 characters.">
                    <div className="relative">
                      <Input
                        type={showPassword ? 'text' : 'password'} autoComplete="new-password"
                        value={password} onChange={(e) => setPassword(e.target.value)} className="pr-10"
                      />
                      <button
                        type="button" onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </Field>

                  {isTeam && (
                    <Field label="Team or organisation name">
                      <Input value={teamName} onChange={(e) => setTeamName(e.target.value)} placeholder="e.g. Apex Formula Team" maxLength={120} />
                    </Field>
                  )}

                  <Field label="Location">
                    <div className="flex gap-2">
                      <div className="relative flex-1">
                        <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                        <Input
                          value={place.label}
                          onChange={(e) => setPlace({ label: e.target.value, country: null, lat: null, lng: null })}
                          placeholder="City, Country" className="pl-9"
                        />
                      </div>
                      <Button type="button" variant="outline" onClick={useMyLocation} disabled={locating} className="press shrink-0 gap-2">
                        {locating ? <Loader2 className="h-4 w-4 animate-spin" /> : <LocateFixed className="h-4 w-4" />}
                        <span className="hidden sm:inline">Use my location</span>
                        <span className="sm:hidden">Locate</span>
                      </Button>
                    </div>
                  </Field>

                  <Field label="CAD knowledge">
                    <div className="flex flex-wrap gap-2">
                      {CAD_LEVELS.map((l) => (
                        <Chip key={l.value} active={cad === l.value} onClick={() => setCad(l.value)}>{l.label}</Chip>
                      ))}
                    </div>
                  </Field>

                  <Field label="Profession">
                    <select
                      value={profession} onChange={(e) => setProfession(e.target.value)}
                      className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <option value="" disabled>Select your profession</option>
                      {PROFESSIONS.map((p) => <option key={p} value={p}>{p}</option>)}
                    </select>
                  </Field>

                  <Field label="Why do you want to use Dynaxor?">
                    <div className="flex flex-wrap gap-2">
                      {REASONS.map((r) => (
                        <Chip key={r.value} active={reason === r.value} onClick={() => setReason(r.value)}>{r.label}</Chip>
                      ))}
                    </div>
                  </Field>

                  {error && <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}

                  <Button type="submit" size="lg" className="press w-full" disabled={submitting}>
                    {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Create account and verify email'}
                  </Button>
                </div>
              )}

              {!tier && error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            </form>
          )}

          <p className="mt-6 text-center text-sm text-muted-foreground">
            {isSignIn ? 'New to Dynaxor?' : 'Already have an account?'}{' '}
            <button type="button" onClick={() => setMode(isSignIn ? 'signup' : 'signin')} className="font-medium text-primary hover:underline">
              {isSignIn ? 'Create an account' : 'Sign in'}
            </button>
          </p>
        </div>
      </main>
    </div>
  );
}
