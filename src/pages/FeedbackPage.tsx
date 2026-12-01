import { useEffect, useState } from 'react';
import { Bug, CheckCircle2, HelpCircle, Heart, Lightbulb, Loader2, MessageCircleHeart, Send, Star } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useProjects } from '@/hooks/useProjects';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

const CATEGORIES = [
  { value: 'idea', label: 'Idea', icon: Lightbulb },
  { value: 'bug', label: 'Bug', icon: Bug },
  { value: 'praise', label: 'Praise', icon: Heart },
  { value: 'question', label: 'Question', icon: HelpCircle },
  { value: 'other', label: 'Other', icon: MessageCircleHeart },
] as const;

interface Row { id: string; category: string; rating: number | null; message: string; created_at: string }

export default function FeedbackPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const { activeProject } = useProjects();
  const [category, setCategory] = useState<string>('idea');
  const [rating, setRating] = useState<number | null>(null);
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [history, setHistory] = useState<Row[]>([]);

  const loadHistory = async () => {
    if (!user) return;
    const { data } = await supabase.from('feedback').select('id,category,rating,message,created_at')
      .eq('user_id', user.id).order('created_at', { ascending: false }).limit(8);
    setHistory((data ?? []) as Row[]);
  };
  useEffect(() => { loadHistory(); }, [user]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || message.trim().length < 3) return;
    setSending(true);
    const { error } = await supabase.from('feedback').insert({
      user_id: user.id,
      project_id: activeProject?.id ?? null,
      category, rating, message: message.trim(), page: window.location.pathname,
    });
    setSending(false);
    if (error) { toast({ title: error.message, variant: 'destructive' }); return; }
    setSent(true); setMessage(''); setRating(null);
    loadHistory();
    setTimeout(() => setSent(false), 3500);
  };

  return (
    <div className="mx-auto max-w-2xl space-y-8">
      <header className="reveal">
        <h1 className="text-3xl font-medium">Feedback</h1>
        <p className="mt-1 text-sm text-muted-foreground">Tell us what works, what breaks and what you wish Dynaxor could do.</p>
      </header>

      <form onSubmit={submit} className="reveal space-y-5 rounded-2xl border border-border bg-card p-6 shadow-sm" style={{ '--i': 1 } as React.CSSProperties}>
        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map(({ value, label, icon: Icon }) => (
            <button
              key={value} type="button" aria-pressed={category === value} onClick={() => setCategory(value)}
              className={cn('press inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-sm font-medium transition-all',
                category === value ? 'border-primary bg-primary/10 text-primary' : 'border-border text-muted-foreground hover:border-primary/50 hover:text-foreground')}
            >
              <Icon className="h-4 w-4" /> {label}
            </button>
          ))}
        </div>

        <div>
          <p className="mb-2 text-sm font-medium">How is Dynaxor working for you?</p>
          <div className="flex gap-1" role="radiogroup" aria-label="Rating">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} star${n > 1 ? 's' : ''}`}
                onClick={() => setRating(rating === n ? null : n)} className="press rounded p-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <Star className={cn('h-7 w-7 transition-all', rating !== null && n <= rating ? 'scale-110 fill-orange-400 text-orange-400' : 'text-muted-foreground/50')} />
              </button>
            ))}
          </div>
        </div>

        <Textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={5} maxLength={4000} placeholder="Write your feedback here..." />
        {activeProject && <p className="text-xs text-muted-foreground">This will be linked to your project “{activeProject.project_name}”.</p>}

        <Button type="submit" disabled={sending || message.trim().length < 3} className="press gap-2">
          {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : sent ? <CheckCircle2 className="animate-pop h-4 w-4" /> : <Send className="h-4 w-4" />}
          {sent ? 'Thank you!' : 'Send feedback'}
        </Button>
      </form>

      {history.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-medium">Your recent feedback</h2>
          {history.map((r, i) => (
            <div key={r.id} className="reveal rounded-xl border border-border bg-card p-4" style={{ '--i': i + 1 } as React.CSSProperties}>
              <div className="mb-1 flex items-center justify-between text-xs text-muted-foreground">
                <span className="rounded-full bg-primary/10 px-2 py-0.5 font-medium capitalize text-primary">{r.category}</span>
                <span>{new Date(r.created_at).toLocaleDateString()}</span>
              </div>
              <p className="whitespace-pre-wrap text-sm">{r.message}</p>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
