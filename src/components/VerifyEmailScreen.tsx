import { useEffect, useState } from 'react';
import { MailCheck, RefreshCw, ArrowLeft } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import Logo from '@/components/Logo';
import ThemeToggle from '@/components/ThemeToggle';

interface Props {
  email: string;
  /** Called for "use a different email" (sign-up screen) or "sign out" (signed-in but unverified). */
  onBack: () => void;
  backLabel?: string;
}

/** Shown after sign-up, and for any signed-in account whose email isn't verified yet. */
export default function VerifyEmailScreen({ email, onBack, backLabel = 'Use a different email' }: Props) {
  const { toast } = useToast();
  const [cooldown, setCooldown] = useState(30);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const resend = async () => {
    setSending(true);
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email,
      options: { emailRedirectTo: window.location.origin },
    });
    setSending(false);
    if (error) {
      toast({ title: error.message, variant: 'destructive' });
    } else {
      toast({ title: 'Verification email sent again.' });
      setCooldown(45);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center p-4">
      <ThemeToggle className="absolute right-4 top-4" />
      <div className="animate-page-in w-full max-w-md rounded-2xl border border-border bg-card p-8 text-center shadow-lg">
        <Logo className="mx-auto h-20" />
        <div className="animate-pop mx-auto mt-8 flex h-16 w-16 items-center justify-center rounded-full bg-primary/10">
          <MailCheck className="h-8 w-8 text-primary" />
        </div>
        <h1 className="mt-5 text-2xl font-semibold">Verify your email</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          We sent a verification link to <span className="font-medium text-foreground">{email}</span>.
          Open it and you will land straight on your dashboard.
        </p>
        <div className="mt-6 space-y-2">
          <Button onClick={resend} disabled={sending || cooldown > 0} variant="outline" className="w-full gap-2">
            <RefreshCw className={`h-4 w-4 ${sending ? 'animate-spin' : ''}`} />
            {cooldown > 0 ? `Resend email in ${cooldown}s` : 'Resend verification email'}
          </Button>
          <Button onClick={onBack} variant="ghost" className="w-full gap-2">
            <ArrowLeft className="h-4 w-4" /> {backLabel}
          </Button>
        </div>
        <p className="mt-5 text-xs text-muted-foreground">Can't find it? Check your spam folder.</p>
      </div>
    </div>
  );
}
