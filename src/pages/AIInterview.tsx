import { useEffect, useMemo, useRef, useState } from 'react';
import { Navigation } from '@/components/Navigation';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Mic, Square, Volume2, Send, Loader2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/lib/auth';

interface Message { role: 'system' | 'assistant' | 'user'; content: string; ts?: string }

const useMediaRecorder = () => {
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const [recording, setRecording] = useState(false);

  const start = async () => {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const mr = new MediaRecorder(stream);
    chunksRef.current = [];
    mr.ondataavailable = (e) => e.data.size && chunksRef.current.push(e.data);
    mr.onstop = () => stream.getTracks().forEach(t => t.stop());
    mediaRecorderRef.current = mr;
    mr.start();
    setRecording(true);
  };

  const stop = async (): Promise<Blob> => {
    const mr = mediaRecorderRef.current;
    return new Promise((resolve) => {
      if (!mr) return resolve(new Blob());
      mr.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        setRecording(false);
        resolve(blob);
      };
      mr.stop();
    });
  };

  return { start, stop, recording };
};

export default function AIInterview() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [mode, setMode] = useState<'chat' | 'voice'>('chat');
  const [role, setRole] = useState('Software Engineer');
  const [jobDescription, setJobDescription] = useState('React, TypeScript, Node.js');
  const [questions, setQuestions] = useState<string[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const { start, stop, recording } = useMediaRecorder();
  const audioRef = useRef<HTMLAudioElement>(null);
  const sessionIdRef = useRef<string | null>(null);
  const candidateIdRef = useRef<string | null>(null);

  const progress = useMemo(() => {
    if (questions.length === 0) return 0;
    return Math.round(((currentIndex) / questions.length) * 100);
  }, [currentIndex, questions.length]);

  useEffect(() => {
    const load = async () => {
      // Ensure candidate exists for this user
      if (!user) return;
      const { data: existing } = await supabase
        .from('candidates')
        .select('id')
        .eq('user_id', user.id)
        .maybeSingle();
      if (existing?.id) {
        candidateIdRef.current = existing.id;
      } else {
        const { data: created, error } = await supabase
          .from('candidates')
          .insert({ name: user.user_metadata?.full_name || 'Candidate', email: user.email!, job_role: role, status: 'interview_scheduled', user_id: user.id })
          .select('id')
          .single();
        if (!error) candidateIdRef.current = created.id;
      }

      // Load HR questions by role, fallback to defaults
      const { data: qs } = await supabase
        .from('hr_questions')
        .select('question_text')
        .eq('role', role)
        .order('created_at', { ascending: true });
      if (qs && qs.length > 0) {
        setQuestions(qs.map(q => q.question_text));
      } else {
        setQuestions([
          'Tell me about your experience with React.',
          'Describe a challenging bug you fixed.',
          'How do you ensure code quality in TypeScript?',
          'Explain state management choices you prefer and why.',
          'Describe a system you designed end-to-end.'
        ]);
      }

      // Create interview session
      if (candidateIdRef.current) {
        const { data: session } = await supabase
          .from('interview_sessions')
          .insert({ candidate_id: candidateIdRef.current, mode, transcript: [] })
          .select('id')
          .single();
        sessionIdRef.current = session?.id ?? null;
      }
    };
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const askNext = async (assistantText: string) => {
    const ts = new Date().toISOString();
    setMessages((prev) => [...prev, { role: 'assistant', content: assistantText, ts }]);
    // Optional TTS
    try {
      setSpeaking(true);
      const resp = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/synthesize-speech`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}` },
        body: JSON.stringify({ text: assistantText })
      });
      if (resp.ok) {
        const buf = await resp.arrayBuffer();
        const blob = new Blob([buf], { type: 'audio/mpeg' });
        if (audioRef.current) {
          audioRef.current.src = URL.createObjectURL(blob);
          await audioRef.current.play().catch(() => {});
        }
      }
    } catch {}
    finally { setSpeaking(false); }
    await persistMessage('assistant', assistantText);
  };

  useEffect(() => {
    if (questions.length > 0 && currentIndex < questions.length && messages.length === 0) {
      askNext(`Question 1 of ${questions.length}: ${questions[0]}`);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [questions]);

  const persistMessage = async (role: 'assistant' | 'user', content: string) => {
    if (!sessionIdRef.current) return;
    // Fetch current transcript and append
    const { data: session } = await supabase.from('interview_sessions').select('transcript').eq('id', sessionIdRef.current).single();
    const updated = [ ...(session?.transcript || []), { role, content, ts: new Date().toISOString() } ];
    await supabase.from('interview_sessions').update({ transcript: updated }).eq('id', sessionIdRef.current);
  };

  const handleUserSubmit = async (text: string) => {
    if (!text.trim()) return;
    const nextIdx = Math.min(currentIndex + 1, questions.length);
    setMessages(prev => [...prev, { role: 'user', content: text, ts: new Date().toISOString() }]);
    setInput('');
    setCurrentIndex(nextIdx);
    await persistMessage('user', text);

    // Get assistant follow-up or proceed
    if (nextIdx < questions.length) {
      await askNext(`Question ${nextIdx + 1} of ${questions.length}: ${questions[nextIdx]}`);
      await persistMessage('assistant', `Question ${nextIdx + 1} of ${questions.length}: ${questions[nextIdx]}`);
    } else {
      // Evaluate transcript
      setLoading(true);
      try {
        const { data: session } = await supabase.from('interview_sessions').select('transcript').eq('id', sessionIdRef.current).single();
        const resp = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/evaluate-response`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}` },
          body: JSON.stringify({ transcript: session?.transcript || [], role, jobDescription })
        });
        const analysis = await resp.json();
        await supabase.from('interview_sessions').update({ analysis_json: analysis, end_time: new Date().toISOString() }).eq('id', sessionIdRef.current!);
        if (candidateIdRef.current) {
          // store summary/scores on candidate
          const scores = {
            technical: analysis.relevance ?? 0,
            communication: analysis.communication ?? 0,
            confidence: analysis.confidence ?? 0,
            overall_fit: analysis.overall_fit ?? 0
          };
          await supabase.from('candidates').update({
            scores,
            summary: analysis.summary ?? '',
            status: 'interview_completed'
          }).eq('id', candidateIdRef.current);
        }
        toast({ title: 'Interview Complete', description: 'AI analysis generated.' });
      } catch (e: any) {
        toast({ title: 'Error', description: e.message ?? 'Failed to analyze', variant: 'destructive' });
      } finally {
        setLoading(false);
      }
    }
  };

  const handleVoiceRecord = async () => {
    if (!recording) {
      try {
        await start();
      } catch (e: any) {
        toast({ title: 'Mic error', description: e.message, variant: 'destructive' });
      }
    } else {
      const blob = await stop();
      setLoading(true);
      try {
        const fd = new FormData();
        fd.append('file', blob, 'audio.webm');
        const resp = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/transcribe-audio`, {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}` },
          body: fd
        });
        const data = await resp.json();
        const text = data.text || '';
        await handleUserSubmit(text);
      } catch (e: any) {
        toast({ title: 'Transcription failed', description: e.message, variant: 'destructive' });
      } finally {
        setLoading(false);
      }
    }
  };

  return (
    <div className="min-h-screen bg-gradient-subtle">
      <Navigation />
      <div className="container mx-auto px-4 py-6 md:py-8">
        <div className="mb-4 md:mb-6">
          <h1 className="text-2xl md:text-4xl font-bold">AI Interview</h1>
          <p className="text-sm md:text-base text-muted-foreground">Answer questions in chat or voice. Fully mobile-friendly.</p>
        </div>

        <Card className="shadow-lg">
          <CardHeader className="space-y-2">
            <CardTitle className="flex items-center justify-between">
              <span>Interview Setup</span>
              <Badge variant="secondary">{currentIndex < questions.length ? `Question ${Math.min(currentIndex+1, questions.length)} of ${questions.length}` : 'Completed'}</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="text-sm font-medium">Role</label>
                <Input value={role} onChange={(e) => setRole(e.target.value)} placeholder="e.g. Software Engineer" />
              </div>
              <div>
                <label className="text-sm font-medium">Job Description</label>
                <Input value={jobDescription} onChange={(e) => setJobDescription(e.target.value)} placeholder="Key skills..." />
              </div>
            </div>

            <Tabs defaultValue={mode} onValueChange={(v) => setMode(v as any)}>
              <TabsList className="grid grid-cols-2 w-full">
                <TabsTrigger value="chat">Chat</TabsTrigger>
                <TabsTrigger value="voice">Voice</TabsTrigger>
              </TabsList>

              <TabsContent value="chat">
                <div className="space-y-3">
                  <div className="h-64 md:h-80 border rounded p-3 overflow-y-auto bg-background/30">
                    {messages.map((m, i) => (
                      <div key={i} className={`mb-2 ${m.role === 'user' ? 'text-right' : 'text-left'}`}>
                        <Badge variant={m.role === 'user' ? 'default' : 'secondary'}>{m.content}</Badge>
                      </div>
                    ))}
                    {loading && <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Processing...</div>}
                  </div>
                  <div className="flex gap-2">
                    <Textarea value={input} onChange={(e)=>setInput(e.target.value)} placeholder="Type your answer..." className="min-h-[48px]" />
                    <Button onClick={()=>handleUserSubmit(input)} disabled={loading || !input.trim()} className="shrink-0"><Send className="h-4 w-4" /></Button>
                  </div>
                </div>
              </TabsContent>

              <TabsContent value="voice">
                <div className="space-y-3">
                  <div className="h-64 md:h-80 border rounded p-3 overflow-y-auto bg-background/30">
                    {messages.map((m, i) => (
                      <div key={i} className={`mb-2 ${m.role === 'user' ? 'text-right' : 'text-left'}`}>
                        <Badge variant={m.role === 'user' ? 'default' : 'secondary'}>{m.content}</Badge>
                      </div>
                    ))}
                    {recording && <div className="text-sm text-muted-foreground">Listening…</div>}
                    {speaking && <div className="text-sm text-muted-foreground">Speaking…</div>}
                    {loading && <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Processing...</div>}
                  </div>
                  <div className="flex items-center gap-2">
                    <Button onClick={handleVoiceRecord} size="lg" className="flex-1 md:flex-none md:w-auto">
                      {recording ? (<><Square className="h-4 w-4 mr-2" /> Stop</>) : (<><Mic className="h-4 w-4 mr-2" /> Record</>)}
                    </Button>
                    <Button variant="outline" onClick={()=>{
                      const lastAssistant = messages.filter(m=>m.role==='assistant').slice(-1)[0]?.content || '';
                      if (lastAssistant) askNext(lastAssistant);
                    }} className="hidden md:inline-flex"><Volume2 className="h-4 w-4 mr-2"/> Replay</Button>
                    <audio ref={audioRef} className="hidden" />
                  </div>
                </div>
              </TabsContent>
            </Tabs>

            <div className="space-y-2">
              <label className="text-sm font-medium">Progress</label>
              <Progress value={progress} />
            </div>
          </CardContent>
        </Card>

        {currentIndex >= questions.length && (
          <Card className="shadow-lg mt-4">
            <CardHeader>
              <CardTitle>Results</CardTitle>
            </CardHeader>
            <CardContent>
              <ResultsPanel sessionId={sessionIdRef.current} />
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}

function ResultsPanel({ sessionId }: { sessionId: string | null }) {
  const [data, setData] = useState<any | null>(null);

  useEffect(() => {
    const load = async () => {
      if (!sessionId) return;
      const { data } = await supabase.from('interview_sessions').select('analysis_json').eq('id', sessionId).maybeSingle();
      setData(data?.analysis_json || null);
    };
    load();
  }, [sessionId]);

  if (!data) return <p className="text-muted-foreground text-sm">Awaiting analysis…</p>;

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div className="space-y-2">
        <div className="grid grid-cols-2 gap-2">
          <Metric label="Technical Fit" value={data.relevance} max={10} />
          <Metric label="Communication" value={data.communication} max={10} />
          <Metric label="Confidence" value={data.confidence} max={10} />
          <Metric label="Overall Fit" value={data.overall_fit} max={100} />
        </div>
        <div>
          <h3 className="font-semibold mb-1">AI Summary</h3>
          <p className="text-sm text-muted-foreground">{data.summary}</p>
        </div>
      </div>
      <div>
        <Button onClick={() => window.print()} className="w-full">Download / Print Report</Button>
      </div>
    </div>
  );
}

function Metric({ label, value, max }: { label: string; value: number; max: number }) {
  const pct = Math.round((Number(value || 0) / max) * 100);
  return (
    <Card>
      <CardHeader className="py-3">
        <CardTitle className="text-sm">{label}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-1">
        <div className="text-xl font-bold">{Number(value || 0)}{max===100? '%':''}</div>
        <Progress value={pct} />
      </CardContent>
    </Card>
  );
}
