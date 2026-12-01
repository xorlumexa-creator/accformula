import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import ReactMarkdown from 'react-markdown';
import {
  Bot, FileText, Image as ImageIcon, Loader2, Mic, Paperclip, Rocket, Send, Square, User, X,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useProjects } from '@/hooks/useProjects';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { callDesignGenerator } from '@/lib/designGenerator';
import { cn } from '@/lib/utils';

const DESIGN_GENERATOR_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/design-generator`;
const AUTH_HEADER = `Bearer ${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}`;

const MAX_FILE_MB = 20;
const MAX_TEXT_CHARS = 12000;
const TEXT_EXT = /\.(txt|md|csv|tsv|json|ya?ml|xml|log|ini|toml|py|ino|c|h|cpp|hpp|js|ts|tsx|jsx|html|css|sql|gcode)$/i;

interface Attachment {
  id: string;
  name: string;
  type: string;
  size: number;
  kind: 'image' | 'audio' | 'file';
  path?: string;
  previewUrl?: string;
  textExcerpt?: string;
  uploading: boolean;
}

interface ChatMsg {
  role: 'user' | 'assistant';
  /** what the AI receives */
  content: string;
  /** what the user sees (their own words, without the file excerpts) */
  display?: string;
  attachments?: Attachment[];
}

const prettySize = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);

// Streams the interview turn from design-generator and reports each text delta as it arrives.
async function streamInterview(chatMessages: { role: string; content: string }[], onChunk: (delta: string) => void): Promise<string> {
  const resp = await fetch(DESIGN_GENERATOR_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: AUTH_HEADER },
    body: JSON.stringify({ messages: chatMessages, mode: 'interview' }),
  });
  if (!resp.ok) {
    const errBody = await resp.json().catch(() => ({}));
    throw new Error(errBody.error || 'Chat failed');
  }
  const reader = resp.body?.getReader();
  const decoder = new TextDecoder();
  let full = '';
  let buffer = '';
  if (!reader) return full;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) continue;
      const data = trimmed.slice(5).trim();
      if (data === '[DONE]' || !data) continue;
      try {
        const json = JSON.parse(data);
        const delta = json.choices?.[0]?.delta?.content || '';
        if (delta) { full += delta; onChunk(delta); }
      } catch { /* ignore partial/incomplete SSE lines */ }
    }
  }
  return full;
}

/** Builds the text the AI sees for a message with attachments. Text files are included; images and binaries are named only. */
function toAiContent(text: string, attachments: Attachment[]) {
  const parts = [text.trim()];
  for (const a of attachments) {
    let line = `[Attached ${a.kind}: ${a.name} (${a.type || 'unknown type'}, ${prettySize(a.size)})]`;
    if (a.textExcerpt) line += `\n\`\`\`\n${a.textExcerpt}\n\`\`\``;
    else line += '\n(You cannot open this file. Do not guess what it contains; ask the user to describe the parts that matter.)';
    parts.push(line);
  }
  return parts.filter(Boolean).join('\n\n');
}

export default function NewProjectPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { profile, leaveProject, enterProject, refresh } = useProjects();
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [streaming, setStreaming] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [listening, setListening] = useState(false);
  const [pendingBrief, setPendingBrief] = useState<{ brief: any; history: ChatMsg[] } | null>(null);
  const chatRef = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const imageInput = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<any>(null);
  const baseInputRef = useRef('');
  const startedRef = useRef(false);

  useEffect(() => { leaveProject(); }, [leaveProject]);

  useEffect(() => {
    chatRef.current?.scrollTo({ top: chatRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages]);

  // Auto-start the interview once
  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    sendMessage('', [], true);
    return () => { recognitionRef.current?.stop?.(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---------- attachments ----------
  const addFiles = async (list: FileList | null, forceKind?: 'image') => {
    if (!list || !user) return;
    for (const file of Array.from(list)) {
      if (file.size > MAX_FILE_MB * 1024 * 1024) {
        toast({ title: `${file.name} is larger than ${MAX_FILE_MB} MB`, variant: 'destructive' });
        continue;
      }
      const kind: Attachment['kind'] = forceKind || file.type.startsWith('image/') ? 'image' : file.type.startsWith('audio/') ? 'audio' : 'file';
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const att: Attachment = {
        id, name: file.name, type: file.type, size: file.size, kind, uploading: true,
        previewUrl: kind === 'image' ? URL.createObjectURL(file) : undefined,
      };
      setAttachments((prev) => [...prev, att]);

      // text-like files are read so the AI can actually use them
      if (file.type.startsWith('text/') || TEXT_EXT.test(file.name)) {
        try { att.textExcerpt = (await file.text()).slice(0, MAX_TEXT_CHARS); } catch { /* unreadable, name only */ }
      }

      const safe = file.name.replace(/[^\w.\-]+/g, '_').slice(-80);
      const path = `${user.id}/${id}-${safe}`;
      const { error } = await supabase.storage.from('project-attachments').upload(path, file, { contentType: file.type || undefined });
      if (error) {
        toast({ title: `Could not upload ${file.name}`, description: error.message, variant: 'destructive' });
        setAttachments((prev) => prev.filter((a) => a.id !== id));
        continue;
      }
      setAttachments((prev) => prev.map((a) => (a.id === id ? { ...att, path, uploading: false } : a)));
    }
    if (fileInput.current) fileInput.current.value = '';
    if (imageInput.current) imageInput.current.value = '';
  };

  const removeAttachment = (id: string) => {
    setAttachments((prev) => {
      const gone = prev.find((a) => a.id === id);
      if (gone?.path) supabase.storage.from('project-attachments').remove([gone.path]);
      return prev.filter((a) => a.id !== id);
    });
  };

  // ---------- voice ----------
  const toggleVoice = () => {
    if (listening) { recognitionRef.current?.stop(); return; }
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) {
      toast({ title: 'Voice input is not supported in this browser', description: 'Try Chrome, Edge or Safari.', variant: 'destructive' });
      return;
    }
    const rec = new SR();
    rec.lang = navigator.language || 'en-US';
    rec.continuous = true;
    rec.interimResults = true;
    baseInputRef.current = input ? input.trimEnd() + ' ' : '';
    rec.onresult = (ev: any) => {
      let text = '';
      for (let i = 0; i < ev.results.length; i++) text += ev.results[i][0].transcript;
      setInput(baseInputRef.current + text);
    };
    rec.onerror = (ev: any) => {
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        toast({ title: 'Microphone permission was denied', variant: 'destructive' });
      }
      setListening(false);
    };
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    try { rec.start(); setListening(true); } catch { setListening(false); }
  };

  // ---------- chat ----------
  const sendMessage = async (text: string, files: Attachment[], isInit = false) => {
    if (streaming || generating) return;
    if (!isInit && !text.trim() && files.length === 0) return;
    if (files.some((f) => f.uploading)) { toast({ title: 'Wait for the files to finish uploading.' }); return; }

    recognitionRef.current?.stop?.();

    const userMsg: ChatMsg | null = isInit
      ? null
      : { role: 'user', content: toAiContent(text, files), display: text.trim(), attachments: files };
    const newMessages: ChatMsg[] = userMsg ? [...messages, userMsg] : [];

    if (userMsg) { setMessages(newMessages); setInput(''); setAttachments([]); }
    setStreaming(true);

    try {
      let liveFull = '';
      const full = await streamInterview(
        newMessages.map((m) => ({ role: m.role, content: m.content })),
        (chunk) => {
          liveFull += chunk;
          setMessages((prev) => {
            const last = prev[prev.length - 1];
            if (last?.role === 'assistant') return prev.map((m, i) => (i === prev.length - 1 ? { ...m, content: liveFull } : m));
            return [...prev, { role: 'assistant', content: liveFull }];
          });
        },
      );

      if (full.includes('GENERATE_BRIEF_NOW')) {
        const jsonMatch = full.match(/GENERATE_BRIEF_NOW\s*(\{[\s\S]*\})/);
        if (jsonMatch) {
          try {
            const briefData = JSON.parse(jsonMatch[1]);
            const cleanMsg = full.replace(/GENERATE_BRIEF_NOW[\s\S]*$/, '').trim();
            const history = [...newMessages, { role: 'assistant' as const, content: cleanMsg }];

            if (briefData.feasible === false) {
              setMessages((prev) => {
                const updated = [...prev];
                if (updated.length > 0 && updated[updated.length - 1].role === 'assistant') {
                  updated[updated.length - 1] = { ...updated[updated.length - 1], content: cleanMsg || "Here's what I found:" };
                }
                return [...updated, {
                  role: 'assistant',
                  content: `⚠️ **This might not be physically buildable.**\n\n${briefData.feasibilityReason || 'The requirements as described conflict with real-world physics or materials.'}\n\nYou can adjust the idea, or tell me to build it anyway and I'll proceed regardless.`,
                }];
              });
              setPendingBrief({ brief: briefData, history });
            } else {
              setMessages((prev) => {
                const updated = [...prev];
                if (updated.length > 0 && updated[updated.length - 1].role === 'assistant') {
                  updated[updated.length - 1] = { ...updated[updated.length - 1], content: cleanMsg || 'Great! Generating your full engineering package now...' };
                }
                return updated;
              });
              await handleGenerate(briefData);
            }
          } catch (e) {
            console.error('Failed to parse brief JSON:', e);
          }
        }
      }
    } catch (err: any) {
      toast({ title: err.message || 'Chat failed', variant: 'destructive' });
    }
    setStreaming(false);
  };

  const handleGenerate = async (briefData: any) => {
    if (!user) return;
    setGenerating(true);
    setMessages((prev) => [...prev, {
      role: 'assistant',
      content: '🚀 **Generating your build plan...** This includes your major assemblies, electronics, assembly sequence, and testing checklist. Individual part breakdowns are generated on the Parts page, one assembly at a time. Hold tight!',
    }]);

    try {
      const enrichedBrief = {
        ...briefData,
        cadSoftware: profile?.cad_software,
        experienceLevel: profile?.experience_level || briefData.userLevel,
        country: profile?.country,
      };

      // Stage 1 of 2: only the MACRO assemblies plus the electronics list are generated now.
      // Individual parts are generated later, per assembly, on the Parts page.
      const result = await callDesignGenerator('generate_macro_parts', {
        briefData: enrichedBrief,
        messages: [{ role: 'user', content: 'Generate the project plan now.' }],
      });

      const { data: projectData, error: projError } = await supabase.from('projects').insert({
        user_id: user.id,
        project_name: briefData.projectName || 'My Project',
        description: briefData.description || briefData.purpose || '',
        category: briefData.category || '',
        purpose: briefData.purpose || '',
        budget_range: briefData.budget || '',
        environment: briefData.environment || '',
        power_source: briefData.powerSource || '',
        control_method: briefData.controlMethod || '',
        microcontroller: briefData.microcontroller || '',
        has_3d_printer: briefData.has3dPrinter || false,
        target_weight: briefData.targetWeight || '',
        target_size: briefData.targetSize || '',
        budget_currency: briefData.budgetCurrency || 'USD',
        brief_json: enrichedBrief,
      }).select('id').single();
      if (projError) throw projError;

      if (result.macroParts?.length) {
        await supabase.from('project_macro_parts').insert(result.macroParts.map((m: any, i: number) => ({
          project_id: projectData.id, user_id: user.id, name: m.name || `Assembly ${i + 1}`,
          purpose: m.purpose || '', subsystem: m.subsystem || '', status: 'pending', sort_order: i,
        })));
      }

      if (result.electronics?.length) {
        await supabase.from('project_electronics').insert(result.electronics.map((e: any, i: number) => ({
          project_id: projectData.id, user_id: user.id, component_name: e.componentName || `Component ${i + 1}`,
          model_recommendation: e.modelRecommendation || '', where_to_buy: e.whereToBuy || '', price: e.price || 0,
          quantity: e.quantity || 1, purpose: e.purpose || '', dimensions: e.dimensions || '', sort_order: i,
        })));
      }

      const allMacroParts = result.macroParts || [];
      const taskInserts: any[] = [];
      let taskNum = 1;
      for (const macro of allMacroParts) {
        const name = macro.name || 'Assembly';
        taskInserts.push({ project_id: projectData.id, user_id: user.id, task_number: taskNum++, title: `Design ${name}`, estimated_hours: 2, phase: 2, sort_order: taskNum });
        taskInserts.push({ project_id: projectData.id, user_id: user.id, task_number: taskNum++, title: `Analyse ${name}`, estimated_hours: 1, phase: 3, sort_order: taskNum });
      }
      taskInserts.push({ project_id: projectData.id, user_id: user.id, task_number: taskNum++, title: 'Write Control Code', estimated_hours: 4, phase: 4, sort_order: taskNum });
      taskInserts.push({ project_id: projectData.id, user_id: user.id, task_number: taskNum++, title: 'Complete Assembly', estimated_hours: 3, phase: 5, sort_order: taskNum });
      taskInserts.push({ project_id: projectData.id, user_id: user.id, task_number: taskNum++, title: 'Test & Calibrate', estimated_hours: 2, phase: 6, sort_order: taskNum });
      await supabase.from('project_tasks').insert(taskInserts);

      const done = `✅ **Your project "${briefData.projectName}" has been created!** Opening its dashboard...`;
      if (result.feasibility) {
        const f = result.feasibility;
        const icon = (v: string) => (v === 'pass' ? '✅' : v === 'warning' ? '⚠️' : '❌');
        setMessages((prev) => [...prev, {
          role: 'assistant',
          content: `## 📊 Feasibility Scorecard\n\n| Check | Status |\n|---|---|\n| Physics | ${icon(f.physics)} |\n| Materials | ${icon(f.materials)} |\n| Buildability | ${icon(f.buildability)} |\n| Budget | ${icon(f.budget)} |\n| Safety | ${icon(f.safety)} |\n\n**Confidence:** ${f.confidence || 'Medium'}\n\n${f.issues?.length ? '**Issues:** ' + f.issues.join(', ') : ''}\n\n${done}`,
        }]);
      } else {
        setMessages((prev) => [...prev, { role: 'assistant', content: done }]);
      }

      await refresh();
      enterProject(projectData.id);
      setTimeout(() => navigate(`/project/${projectData.id}`), 2200);
    } catch (err: any) {
      toast({ title: err.message || 'Generation failed', variant: 'destructive' });
      setMessages((prev) => [...prev, { role: 'assistant', content: '❌ Something went wrong during generation. Please try again.' }]);
    }
    setGenerating(false);
  };

  const buildAnyway = () => {
    if (!pendingBrief) return;
    const { brief } = pendingBrief;
    setPendingBrief(null);
    setMessages((prev) => [...prev, { role: 'user', content: 'Build it anyway.' }]);
    handleGenerate(brief);
  };

  const refineIdea = () => {
    setPendingBrief(null);
    setMessages((prev) => [...prev, { role: 'assistant', content: "No problem. Tell me what you'd like to change about the idea." }]);
  };

  const busy = streaming || generating || !!pendingBrief;
  const canSend = !busy && (input.trim().length > 0 || attachments.length > 0) && !attachments.some((a) => a.uploading);

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4" style={{ height: 'calc(100dvh - 8.5rem)' }}>
      <div className="reveal flex shrink-0 items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10">
          <Rocket className="h-5 w-5 text-primary" />
        </div>
        <div>
          <h1 className="text-2xl font-medium">New project</h1>
          <p className="text-sm text-muted-foreground">Chat with Dynaxor. Type, speak, or attach files and images.</p>
        </div>
      </div>

      <div ref={chatRef} className="flex-1 space-y-3 overflow-y-auto rounded-2xl border border-border bg-card p-4 shadow-sm">
        {messages.length === 0 && (
          <div className="flex h-full items-center justify-center text-muted-foreground">
            <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Starting interview...
          </div>
        )}
        {messages.map((msg, i) => (
          <div key={i} className={cn('animate-pop flex gap-2', msg.role === 'user' ? 'justify-end' : 'justify-start')}>
            {msg.role === 'assistant' && (
              <div className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/10">
                <Bot className="h-4 w-4 text-primary" />
              </div>
            )}
            <div className={cn('max-w-[85%] rounded-2xl px-4 py-3 text-sm', msg.role === 'user' ? 'bg-primary text-primary-foreground' : 'prose prose-sm max-w-none bg-secondary/60 dark:prose-invert')}>
              {msg.role === 'assistant' ? (
                <ReactMarkdown>{msg.content}</ReactMarkdown>
              ) : (
                <>
                  {(msg.display ?? msg.content) && <p className="whitespace-pre-wrap">{msg.display ?? msg.content}</p>}
                  {msg.attachments && msg.attachments.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {msg.attachments.map((a) =>
                        a.previewUrl ? (
                          <img key={a.id} src={a.previewUrl} alt={a.name} className="h-20 w-20 rounded-lg object-cover" />
                        ) : (
                          <span key={a.id} className="inline-flex items-center gap-1.5 rounded-lg bg-black/15 px-2.5 py-1.5 text-xs">
                            <FileText className="h-3.5 w-3.5" /> {a.name}
                          </span>
                        ),
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
            {msg.role === 'user' && (
              <div className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-secondary">
                <User className="h-4 w-4" />
              </div>
            )}
          </div>
        ))}
        {streaming && (
          <div className="flex items-center gap-2 pl-9 text-xs text-muted-foreground">
            <span className="flex gap-1">
              {[0, 1, 2].map((d) => <span key={d} className="h-1.5 w-1.5 rounded-full bg-primary" style={{ animation: 'dx-dots 1s infinite', animationDelay: `${d * 0.18}s` }} />)}
            </span>
            Thinking
          </div>
        )}
      </div>

      {pendingBrief && !generating && (
        <div className="flex shrink-0 gap-2">
          <Button variant="outline" className="press flex-1" onClick={refineIdea}>Let's adjust it</Button>
          <Button className="press flex-1" onClick={buildAnyway}>Build anyway</Button>
        </div>
      )}

      {/* Composer */}
      <div className="shrink-0 rounded-2xl border border-border bg-card p-2 shadow-sm focus-within:ring-2 focus-within:ring-ring/40">
        {attachments.length > 0 && (
          <div className="flex flex-wrap gap-2 px-2 pb-2 pt-1">
            {attachments.map((a) => (
              <span key={a.id} className="animate-pop inline-flex items-center gap-2 rounded-lg border border-border bg-background py-1 pl-1 pr-2 text-xs">
                {a.previewUrl ? <img src={a.previewUrl} alt="" className="h-8 w-8 rounded object-cover" /> : <span className="flex h-8 w-8 items-center justify-center rounded bg-primary/10"><FileText className="h-4 w-4 text-primary" /></span>}
                <span className="max-w-[9rem] truncate">{a.name}</span>
                {a.uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : (
                  <button type="button" onClick={() => removeAttachment(a.id)} aria-label={`Remove ${a.name}`} className="rounded p-0.5 text-muted-foreground hover:text-destructive"><X className="h-3.5 w-3.5" /></button>
                )}
              </span>
            ))}
          </div>
        )}

        <div className="flex items-end gap-1.5">
          <input ref={fileInput} type="file" multiple className="hidden" onChange={(e) => addFiles(e.target.files)} />
          <input ref={imageInput} type="file" accept="image/*" multiple className="hidden" onChange={(e) => addFiles(e.target.files, 'image')} />

          <Button type="button" variant="ghost" size="icon" disabled={busy} onClick={() => fileInput.current?.click()} aria-label="Attach files" title="Attach any file" className="press shrink-0">
            <Paperclip className="h-5 w-5" />
          </Button>
          <Button type="button" variant="ghost" size="icon" disabled={busy} onClick={() => imageInput.current?.click()} aria-label="Attach images" title="Attach an image" className="press shrink-0">
            <ImageIcon className="h-5 w-5" />
          </Button>

          <Textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (canSend) sendMessage(input, attachments); } }}
            placeholder={generating ? 'Generating your build plan...' : listening ? 'Listening...' : 'Describe your project...'}
            disabled={streaming || generating || !!pendingBrief}
            rows={1}
            className="max-h-40 min-h-[40px] flex-1 resize-none border-0 bg-transparent px-2 py-2.5 shadow-none focus-visible:ring-0"
          />

          <Button
            type="button" variant={listening ? 'destructive' : 'ghost'} size="icon" disabled={busy}
            onClick={toggleVoice} aria-label={listening ? 'Stop voice input' : 'Start voice input'} title="Speak your idea"
            className={cn('press shrink-0', listening && 'animate-pulse')}
          >
            {listening ? <Square className="h-4 w-4" /> : <Mic className="h-5 w-5" />}
          </Button>
          <Button type="button" size="icon" onClick={() => sendMessage(input, attachments)} disabled={!canSend} aria-label="Send" className="press shrink-0">
            {streaming || generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          </Button>
        </div>
      </div>
    </div>
  );
}
