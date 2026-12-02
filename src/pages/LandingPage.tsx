import { Link } from 'react-router-dom';
import {
  Check, ArrowRight, Sparkles, Zap, Shield, FileOutput,
  Cpu, Boxes, MessageSquare, Gauge,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import Logo from '@/components/Logo';
import ThemeToggle from '@/components/ThemeToggle';

// Same three tiers/prices as PricingPage.tsx — kept in sync manually since
// this page and PricingPage.tsx are separate files; if you change pricing,
// update both.
const plans = [
  {
    name: 'Basic', price: 20, badge: null,
    features: ['1 active project', 'All core features', 'Gemini Flash AI', 'Community support', 'CAD Analysis'],
  },
  {
    name: 'Pro', price: 40, badge: 'Most Popular',
    features: ['3 active projects', 'Priority analysis queue', 'Gemini Pro AI', 'Email support', 'FEA Analysis'],
  },
  {
    name: 'Elite', price: 80, badge: 'Best Value',
    features: ['Unlimited projects', 'Advanced Gemini Pro analysis', 'Priority support', 'API access', 'Advanced FEA analysis'],
  },
];

const features = [
  { icon: Sparkles, title: 'Describe, don’t draft', desc: 'Tell it what you need in plain language — Dynaxor generates real, parametric CAD geometry from your description.' },
  { icon: Gauge, title: 'Real physics, not guesses', desc: 'Solid tetrahedral FEM, fatigue, fracture, and thermal analysis run before you ever touch Ansys.' },
  { icon: Boxes, title: 'Self-healing design loop', desc: 'Failed a check? Dynaxor reads the failure and regenerates a corrected design automatically.' },
  { icon: FileOutput, title: 'Export, ready to manufacture', desc: 'STEP for Ansys/SolidWorks, DXF for laser-cutting and CNC shops — not locked into one format.' },
  { icon: Cpu, title: 'Assembly-aware', desc: 'Analyze how multiple parts fit and interact, not just one component in isolation.' },
  { icon: MessageSquare, title: 'Iterate by conversation', desc: 'Refine your design by talking through changes, the same way you’d brief a colleague.' },
];

// The brand line, turned into the three stages of the product.
const stages = [
  { name: 'Design', text: 'Describe a part in plain language and get parametric CAD geometry back.', accent: false },
  { name: 'Simulate', text: 'FEM, fatigue and thermal checks run before you export a single file.', accent: false },
  { name: 'Innovate', text: 'Refine by conversation, check assemblies, and hand off STEP or DXF.', accent: true },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen text-foreground overflow-x-hidden">
      {/* Nav */}
      <nav className="sticky top-0 z-40 border-b border-border/60 bg-background/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-2.5">
          <Link to="/" aria-label="Dynaxor home">
            <Logo className="h-12" />
          </Link>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Link to="/auth">
              <Button variant="ghost" size="sm">Sign in</Button>
            </Link>
            <Link to="/auth?mode=signup">
              <Button size="sm">Get started</Button>
            </Link>
          </div>
        </div>
      </nav>

      {/* Hero */}
      <section className="gradient-hero">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 pb-20 pt-16 lg:grid-cols-[1.1fr_0.9fr] lg:pt-24">
          <div className="reveal">
            <Badge variant="outline" className="mb-6 border-primary/50 text-primary">
              AI-native engineering, from prompt to part
            </Badge>
            <h1 className="text-4xl font-semibold leading-[1.08] md:text-6xl">
              Design, simulate and build hardware in one workspace.
            </h1>
            <p className="mt-6 max-w-xl text-lg text-muted-foreground">
              Dynaxor turns a plain-language description into real CAD geometry, runs structural
              analysis before you spend a dollar on simulation software, and hands off a
              manufacturing-ready file when it’s done.
            </p>
            <div className="mt-10 flex flex-col items-start gap-3 sm:flex-row sm:items-center">
              <Link to="/auth?mode=signup">
                <Button size="lg" className="gap-2 px-8">
                  Start building free <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <a href="#plans">
                <Button size="lg" variant="outline" className="px-8">See plans</Button>
              </a>
            </div>
          </div>

          {/* The tagline as a structure: three stages, the last one in the accent colour (as in the logo) */}
          <ol className="reveal gradient-card divide-y divide-border/70 overflow-hidden rounded-2xl border border-border" style={{ '--i': 2 } as React.CSSProperties}>
            {stages.map((s) => (
              <li key={s.name} className="flex gap-4 p-6">
                <span
                  aria-hidden
                  className={`mt-1 h-10 w-1 shrink-0 rounded-full ${s.accent ? 'bg-primary' : 'bg-muted-foreground/40'}`}
                />
                <div>
                  <h2 className={`text-xl font-semibold ${s.accent ? 'text-primary' : ''}`}>{s.name}</h2>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{s.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Features */}
      <section className="mx-auto max-w-6xl px-4 py-16">
        <div className="mb-12 max-w-2xl">
          <h2 className="text-3xl font-semibold">Everything between an idea and a real part</h2>
          <p className="mt-2 text-muted-foreground">Not a CAD editor. An engineering loop.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((f, i) => (
            <div key={f.title} className="reveal lift gradient-card rounded-xl border border-border/70 p-6" style={{ '--i': i } as React.CSSProperties}>
              <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10">
                <f.icon className="h-5 w-5 text-primary" />
              </div>
              <h3 className="mb-1.5 font-semibold">{f.title}</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Trust strip */}
      <section className="border-y border-border/70 bg-secondary/50">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-10 gap-y-4 px-4 py-8 text-sm text-muted-foreground">
          <div className="flex items-center gap-2"><Shield className="h-4 w-4 text-primary" /> Sandboxed AI code execution</div>
          <div className="flex items-center gap-2"><Zap className="h-4 w-4 text-primary" /> Real CalculiX FEM solver</div>
          <div className="flex items-center gap-2"><FileOutput className="h-4 w-4 text-primary" /> STEP + DXF export</div>
        </div>
      </section>

      {/* Plans */}
      <section id="plans" className="mx-auto max-w-4xl px-4 py-20">
        <div className="mb-12 text-center">
          <h2 className="text-3xl font-semibold">Choose your plan</h2>
          <p className="mt-2 text-muted-foreground">Every plan includes a 7-day free trial. Cancel anytime.</p>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {plans.map((plan, i) => (
            <div
              key={plan.name}
              style={{ '--i': i } as React.CSSProperties}
              className={`reveal lift flex flex-col rounded-xl border bg-card p-6 ${
                plan.name === 'Pro' ? 'border-primary/60 ring-1 ring-primary/25 glow-accent' : 'border-border/70'
              }`}
            >
              <div className="mb-4">
                <div className="mb-1 flex items-center gap-2">
                  <h3 className="text-xl font-semibold">{plan.name}</h3>
                  {plan.badge && (
                    <Badge variant="outline" className="border-primary/50 text-xs text-primary">
                      {plan.badge}
                    </Badge>
                  )}
                </div>
                <div className="flex items-baseline gap-1">
                  <span className="text-3xl font-bold text-primary">${plan.price}</span>
                  <span className="text-sm text-muted-foreground">/month</span>
                </div>
              </div>
              <ul className="mb-6 flex-1 space-y-2">
                {plan.features.map((f) => (
                  <li key={f} className="flex items-start gap-2 text-sm">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
              <Link to="/auth?mode=signup">
                <Button variant={plan.name === 'Pro' ? 'default' : 'outline'} className="w-full">
                  Get started
                </Button>
              </Link>
            </div>
          ))}
        </div>
      </section>

      {/* Final CTA */}
      <section className="gradient-hero border-t border-border/70">
        <div className="mx-auto max-w-2xl px-4 py-20 text-center">
          <h2 className="mb-4 text-3xl font-semibold">Go from prompt to Ansys-ready part.</h2>
          <p className="mb-8 text-muted-foreground">No CAD background required to start.</p>
          <Link to="/auth?mode=signup">
            <Button size="lg" className="gap-2 px-8">
              Create your account <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
        </div>
      </section>

      <footer className="border-t border-border/70 py-8 text-center text-xs text-muted-foreground">
        © {new Date().getFullYear()} Dynaxor. All rights reserved.
      </footer>
    </div>
  );
}
