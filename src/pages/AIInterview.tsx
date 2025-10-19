// import { useEffect, useMemo, useRef, useState, useCallback } from 'react';
// import { Navigation } from '@/components/Navigation';
// import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
// import { Button } from '@/components/ui/button';
// import { Input } from '@/components/ui/input';
// import { Textarea } from '@/components/ui/textarea';
// import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
// import { Badge } from '@/components/ui/badge';
// import { Progress } from '@/components/ui/progress';
// import { Mic, Square, Volume2, Send, Loader2, Play, Pause, RotateCcw } from 'lucide-react';
// import { useToast } from '@/hooks/use-toast';
// import { supabase } from '@/integrations/supabase/client';
// import { useAuth } from '@/lib/auth';

// // Web Speech API types
// declare global {
//   interface Window {
//     SpeechRecognition: new () => SpeechRecognition;
//     webkitSpeechRecognition: new () => SpeechRecognition;
//   }
// }

// interface SpeechRecognition extends EventTarget {
//   continuous: boolean;
//   interimResults: boolean;
//   lang: string;
//   start(): void;
//   stop(): void;
//   onresult: ((event: SpeechRecognitionEvent) => void) | null;
//   onerror: ((event: SpeechRecognitionErrorEvent) => void) | null;
//   onend: (() => void) | null;
// }

// interface SpeechRecognitionEvent extends Event {
//   resultIndex: number;
//   results: SpeechRecognitionResultList;
// }

// interface SpeechRecognitionResultList {
//   length: number;
//   item(index: number): SpeechRecognitionResult;
//   [index: number]: SpeechRecognitionResult;
// }

// interface SpeechRecognitionResult {
//   length: number;
//   item(index: number): SpeechRecognitionAlternative;
//   [index: number]: SpeechRecognitionAlternative;
//   isFinal: boolean;
// }

// interface SpeechRecognitionAlternative {
//   transcript: string;
//   confidence: number;
// }

// interface SpeechRecognitionErrorEvent extends Event {
//   error: string;
//   message: string;
// }

// interface Message { role: 'system' | 'assistant' | 'user'; content: string; ts?: string }

// interface VoiceInterviewState {
//   isActive: boolean;
//   isListening: boolean;
//   isSpeaking: boolean;
//   currentQuestion: number;
//   conversationHistory: Message[];
//   isPaused: boolean;
// }

// const useMediaRecorder = () => {
//   const mediaRecorderRef = useRef<MediaRecorder | null>(null);
//   const chunksRef = useRef<Blob[]>([]);
//   const [recording, setRecording] = useState(false);
//   const streamRef = useRef<MediaStream | null>(null);

//   const start = async () => {
//     try {
//       // Check if getUserMedia is supported
//       if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
//         throw new Error('Microphone access not supported in this browser');
//       }
      
//       const stream = await navigator.mediaDevices.getUserMedia({ 
//         audio: { 
//           echoCancellation: true,
//           noiseSuppression: true,
//           autoGainControl: true,
//           sampleRate: 44100
//         } 
//       });
//       streamRef.current = stream;
      
//       // Check if MediaRecorder is supported
//       if (!window.MediaRecorder) {
//         throw new Error('Audio recording not supported in this browser');
//       }
      
//       const mr = new MediaRecorder(stream, { mimeType: 'audio/webm;codecs=opus' });
//       chunksRef.current = [];
//       mr.ondataavailable = (e) => e.data.size && chunksRef.current.push(e.data);
//       mr.onstop = () => {
//         stream.getTracks().forEach(t => t.stop());
//         streamRef.current = null;
//       };
//       mediaRecorderRef.current = mr;
//       mr.start();
//       setRecording(true);
//     } catch (error: any) {
//       console.error('Error starting media recorder:', error);
      
//       // Provide specific error messages
//       if (error.name === 'NotAllowedError') {
//         throw new Error('Microphone access denied. Please allow microphone access and try again.');
//       } else if (error.name === 'NotFoundError') {
//         throw new Error('No microphone found. Please connect a microphone and try again.');
//       } else if (error.name === 'NotSupportedError') {
//         throw new Error('Audio recording not supported in this browser. Please use a modern browser.');
//       } else {
//         throw new Error(`Failed to access microphone: ${error.message}`);
//       }
//     }
//   };

//   const stop = async (): Promise<Blob> => {
//     const mr = mediaRecorderRef.current;
//     return new Promise((resolve) => {
//       if (!mr) return resolve(new Blob());
//       mr.onstop = () => {
//         const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
//         setRecording(false);
//         resolve(blob);
//       };
//       mr.stop();
//     });
//   };

//   const cleanup = () => {
//     if (streamRef.current) {
//       streamRef.current.getTracks().forEach(track => track.stop());
//       streamRef.current = null;
//     }
//     setRecording(false);
//   };

//   return { start, stop, recording, cleanup };
// };

// export default function AIInterview() {
//   const { user } = useAuth();
//   const { toast } = useToast();
//   const [mode, setMode] = useState<'chat' | 'voice'>('chat');
//   const [role, setRole] = useState('Software Engineer');
//   const [jobDescription, setJobDescription] = useState('React, TypeScript, Node.js');
//   const [questions, setQuestions] = useState<string[]>([]);
//   const [currentIndex, setCurrentIndex] = useState(0);
//   const [messages, setMessages] = useState<Message[]>([]);
//   const [input, setInput] = useState('');
//   const [loading, setLoading] = useState(false);
//   const [speaking, setSpeaking] = useState(false);
//   const { start, stop, recording, cleanup } = useMediaRecorder();
//   const audioRef = useRef<HTMLAudioElement>(null);
//   const sessionIdRef = useRef<string | null>(null);
//   const candidateIdRef = useRef<string | null>(null);
  
//   // Voice interview state
//   const [voiceState, setVoiceState] = useState<VoiceInterviewState>({
//     isActive: false,
//     isListening: false,
//     isSpeaking: false,
//     currentQuestion: 0,
//     conversationHistory: [],
//     isPaused: false
//   });
  
//   // Voice activity detection
//   const voiceActivityTimeoutRef = useRef<NodeJS.Timeout | null>(null);
//   const isProcessingRef = useRef(false);
  
//   // Web Speech API for real-time transcription
//   const recognitionRef = useRef<SpeechRecognition | null>(null);
//   const [isWebSpeechSupported, setIsWebSpeechSupported] = useState(false);

//   const progress = useMemo(() => {
//     if (questions.length === 0) return 0;
//     return Math.round(((currentIndex) / questions.length) * 100);
//   }, [currentIndex, questions.length]);

//   const handleWebSpeechResult = useCallback(async (transcript: string) => {
//     if (!transcript.trim() || isProcessingRef.current) return;
    
//     isProcessingRef.current = true;
    
//     try {
//       const userMessage: Message = {
//         role: 'user',
//         content: transcript,
//         ts: new Date().toISOString()
//       };
      
//       setMessages(prev => [...prev, userMessage]);
//       setVoiceState(prev => ({
//         ...prev,
//         conversationHistory: [...prev.conversationHistory, userMessage]
//       }));
      
//       await persistMessage('user', transcript);
      
//       // Check for interview completion keywords
//       const completionKeywords = ['thank you', 'end interview', 'that\'s all', 'finished', 'done'];
//       const shouldEnd = completionKeywords.some(keyword => 
//         transcript.toLowerCase().includes(keyword)
//       );
      
//       if (shouldEnd || voiceState.currentQuestion >= questions.length) {
//         // End interview
//         const closingMessage = "Thank you for your time! The interview is now complete. We'll review your responses and get back to you soon.";
//         await speakText(closingMessage);
        
//         const closingMsg: Message = {
//           role: 'assistant',
//           content: closingMessage,
//           ts: new Date().toISOString()
//         };
        
//         setMessages(prev => [...prev, closingMsg]);
//         setVoiceState(prev => ({
//           ...prev,
//           isActive: false,
//           conversationHistory: [...prev.conversationHistory, closingMsg]
//         }));
        
//         await persistMessage('assistant', closingMessage);
//         await handleInterviewCompletion();
//         return;
//       }
      
//       // Generate AI response
//       const nextQuestionIndex = Math.min(voiceState.currentQuestion, questions.length - 1);
//       const currentQuestionText = questions[nextQuestionIndex];
      
//       const prompt = `The candidate just answered: "${transcript}" 
      
//       Current question was: "${currentQuestionText}"
      
//       Please provide a brief follow-up comment or ask the next question. Keep it conversational and natural.`;
      
//       const aiResponse = await generateAIResponse(prompt, voiceState.conversationHistory);
      
//       const assistantMessage: Message = {
//         role: 'assistant',
//         content: aiResponse,
//         ts: new Date().toISOString()
//       };
      
//       setMessages(prev => [...prev, assistantMessage]);
//       setVoiceState(prev => ({
//         ...prev,
//         conversationHistory: [...prev.conversationHistory, assistantMessage],
//         currentQuestion: prev.currentQuestion + 1
//       }));
      
//       await persistMessage('assistant', aiResponse);
//       await speakText(aiResponse);
      
//     } catch (error) {
//       console.error('Web Speech processing error:', error);
//       toast({
//         title: 'Processing Error',
//         description: 'An error occurred while processing your speech. Please try again.',
//         variant: 'destructive'
//       });
//     } finally {
//       isProcessingRef.current = false;
//     }
//   }, [voiceState, questions, speakText, generateAIResponse, persistMessage, toast, handleInterviewCompletion]);

//   // Initialize Web Speech API
//   useEffect(() => {
//     if (typeof window !== 'undefined') {
//       const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
//       if (SpeechRecognition) {
//         try {
//           setIsWebSpeechSupported(true);
//           const recognition = new SpeechRecognition();
//           recognition.continuous = true;
//           recognition.interimResults = true;
//           recognition.lang = 'en-US';
          
//           recognition.onresult = (event) => {
//             let finalTranscript = '';
//             let interimTranscript = '';
            
//             for (let i = event.resultIndex; i < event.results.length; i++) {
//               const transcript = event.results[i][0].transcript;
//               if (event.results[i].isFinal) {
//                 finalTranscript += transcript;
//               } else {
//                 interimTranscript += transcript;
//               }
//             }
            
//             // Process final transcript
//             if (finalTranscript && voiceState.isActive && !voiceState.isPaused) {
//               handleWebSpeechResult(finalTranscript);
//             }
//           };
          
//           recognition.onerror = (event) => {
//             console.error('Speech recognition error:', event.error);
            
//             // Handle different error types
//             if (event.error === 'no-speech') {
//               // Restart recognition after a short delay
//               setTimeout(() => {
//                 if (voiceState.isActive && !voiceState.isPaused) {
//                   recognition.start();
//                 }
//               }, 1000);
//             } else if (event.error === 'not-allowed') {
//               toast({
//                 title: 'Microphone Access Denied',
//                 description: 'Please allow microphone access for speech recognition to work.',
//                 variant: 'destructive'
//               });
//             } else if (event.error === 'network') {
//               toast({
//                 title: 'Network Error',
//                 description: 'Speech recognition requires an internet connection.',
//                 variant: 'destructive'
//               });
//             }
//           };
          
//           recognition.onend = () => {
//             // Restart recognition if interview is still active
//             if (voiceState.isActive && !voiceState.isPaused) {
//               setTimeout(() => {
//                 try {
//                   recognition.start();
//                 } catch (error) {
//                   console.error('Error restarting speech recognition:', error);
//                 }
//               }, 100);
//             }
//           };
          
//           recognitionRef.current = recognition;
//         } catch (error) {
//           console.error('Error initializing speech recognition:', error);
//           setIsWebSpeechSupported(false);
//         }
//       } else {
//         console.log('Speech recognition not supported in this browser');
//         setIsWebSpeechSupported(false);
//       }
//     }
//   }, [toast]);

//   const persistMessage = async (role: 'assistant' | 'user', content: string) => {
//     if (!sessionIdRef.current) return;
//     // Fetch current transcript and append
//     const { data: session } = await supabase.from('interview_sessions').select('transcript').eq('id', sessionIdRef.current).single();
//     const existingTranscript = Array.isArray(session?.transcript) ? session.transcript : [];
//     const updated = [ ...existingTranscript, { role, content, ts: new Date().toISOString() } ];
//     await supabase.from('interview_sessions').update({ transcript: updated }).eq('id', sessionIdRef.current);
//   };

//   const handleInterviewCompletion = async () => {
//     setLoading(true);
//     try {
//       const { data: session } = await supabase.from('interview_sessions').select('transcript').eq('id', sessionIdRef.current).single();
      
//       const transcript = Array.isArray(session?.transcript) ? session.transcript : [];
//       if (transcript.length === 0) {
//         throw new Error('No interview data found to analyze');
//       }

//       const resp = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/evaluate-response`, {
//         method: 'POST',
//         headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}` },
//         body: JSON.stringify({ transcript, role, jobDescription })
//       });

//       if (!resp.ok) {
//         throw new Error(`Analysis failed: ${resp.status} ${resp.statusText}`);
//       }

//       const analysis = await resp.json();
      
//       if (!analysis || typeof analysis !== 'object') {
//         throw new Error('Invalid analysis response received');
//       }

//       await supabase.from('interview_sessions').update({ 
//         analysis_json: analysis, 
//         end_time: new Date().toISOString() 
//       }).eq('id', sessionIdRef.current!);
      
//       if (candidateIdRef.current) {
//         const scores = {
//           technical: analysis.relevance ?? 0,
//           communication: analysis.communication ?? 0,
//           confidence: analysis.confidence ?? 0,
//           overall_fit: analysis.overall_fit ?? 0
//         };
//         await supabase.from('candidates').update({
//           scores,
//           summary: analysis.summary ?? '',
//           status: 'interview_completed'
//         }).eq('id', candidateIdRef.current);
//       }
      
//       toast({ title: 'Interview Complete', description: 'AI analysis generated successfully!' });
//     } catch (e: any) {
//       console.error('Analysis error:', e);
//       toast({ 
//         title: 'Analysis Error', 
//         description: e.message ?? 'Failed to analyze interview. Please try again.', 
//         variant: 'destructive' 
//       });
//     } finally {
//       setLoading(false);
//     }
//   };

//   const generateAIResponse = useCallback(async (prompt: string, conversationHistory: Message[]): Promise<string> => {
//     try {
//       const resp = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/chat-assistant`, {
//         method: 'POST',
//         headers: { 
//           'Content-Type': 'application/json', 
//           'Authorization': `Bearer ${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY` 
//         },
//         body: JSON.stringify({ 
//           message: prompt,
//           conversationHistory,
//           role,
//           jobDescription
//         })
//       });
      
//       if (!resp.ok) {
//         throw new Error(`AI response failed: ${resp.status}`);
//       }
      
//       const data = await resp.json();
//       return data.response || 'I apologize, but I could not generate a response.';
//     } catch (error) {
//       console.error('AI Response Error:', error);
//       throw error;
//     }
//   }, [role, jobDescription]);

//   // Voice interview functions
//   const speakText = useCallback(async (text: string): Promise<void> => {
//     if (!text.trim()) return;
    
//     setVoiceState(prev => ({ ...prev, isSpeaking: true }));
    
//     try {
//       const resp = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/synthesize-speech`, {
//         method: 'POST',
//         headers: { 
//           'Content-Type': 'application/json', 
//           'Authorization': `Bearer ${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}` 
//         },
//         body: JSON.stringify({ 
//           text, 
//           voiceId: 'Rachel' 
//         })
//       });
      
//       if (resp.ok) {
//         const buf = await resp.arrayBuffer();
//         const blob = new Blob([buf], { type: 'audio/mpeg' });
        
//         if (audioRef.current) {
//           // Clean up previous audio URL
//           if (audioRef.current.src) {
//             URL.revokeObjectURL(audioRef.current.src);
//           }
//           audioRef.current.src = URL.createObjectURL(blob);
          
//           // Wait for audio to finish playing
//           await new Promise<void>((resolve, reject) => {
//             if (!audioRef.current) {
//               reject(new Error('Audio element not available'));
//               return;
//             }
            
//             audioRef.current.onended = () => {
//               setVoiceState(prev => ({ ...prev, isSpeaking: false }));
//               resolve();
//             };
            
//             audioRef.current.onerror = () => {
//               setVoiceState(prev => ({ ...prev, isSpeaking: false }));
//               reject(new Error('Audio playback failed'));
//             };
            
//             audioRef.current.load();
//             audioRef.current.play().catch(reject);
//           });
//         }
//       } else {
//         throw new Error(`TTS failed: ${resp.status}`);
//       }
//     } catch (error) {
//       console.error('TTS Error:', error);
//       setVoiceState(prev => ({ ...prev, isSpeaking: false }));
//       throw error;
//     }
//   }, []);

//   const listenAndTranscribe = useCallback(async (): Promise<string> => {
//     setVoiceState(prev => ({ ...prev, isListening: true }));
    
//     try {
//       await start();
      
//       // Wait for user to stop recording (manual stop for now)
//       return new Promise((resolve, reject) => {
//         const checkRecording = () => {
//           if (!recording) {
//             stop().then(async (blob) => {
//               setVoiceState(prev => ({ ...prev, isListening: false }));
              
//               if (blob.size === 0) {
//                 reject(new Error('No audio recorded'));
//                 return;
//               }
              
//               try {
//                 const fd = new FormData();
//                 fd.append('file', blob, 'audio.webm');
                
//                 const resp = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/transcribe-audio`, {
//                   method: 'POST',
//                   headers: { 
//                     'Authorization': `Bearer ${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY` 
//                   },
//                   body: fd
//                 });
                
//                 if (!resp.ok) {
//                   throw new Error(`Transcription failed: ${resp.status}`);
//                 }
                
//                 const data = await resp.json();
//                 const text = data.text || '';
                
//                 if (!text.trim()) {
//                   reject(new Error('No speech detected'));
//                   return;
//                 }
                
//                 resolve(text);
//               } catch (error) {
//                 reject(error);
//               }
//             }).catch(reject);
//           } else {
//             setTimeout(checkRecording, 100);
//           }
//         };
//         checkRecording();
//       });
//     } catch (error) {
//       setVoiceState(prev => ({ ...prev, isListening: false }));
//       throw error;
//     }
//   }, [start, stop, recording]);

//   const runVoiceInterview = useCallback(async () => {
//     if (isProcessingRef.current || voiceState.isPaused) return;
    
//     isProcessingRef.current = true;
    
//     try {
//       // Start with greeting if this is the first question
//       if (voiceState.currentQuestion === 0) {
//         const greeting = `Hello! Welcome to your AI interview for the ${role} position. I'll be asking you ${questions.length} questions today. Let's begin with the first question: ${questions[0]}`;
        
//         await speakText(greeting);
        
//         const greetingMessage: Message = {
//           role: 'assistant',
//           content: greeting,
//           ts: new Date().toISOString()
//         };
        
//         setMessages(prev => [...prev, greetingMessage]);
//         setVoiceState(prev => ({
//           ...prev,
//           conversationHistory: [...prev.conversationHistory, greetingMessage],
//           currentQuestion: 1
//         }));
        
//         await persistMessage('assistant', greeting);
        
//         // Start Web Speech API if supported
//         if (isWebSpeechSupported && recognitionRef.current) {
//           recognitionRef.current.start();
//         }
//       }
      
//       // If Web Speech API is not supported, fall back to manual recording
//       if (!isWebSpeechSupported) {
//         // Listen for candidate response using manual recording
//         const candidateResponse = await listenAndTranscribe();
        
//         const userMessage: Message = {
//           role: 'user',
//           content: candidateResponse,
//           ts: new Date().toISOString()
//         };
        
//         setMessages(prev => [...prev, userMessage]);
//         setVoiceState(prev => ({
//           ...prev,
//           conversationHistory: [...prev.conversationHistory, userMessage]
//         }));
        
//         await persistMessage('user', candidateResponse);
        
//         // Check for interview completion keywords
//         const completionKeywords = ['thank you', 'end interview', 'that\'s all', 'finished', 'done'];
//         const shouldEnd = completionKeywords.some(keyword => 
//           candidateResponse.toLowerCase().includes(keyword)
//         );
        
//         if (shouldEnd || voiceState.currentQuestion >= questions.length) {
//           // End interview
//           const closingMessage = "Thank you for your time! The interview is now complete. We'll review your responses and get back to you soon.";
//           await speakText(closingMessage);
          
//           const closingMsg: Message = {
//             role: 'assistant',
//             content: closingMessage,
//             ts: new Date().toISOString()
//           };
          
//           setMessages(prev => [...prev, closingMsg]);
//           setVoiceState(prev => ({
//             ...prev,
//             isActive: false,
//             conversationHistory: [...prev.conversationHistory, closingMsg]
//           }));
          
//           await persistMessage('assistant', closingMessage);
          
//           // Trigger analysis
//           await handleInterviewCompletion();
//           return;
//         }
        
//         // Generate follow-up or next question
//         const nextQuestionIndex = Math.min(voiceState.currentQuestion, questions.length - 1);
//         const currentQuestionText = questions[nextQuestionIndex];
        
//         const prompt = `The candidate just answered: "${candidateResponse}" 
        
//         Current question was: "${currentQuestionText}"
        
//         Please provide a brief follow-up comment or ask the next question. Keep it conversational and natural.`;
        
//         const aiResponse = await generateAIResponse(prompt, voiceState.conversationHistory);
        
//         const assistantMessage: Message = {
//           role: 'assistant',
//           content: aiResponse,
//           ts: new Date().toISOString()
//         };
        
//         setMessages(prev => [...prev, assistantMessage]);
//         setVoiceState(prev => ({
//           ...prev,
//           conversationHistory: [...prev.conversationHistory, assistantMessage],
//           currentQuestion: prev.currentQuestion + 1
//         }));
        
//         await persistMessage('assistant', aiResponse);
        
//         // Speak the AI response
//         await speakText(aiResponse);
        
//         // Continue the conversation
//         if (voiceState.currentQuestion < questions.length) {
//           setTimeout(() => runVoiceInterview(), 1000);
//         }
//       }
//       // If Web Speech API is supported, the conversation will be handled by handleWebSpeechResult
      
//     } catch (error) {
//       console.error('Voice interview error:', error);
//       toast({
//         title: 'Voice Interview Error',
//         description: 'An error occurred during the voice interview. Please try again.',
//         variant: 'destructive'
//       });
//       setVoiceState(prev => ({ ...prev, isActive: false }));
//     } finally {
//       isProcessingRef.current = false;
//     }
//   }, [voiceState, questions, role, speakText, listenAndTranscribe, generateAIResponse, persistMessage, toast, isWebSpeechSupported, handleInterviewCompletion]);

//   useEffect(() => {
//     const load = async () => {
//       // Ensure candidate exists for this user
//       if (!user) return;
//       const { data: existing } = await supabase
//         .from('candidates')
//         .select('id')
//         .eq('user_id', user.id)
//         .maybeSingle();
//       if (existing?.id) {
//         candidateIdRef.current = existing.id;
//       } else {
//         const { data: created, error } = await supabase
//           .from('candidates')
//           .insert({ name: user.user_metadata?.full_name || 'Candidate', email: user.email!, job_role: role, status: 'interview_scheduled', user_id: user.id })
//           .select('id')
//           .single();
//         if (!error) candidateIdRef.current = created.id;
//       }

//       // Load HR questions by role, fallback to defaults
//       const { data: qs } = await supabase
//         .from('hr_questions')
//         .select('question_text')
//         .eq('role', role)
//         .order('created_at', { ascending: true });
//       if (qs && qs.length > 0) {
//         setQuestions(qs.map(q => q.question_text));
//       } else {
//         setQuestions([
//           'Tell me about your experience with React.',
//           'Describe a challenging bug you fixed.',
//           'How do you ensure code quality in TypeScript?',
//           'Explain state management choices you prefer and why.',
//           'Describe a system you designed end-to-end.'
//         ]);
//       }

//       // Create interview session
//       if (candidateIdRef.current) {
//         const { data: session } = await supabase
//           .from('interview_sessions')
//           .insert({ candidate_id: candidateIdRef.current, mode, transcript: [] })
//           .select('id')
//           .single();
//         sessionIdRef.current = session?.id ?? null;
//       }
//     };
//     load();
//     // eslint-disable-next-line react-hooks/exhaustive-deps
//   }, [user]);

//   const askNext = async (assistantText: string, useVoice: boolean = false) => {
//     const ts = new Date().toISOString();
//     setMessages((prev) => [...prev, { role: 'assistant', content: assistantText, ts }]);
    
//     // Use voice synthesis only in voice mode or when explicitly requested
//     if (useVoice || mode === 'voice') {
//       try {
//         setSpeaking(true);
//         const resp = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/synthesize-speech`, {
//           method: 'POST',
//           headers: { 
//             'Content-Type': 'application/json', 
//             'Authorization': `Bearer ${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY` 
//           },
//           body: JSON.stringify({ 
//             text: assistantText, 
//             voiceId: 'Rachel' 
//           })
//         });
        
//         if (resp.ok) {
//           const buf = await resp.arrayBuffer();
//           const blob = new Blob([buf], { type: 'audio/mpeg' });
//           if (audioRef.current) {
//             // Clean up previous audio URL
//             if (audioRef.current.src) {
//               URL.revokeObjectURL(audioRef.current.src);
//             }
//             audioRef.current.src = URL.createObjectURL(blob);
            
//             // Wait for audio to be ready before playing
//             audioRef.current.oncanplaythrough = async () => {
//               try {
//                 await audioRef.current?.play();
//               } catch (playError) {
//                 console.error('Audio play error:', playError);
//                 toast({ 
//                   title: 'Audio Playback Error', 
//                   description: 'Please check your audio settings and try again', 
//                   variant: 'destructive' 
//                 });
//               }
//             };
            
//             // Load the audio
//             audioRef.current.load();
//           }
//         } else {
//           const errorText = await resp.text();
//           console.error('TTS API Error:', resp.status, errorText);
//           toast({ 
//             title: 'Voice Service Unavailable', 
//             description: `Voice service temporarily unavailable (${resp.status}). You can still read the questions.`, 
//             variant: 'destructive' 
//           });
//         }
//       } catch (error) {
//         console.error('TTS Error:', error);
//         toast({ 
//           title: 'Voice Error', 
//           description: 'Could not connect to voice service. Text is available.', 
//           variant: 'destructive' 
//         });
//       } finally { 
//         setSpeaking(false); 
//       }
//     }
//     await persistMessage('assistant', assistantText);
//   };

//   useEffect(() => {
//     if (questions.length > 0 && currentIndex < questions.length && messages.length === 0) {
//       // Only ask the first question if we haven't started yet
//       const firstQuestion = `Question 1 of ${questions.length}: ${questions[0]}`;
//       askNext(firstQuestion, mode === 'voice');
//     }
//     // eslint-disable-next-line react-hooks/exhaustive-deps
//   }, [questions]);

//   // Reset interview when switching modes
//   useEffect(() => {
//     if (questions.length > 0 && messages.length > 0) {
//       setMessages([]);
//       setCurrentIndex(0);
//       // Reset voice state when switching modes
//       setVoiceState({
//         isActive: false,
//         isListening: false,
//         isSpeaking: false,
//         currentQuestion: 0,
//         conversationHistory: [],
//         isPaused: false
//       });
//       cleanup();
//       // Small delay to ensure state is reset before asking next question
//       setTimeout(() => {
//         askNext(`Question 1 of ${questions.length}: ${questions[0]}`, mode === 'voice');
//       }, 100);
//     }
//     // eslint-disable-next-line react-hooks/exhaustive-deps
//   }, [mode]);

//   // Cleanup on unmount
//   useEffect(() => {
//     return () => {
//       cleanup();
//     };
//   }, [cleanup]);

//   const handleUserSubmit = async (text: string) => {
//     if (!text.trim()) return;
//     const nextIdx = Math.min(currentIndex + 1, questions.length);
//     setMessages(prev => [...prev, { role: 'user', content: text, ts: new Date().toISOString() }]);
//     setInput('');
//     setCurrentIndex(nextIdx);
//     await persistMessage('user', text);

//     // Get assistant follow-up or proceed
//     if (nextIdx < questions.length) {
//       // Add a small delay to prevent rapid question firing
//       setTimeout(async () => {
//         await askNext(`Question ${nextIdx + 1} of ${questions.length}: ${questions[nextIdx]}`, mode === 'voice');
//         await persistMessage('assistant', `Question ${nextIdx + 1} of ${questions.length}: ${questions[nextIdx]}`);
//       }, 500);
//     } else {
//       // Evaluate transcript
//       setLoading(true);
//       try {
//         const { data: session } = await supabase.from('interview_sessions').select('transcript').eq('id', sessionIdRef.current).single();
        
//         const transcript = Array.isArray(session?.transcript) ? session.transcript : [];
//         if (transcript.length === 0) {
//           throw new Error('No interview data found to analyze');
//         }

//         const resp = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/evaluate-response`, {
//           method: 'POST',
//           headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}` },
//           body: JSON.stringify({ transcript, role, jobDescription })
//         });

//         if (!resp.ok) {
//           throw new Error(`Analysis failed: ${resp.status} ${resp.statusText}`);
//         }

//         const analysis = await resp.json();
        
//         if (!analysis || typeof analysis !== 'object') {
//           throw new Error('Invalid analysis response received');
//         }

//         await supabase.from('interview_sessions').update({ 
//           analysis_json: analysis, 
//           end_time: new Date().toISOString() 
//         }).eq('id', sessionIdRef.current!);
        
//         if (candidateIdRef.current) {
//           // store summary/scores on candidate
//           const scores = {
//             technical: analysis.relevance ?? 0,
//             communication: analysis.communication ?? 0,
//             confidence: analysis.confidence ?? 0,
//             overall_fit: analysis.overall_fit ?? 0
//           };
//           await supabase.from('candidates').update({
//             scores,
//             summary: analysis.summary ?? '',
//             status: 'interview_completed'
//           }).eq('id', candidateIdRef.current);
//         }
        
//         toast({ title: 'Interview Complete', description: 'AI analysis generated successfully!' });
//       } catch (e: any) {
//         console.error('Analysis error:', e);
//         toast({ 
//           title: 'Analysis Error', 
//           description: e.message ?? 'Failed to analyze interview. Please try again.', 
//           variant: 'destructive' 
//         });
//       } finally {
//         setLoading(false);
//       }
//     }
//   };

//   const handleVoiceRecord = async () => {
//     // This function is now used for manual voice recording in chat mode
//     if (!recording) {
//       try {
//         await start();
//         toast({ title: 'Recording Started', description: 'Speak your answer now...' });
//       } catch (e: any) {
//         console.error('Mic error:', e);
//         toast({ 
//           title: 'Microphone Error', 
//           description: e.message || 'Please check your microphone permissions and try again', 
//           variant: 'destructive' 
//         });
//       }
//     } else {
//       const blob = await stop();
//       setLoading(true);
      
//       // Check if we have audio data
//       if (blob.size === 0) {
//         toast({ 
//           title: 'No Audio Recorded', 
//           description: 'Please try recording again', 
//           variant: 'destructive' 
//         });
//         setLoading(false);
//         return;
//       }
      
//       try {
//         const fd = new FormData();
//         fd.append('file', blob, 'audio.webm');
        
//         const resp = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/transcribe-audio`, {
//           method: 'POST',
//           headers: { 
//             'Authorization': `Bearer ${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY` 
//           },
//           body: fd
//         });
        
//         if (!resp.ok) {
//           throw new Error(`Transcription failed: ${resp.status} ${resp.statusText}`);
//         }
        
//         const data = await resp.json();
//         const text = data.text || '';
        
//         if (!text.trim()) {
//           toast({ 
//             title: 'No Speech Detected', 
//             description: 'Please speak clearly and try again', 
//             variant: 'destructive' 
//           });
//           setLoading(false);
//           return;
//         }
        
//         await handleUserSubmit(text);
//         toast({ title: 'Answer Recorded', description: 'Your response has been processed' });
//       } catch (e: any) {
//         console.error('Transcription error:', e);
//         toast({ 
//           title: 'Transcription Failed', 
//           description: e.message || 'Could not process your audio. Please try again.', 
//           variant: 'destructive' 
//         });
//       } finally {
//         setLoading(false);
//       }
//     }
//   };

//   return (
//     <div className="min-h-screen bg-gradient-subtle">
//       <Navigation />
//       <div className="container mx-auto px-4 py-6 md:py-8">
//         <div className="mb-4 md:mb-6">
//           <h1 className="text-2xl md:text-4xl font-bold">AI Interview</h1>
//           <p className="text-sm md:text-base text-muted-foreground">Answer questions in chat or voice. Fully mobile-friendly.</p>
//         </div>

//         <Card className="shadow-lg">
//           <CardHeader className="space-y-2">
//             <CardTitle className="flex items-center justify-between">
//               <span>Interview Setup</span>
//               <Badge variant="secondary">{currentIndex < questions.length ? `Question ${Math.min(currentIndex+1, questions.length)} of ${questions.length}` : 'Completed'}</Badge>
//             </CardTitle>
//           </CardHeader>
//           <CardContent className="space-y-4">
//             <div className="grid gap-3 sm:grid-cols-2">
//               <div>
//                 <label className="text-sm font-medium">Role</label>
//                 <Input value={role} onChange={(e) => setRole(e.target.value)} placeholder="e.g. Software Engineer" />
//               </div>
//               <div>
//                 <label className="text-sm font-medium">Job Description</label>
//                 <Input value={jobDescription} onChange={(e) => setJobDescription(e.target.value)} placeholder="Key skills..." />
//               </div>
//             </div>

//             <Tabs defaultValue={mode} onValueChange={(v) => setMode(v as any)}>
//               <TabsList className="grid grid-cols-2 w-full">
//                 <TabsTrigger value="chat">Chat</TabsTrigger>
//                 <TabsTrigger value="voice">Voice</TabsTrigger>
//               </TabsList>

//               <TabsContent value="chat">
//                 <div className="space-y-3">
//                   <div className="h-64 md:h-80 border rounded p-3 overflow-y-auto bg-background/30">
//                     {messages.map((m, i) => (
//                       <div key={i} className={`mb-2 ${m.role === 'user' ? 'text-right' : 'text-left'}`}>
//                         <Badge variant={m.role === 'user' ? 'default' : 'secondary'}>{m.content}</Badge>
//                       </div>
//                     ))}
//                     {loading && <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Processing...</div>}
//                   </div>
//                   <div className="flex gap-2">
//                     <Textarea value={input} onChange={(e)=>setInput(e.target.value)} placeholder="Type your answer..." className="min-h-[48px]" />
//                     <Button onClick={()=>handleUserSubmit(input)} disabled={loading || !input.trim()} className="shrink-0"><Send className="h-4 w-4" /></Button>
//                   </div>
//                 </div>
//               </TabsContent>

//               <TabsContent value="voice">
//                 <div className="space-y-3">
//                   <div className="text-center p-4 bg-blue-50 dark:bg-blue-950/20 rounded-lg border border-blue-200 dark:border-blue-800">
//                     <div className="flex items-center justify-center gap-2 mb-2">
//                       <Volume2 className="h-5 w-5 text-blue-600" />
//                       <span className="font-semibold text-blue-900 dark:text-blue-100">Two-Way Voice Interview</span>
//                     </div>
//                     <p className="text-sm text-blue-700 dark:text-blue-300">
//                       Start a continuous voice conversation with the AI interviewer. The AI will ask questions and listen to your responses automatically.
//                     </p>
//                   </div>
                  
//                   <div className="h-64 md:h-80 border rounded p-3 overflow-y-auto bg-background/30">
//                     {messages.map((m, i) => (
//                       <div key={i} className={`mb-3 ${m.role === 'user' ? 'text-right' : 'text-left'}`}>
//                         <div className={`inline-block max-w-[80%] p-3 rounded-lg ${
//                           m.role === 'user' 
//                             ? 'bg-blue-500 text-white' 
//                             : 'bg-gray-100 dark:bg-gray-800 text-gray-900 dark:text-gray-100'
//                         }`}>
//                           <div className="flex items-center gap-2 mb-1">
//                             {m.role === 'assistant' && <Volume2 className="h-4 w-4" />}
//                             {m.role === 'user' && <Mic className="h-4 w-4" />}
//                             <span className="text-xs font-medium">
//                               {m.role === 'assistant' ? 'AI Interviewer' : 'You'}
//                             </span>
//                           </div>
//                           <p className="text-sm">{m.content}</p>
//                         </div>
//                       </div>
//                     ))}
//                     {voiceState.isListening && (
//                       <div className="flex items-center gap-2 text-sm text-red-600 animate-pulse">
//                         <Mic className="h-4 w-4" />
//                         <span>Listening to your response...</span>
//                       </div>
//                     )}
//                     {voiceState.isSpeaking && (
//                       <div className="flex items-center gap-2 text-sm text-blue-600 animate-pulse">
//                         <Volume2 className="h-4 w-4" />
//                         <span>AI is speaking...</span>
//                       </div>
//                     )}
//                     {loading && (
//                       <div className="flex items-center gap-2 text-sm text-muted-foreground">
//                         <Loader2 className="h-4 w-4 animate-spin" />
//                         <span>Processing...</span>
//                       </div>
//                     )}
//                     {voiceState.isActive && !voiceState.isPaused && !voiceState.isSpeaking && !voiceState.isListening && !loading && (
//                       <div className="flex items-center gap-2 text-sm text-green-600">
//                         <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
//                         <span>Voice interview is active - speak when ready</span>
//                       </div>
//                     )}
//                   </div>
                  
//                   <div className="flex flex-wrap items-center gap-2">
//                     {!voiceState.isActive ? (
//                       <Button 
//                         onClick={() => {
//                           setVoiceState(prev => ({ ...prev, isActive: true, isPaused: false }));
//                           runVoiceInterview();
//                         }} 
//                         size="lg" 
//                         className="bg-green-500 hover:bg-green-600 text-white"
//                         disabled={loading}
//                       >
//                         <Play className="h-4 w-4 mr-2" /> 
//                         Start Voice Interview
//                       </Button>
//                     ) : (
//                       <>
//                         <Button 
//                           onClick={() => {
//                             setVoiceState(prev => ({ ...prev, isPaused: !prev.isPaused }));
//                             // Handle Web Speech API pause/resume
//                             if (recognitionRef.current) {
//                               if (voiceState.isPaused) {
//                                 recognitionRef.current.start();
//                               } else {
//                                 recognitionRef.current.stop();
//                               }
//                             }
//                           }} 
//                           size="lg" 
//                           variant="outline"
//                           disabled={loading}
//                         >
//                           {voiceState.isPaused ? (
//                             <>
//                               <Play className="h-4 w-4 mr-2" /> 
//                               Resume
//                             </>
//                           ) : (
//                             <>
//                               <Pause className="h-4 w-4 mr-2" /> 
//                               Pause
//                             </>
//                           )}
//                         </Button>
                        
//                         <Button 
//                           onClick={() => {
//                             setVoiceState(prev => ({ ...prev, isActive: false, isPaused: false }));
//                             // Stop Web Speech API if active
//                             if (recognitionRef.current) {
//                               recognitionRef.current.stop();
//                             }
//                             cleanup();
//                           }} 
//                           size="lg" 
//                           variant="destructive"
//                           disabled={loading}
//                         >
//                           <Square className="h-4 w-4 mr-2" /> 
//                           End Interview
//                         </Button>
//                       </>
//                     )}
                    
//                     <Button 
//                       variant="outline" 
//                       onClick={() => {
//                         const lastAssistant = messages.filter(m => m.role === 'assistant').slice(-1)[0]?.content || '';
//                         if (lastAssistant) speakText(lastAssistant);
//                       }} 
//                       className="hidden md:inline-flex"
//                       disabled={speaking || loading || !messages.length}
//                     >
//                       <Volume2 className="h-4 w-4 mr-2"/> 
//                       Replay Last
//                     </Button>
                    
//                     <Button 
//                       variant="outline" 
//                       onClick={() => {
//                         setMessages([]);
//                         setVoiceState({
//                           isActive: false,
//                           isListening: false,
//                           isSpeaking: false,
//                           currentQuestion: 0,
//                           conversationHistory: [],
//                           isPaused: false
//                         });
//                         setCurrentIndex(0);
//                         // Stop Web Speech API if active
//                         if (recognitionRef.current) {
//                           recognitionRef.current.stop();
//                         }
//                         cleanup();
//                       }} 
//                       className="hidden md:inline-flex"
//                       disabled={loading}
//                     >
//                       <RotateCcw className="h-4 w-4 mr-2"/> 
//                       Reset
//                     </Button>
                    
//                     <audio ref={audioRef} className="hidden" />
//                   </div>
                  
//                   {voiceState.isActive && (
//                     <div className="text-center p-2 bg-green-50 dark:bg-green-950/20 rounded border border-green-200 dark:border-green-800">
//                       <p className="text-sm text-green-700 dark:text-green-300">
//                         Voice interview is {voiceState.isPaused ? 'paused' : 'active'}. 
//                         {voiceState.isPaused ? ' Click Resume to continue.' : ' Speak naturally and the AI will respond.'}
//                         {isWebSpeechSupported && (
//                           <span className="block text-xs mt-1 text-green-600 dark:text-green-400">
//                             ✓ Real-time speech recognition enabled
//                           </span>
//                         )}
//                       </p>
//                     </div>
//                   )}
                  
//                   {!isWebSpeechSupported && mode === 'voice' && (
//                     <div className="text-center p-2 bg-yellow-50 dark:bg-yellow-950/20 rounded border border-yellow-200 dark:border-yellow-800">
//                       <p className="text-sm text-yellow-700 dark:text-yellow-300">
//                         ⚠️ Real-time speech recognition not supported in this browser. 
//                         You'll need to manually start/stop recording for each response.
//                       </p>
//                     </div>
//                   )}
//                 </div>
//               </TabsContent>
//             </Tabs>

//             <div className="space-y-2">
//               <label className="text-sm font-medium">Progress</label>
//               <Progress value={progress} />
//             </div>
//           </CardContent>
//         </Card>

//         {currentIndex >= questions.length && (
//           <Card className="shadow-lg mt-4">
//             <CardHeader>
//               <CardTitle>Results</CardTitle>
//             </CardHeader>
//             <CardContent>
//               <ResultsPanel sessionId={sessionIdRef.current} />
//             </CardContent>
//           </Card>
//         )}
//       </div>
//     </div>
//   );
// }

// function ResultsPanel({ sessionId }: { sessionId: string | null }) {
//   const [data, setData] = useState<any | null>(null);

//   useEffect(() => {
//     const load = async () => {
//       if (!sessionId) return;
//       const { data } = await supabase.from('interview_sessions').select('analysis_json').eq('id', sessionId).maybeSingle();
//       setData(data?.analysis_json || null);
//     };
//     load();
//   }, [sessionId]);

//   if (!data) return <p className="text-muted-foreground text-sm">Awaiting analysis…</p>;

//   return (
//     <div className="grid gap-4 md:grid-cols-2">
//       <div className="space-y-2">
//         <div className="grid grid-cols-2 gap-2">
//           <Metric label="Technical Fit" value={data.relevance} max={10} />
//           <Metric label="Communication" value={data.communication} max={10} />
//           <Metric label="Confidence" value={data.confidence} max={10} />
//           <Metric label="Overall Fit" value={data.overall_fit} max={100} />
//         </div>
//         <div>
//           <h3 className="font-semibold mb-1">AI Summary</h3>
//           <p className="text-sm text-muted-foreground">{data.summary}</p>
//         </div>
//       </div>
//       <div>
//         <Button onClick={() => window.print()} className="w-full">Download / Print Report</Button>
//       </div>
//     </div>
//   );
// }

// function Metric({ label, value, max }: { label: string; value: number; max: number }) {
//   const pct = Math.round((Number(value || 0) / max) * 100);
//   return (
//     <Card>
//       <CardHeader className="py-3">
//         <CardTitle className="text-sm">{label}</CardTitle>
//       </CardHeader>
//       <CardContent className="space-y-1">
//         <div className="text-xl font-bold">{Number(value || 0)}{max===100? '%':''}</div>
//         <Progress value={pct} />
//       </CardContent>
//     </Card>
//   );
// }