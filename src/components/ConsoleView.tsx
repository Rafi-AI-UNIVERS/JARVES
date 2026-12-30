import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  Hand,
  Lock,
  Mic,
  MicOff,
  PhoneCall,
  PhoneOff,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Users,
  Zap,
} from 'lucide-react';
import type {
  BossMood,
  ConnectionStatus,
  JarvisMood,
  LanguageCode,
  SpeakerIdentity,
  TranscriptMessage,
} from '../types/jarvis';
import { formatDhakaDateReadable, getDhakaGreeting } from '../services/dhakaTime';
import { getLanguagePolicyNote } from '../services/languageRouter';
import { VoiceCoreCanvas } from './VoiceCoreCanvas';

interface ConsoleViewProps {
  connectionStatus: ConnectionStatus;
  connectionError: string | null;
  freeFallbackActive: boolean;
  localOnlyMode: boolean;
  multimodalMoodEnabled: boolean;
  isMuted: boolean;
  isSpeaking: boolean;
  isAssembling: boolean;
  assemblySpeakerName: string | null;
  assemblyReadyCount: number;
  bargeInActive: boolean;
  isDictating: boolean;
  inputLevel: number;
  outputLevel: number;
  mood: JarvisMood;
  bossMood: BossMood;
  activeLanguage: LanguageCode;
  speakerIdentity: SpeakerIdentity;
  bossLockStrict: boolean;
  dhakaClock: string;
  messages: TranscriptMessage[];
  liveUserDraft: string;
  liveModelDraft: string;
  orbImageUrl: string;
  onConnect: () => void;
  onDisconnect: () => void;
  onToggleMute: () => void;
  onInterrupt: () => void;
  onStartAssembly: () => void;
  onStopAssembly: () => void;
  onSendMessage: (text: string) => void;
  onToggleDictation: () => void;
  onChangeSpeaker: (identity: SpeakerIdentity) => void;
  onToggleLocalOnly: () => void;
  onBossMoodDetected: (nextMood: BossMood) => void;
  onVideoFrame: (base64Jpeg: string) => void;
}

const BOSS_MOOD_LABELS: Record<BossMood, { label: string; color: string }> = {
  focused: { label: 'Focused', color: 'text-[#00E5FF]' },
  happy: { label: 'Happy', color: 'text-[#44B78B]' },
  tired: { label: 'Tired', color: 'text-[#F5A623]' },
  stressed: { label: 'Stressed', color: 'text-[#E879A0]' },
  angry: { label: 'Angry', color: 'text-[#E25C5C]' },
  sleepy: { label: 'Sleepy', color: 'text-[#B99BE0]' },
  distracted: { label: 'Distracted', color: 'text-[#E8B968]' },
};

const QUICK_PROMPTS = [
  { label: 'এজেন্ট অ্যাসেম্বলি', text: 'J.A.R.V.E.S, এজেন্ট অ্যাসেম্বলি শুরু করো' },
  { label: 'Debug Python', text: 'Alexa, check my Python debugging setup in VS Code' },
  { label: 'Dhaka Schedule', text: 'Orion, what is my schedule status in Asia/Dhaka today?' },
  { label: 'বাংলা গল্প', text: 'রাফি তোমাকে খুব মিস করছি, আজ কেমন আছো?' },
  { label: 'Hindi Mix', text: 'J.A.R.V.E.S, Kael ko bolo Boss Lock check kare' },
  { label: 'Test Excuse', text: 'Pip, give me a fallback excuse right now!' },
];

export function ConsoleView({
  connectionStatus,
  connectionError,
  freeFallbackActive,
  localOnlyMode,
  multimodalMoodEnabled,
  isMuted,
  isSpeaking,
  isAssembling,
  assemblySpeakerName,
  assemblyReadyCount,
  bargeInActive,
  isDictating,
  inputLevel,
  outputLevel,
  mood,
  bossMood,
  activeLanguage,
  speakerIdentity,
  bossLockStrict,
  dhakaClock,
  messages,
  liveUserDraft,
  liveModelDraft,
  orbImageUrl,
  onConnect,
  onDisconnect,
  onToggleMute,
  onInterrupt,
  onStartAssembly,
  onStopAssembly,
  onSendMessage,
  onToggleDictation,
  onChangeSpeaker,
  onToggleLocalOnly,
  onBossMoodDetected,
  onVideoFrame,
}: ConsoleViewProps) {
  const [composer, setComposer] = useState('');
  const [camActive, setCamActive] = useState(false);
  const [camError, setCamError] = useState<string | null>(null);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const camStreamRef = useRef<MediaStream | null>(null);
  const lastLumRef = useRef<number>(0);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, liveUserDraft, liveModelDraft]);

  // Low-res webcam mood streamer (<= 1 FPS JPEG to Live API when NOT Local-Only)
  useEffect(() => {
    if (!camActive) {
      if (camStreamRef.current) {
        for (const t of camStreamRef.current.getTracks()) t.stop();
        camStreamRef.current = null;
      }
      return;
    }

    let intervalId = 0;
    let cancelled = false;

    (async () => {
      try {
        setCamError(null);
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' },
            audio: false,
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        }
        if (cancelled) {
          for (const t of stream.getTracks()) t.stop();
          return;
        }
        camStreamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.autoplay = true;
          videoRef.current.playsInline = true;
          videoRef.current.muted = true;
          await videoRef.current.play().catch(() => {});
        }

        intervalId = window.setInterval(() => {
          const video = videoRef.current;
          const canvas = canvasRef.current;
          if (!video || !canvas || video.readyState < 2) return;
          canvas.width = 240;
          canvas.height = 180;
          const ctx = canvas.getContext('2d');
          if (!ctx) return;
          ctx.drawImage(video, 0, 0, 240, 180);

          // Lightweight local luminance & motion delta heuristic for mood cue
          const sample = ctx.getImageData(0, 0, 240, 180).data;
          let sum = 0;
          for (let i = 0; i < sample.length; i += 64) {
            sum += 0.299 * sample[i] + 0.587 * sample[i + 1] + 0.114 * sample[i + 2];
          }
          const avgLum = sum / (sample.length / 64);
          const motionDelta = Math.abs(avgLum - lastLumRef.current);
          lastLumRef.current = avgLum;

          if (multimodalMoodEnabled) {
            if (avgLum < 45 && inputLevel < 0.08) onBossMoodDetected('sleepy');
            else if (motionDelta > 16 && inputLevel > 0.35) onBossMoodDetected('stressed');
            else if (inputLevel > 0.55) onBossMoodDetected('angry');
            else if (motionDelta > 12) onBossMoodDetected('distracted');
            else if (avgLum > 125 && inputLevel > 0.18) onBossMoodDetected('happy');
          }

          if (!localOnlyMode && connectionStatus === 'connected') {
            const dataUrl = canvas.toDataURL('image/jpeg', 0.52);
            const base64 = dataUrl.split(',')[1];
            if (base64) onVideoFrame(base64);
          }
        }, 1250);
      } catch (err) {
        const name = err instanceof Error ? err.name : '';
        setCamError(
          name === 'NotAllowedError' || name === 'PermissionDeniedError'
            ? 'Boss, Chrome ক্যামেরার অনুমতি আটকে রাখছে।'
            : name === 'NotFoundError'
              ? 'Boss, কোনো ক্যামেরা খুঁজে পাই নাই।'
              : 'Boss, ক্যামেরা চালু করা যায়নি।'
        );
        setCamActive(false);
      }
    })();

    return () => {
      cancelled = true;
      if (intervalId) window.clearInterval(intervalId);
      if (camStreamRef.current) {
        for (const t of camStreamRef.current.getTracks()) t.stop();
        camStreamRef.current = null;
      }
    };
  }, [camActive, connectionStatus, inputLevel, localOnlyMode, multimodalMoodEnabled, onBossMoodDetected, onVideoFrame]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = composer.trim();
    if (!trimmed) return;
    onSendMessage(trimmed);
    setComposer('');
  };

  const bossMoodInfo = BOSS_MOOD_LABELS[bossMood] ?? BOSS_MOOD_LABELS.focused;

  return (
    <section className="flex flex-col rounded-2xl border border-[#00E5FF]/20 bg-[#0E1422] overflow-hidden min-h-[540px] xl:max-h-[calc(100vh-7.5rem)]">
      {/* Brain HUD Top Strip */}
      <div className="px-5 py-3 border-b border-slate-400/10 flex flex-wrap items-center justify-between gap-2 bg-[#090D16]/70">
        <div className="flex items-center gap-2 text-xs font-mono-tab">
          <span className="text-[#00E5FF] font-semibold">BRAIN</span>
          <span aria-hidden="true" className="text-[#647792]">·</span>
          <span className="text-[#98ABC4]">{formatDhakaDateReadable()}</span>
          <span aria-hidden="true" className="text-[#647792]">·</span>
          <span className="text-white">{dhakaClock} UTC+6</span>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className={`font-medium ${bossMoodInfo.color}`}>
            Boss: {bossMoodInfo.label}
          </span>
          <span aria-hidden="true" className="text-[#647792]">·</span>
          <span className="text-[#F5A623]">J.A.R.V.E.S: {mood}</span>
          <span aria-hidden="true" className="text-[#647792]">·</span>
          <button
            type="button"
            onClick={onToggleLocalOnly}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] font-medium cursor-pointer transition-colors whitespace-nowrap ${
              localOnlyMode
                ? 'border-[#44B78B]/45 bg-[#44B78B]/12 text-[#44B78B]'
                : 'border-slate-400/20 text-[#98ABC4] hover:text-white'
            }`}
          >
            <ShieldCheck className="w-3 h-3" />
            {localOnlyMode ? 'Local-Only ON' : 'Cloud Live OK'}
          </button>
        </div>
      </div>

      {/* Conditional Status Banners */}
      {isAssembling && (
        <div className="px-5 py-2 border-b border-[#00E5FF]/30 bg-[#00E5FF]/[0.08] flex items-center justify-between gap-2 text-xs">
          <span className="text-[#00E5FF] font-medium">
            Agent Assembly live · {assemblySpeakerName ?? 'Initializing'} ({assemblyReadyCount}/11 ready)
          </span>
          <button
            type="button"
            onClick={onStopAssembly}
            className="text-[#F08A8A] hover:underline font-medium cursor-pointer whitespace-nowrap"
          >
            Stop
          </button>
        </div>
      )}

      {bargeInActive && (
        <div className="px-5 py-1.5 border-b border-[#F5A623]/35 bg-[#F5A623]/12 flex items-center justify-center gap-1.5 text-xs font-medium text-[#F5A623]">
          <Zap className="w-3.5 h-3.5" />
          Barge-in triggered — stopped speaking & listening to KM Rafi Chowdhury
        </div>
      )}

      {freeFallbackActive && (
        <div className="px-5 py-1.5 border-b border-[#E8B968]/30 bg-[#E8B968]/10 text-xs text-[#E8B968] flex items-center justify-between gap-2">
          <span>
            Free Fallback Mode active (SpeechRecognition → text → speechSynthesis with 30-excuse safety net)
          </span>
          <span className="font-mono uppercase">{activeLanguage}</span>
        </div>
      )}

      {/* Center Stark Orb + Controls */}
      <div className="px-5 pt-4 pb-3 border-b border-slate-400/10 flex flex-col items-center gap-2 relative bg-[#090D16]/40">
        {camActive && (
          <div className="absolute top-3 right-3 w-24 h-18 rounded-lg overflow-hidden border border-[#00E5FF]/35 bg-[#090D16] shadow-lg">
            <video ref={videoRef} muted playsInline className="w-full h-full object-cover scale-x-[-1]" />
            <div className="absolute bottom-0 inset-x-0 bg-[#090D16]/80 text-[9px] text-center font-mono text-[#00E5FF] py-0.5">
              {localOnlyMode ? 'LOCAL MOOD' : '1 FPS LIVE'}
            </div>
          </div>
        )}
        <canvas ref={canvasRef} className="hidden" />

        <p className="text-xs text-[#98ABC4] text-center max-w-md leading-relaxed">
          {getDhakaGreeting(activeLanguage)}
        </p>

        <VoiceCoreCanvas
          inputLevel={inputLevel}
          outputLevel={outputLevel}
          status={connectionStatus}
          mood={mood}
          isSpeaking={isSpeaking}
          isListening={connectionStatus === 'connected' && !isMuted && !isSpeaking}
          bargeInActive={bargeInActive}
          orbImageUrl={orbImageUrl}
        />

        <div className="text-xs text-center text-[#98ABC4] flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5">
          <span
            className={
              connectionStatus === 'connected'
                ? 'text-[#44B78B] font-medium'
                : connectionStatus === 'connecting'
                  ? 'text-[#00E5FF] font-medium'
                  : 'text-[#98ABC4]'
            }
          >
            {connectionStatus === 'connected'
              ? isSpeaking
                ? 'Speaking live — talk to interrupt'
                : isMuted
                  ? 'Connected · Mic muted'
                  : 'Listening live (Gemini Multimodal)'
              : connectionStatus === 'connecting'
                ? 'Opening Live WebSocket...'
                : isSpeaking
                  ? 'Speaking via distinct voice'
                  : 'Companion HUD ready'}
          </span>
          <span aria-hidden="true">·</span>
          <span className="text-[#647792]">{getLanguagePolicyNote(activeLanguage)}</span>
        </div>

        {connectionError && (
          <div className="w-full max-w-md rounded-lg border border-[#E25C5C]/30 bg-[#E25C5C]/10 px-3 py-1.5 text-[11px] text-[#F08A8A] text-center">
            {connectionError}
          </div>
        )}

        {/* Controls Bar */}
        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
          {connectionStatus === 'connected' || connectionStatus === 'connecting' ? (
            <button
              type="button"
              onClick={onDisconnect}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#E25C5C] text-white text-xs font-semibold hover:bg-[#EB7373] transition-colors cursor-pointer whitespace-nowrap"
            >
              <PhoneOff className="w-3.5 h-3.5" />
              Disconnect
            </button>
          ) : (
            <button
              type="button"
              onClick={onConnect}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#00E5FF] text-[#090D16] text-xs font-semibold hover:bg-[#55EEFF] transition-colors cursor-pointer whitespace-nowrap"
            >
              <PhoneCall className="w-3.5 h-3.5" />
              Connect Live
            </button>
          )}

          <button
            type="button"
            onClick={onToggleMute}
            disabled={connectionStatus !== 'connected'}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-400/20 text-xs font-medium text-[#EAF2FA] hover:border-[#00E5FF]/40 disabled:opacity-40 transition-colors cursor-pointer whitespace-nowrap"
          >
            {isMuted ? <MicOff className="w-3.5 h-3.5 text-[#E25C5C]" /> : <Mic className="w-3.5 h-3.5" />}
            {isMuted ? 'Unmute' : 'Mute'}
          </button>

          <button
            type="button"
            onClick={onInterrupt}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-400/20 text-xs font-medium text-[#EAF2FA] hover:border-[#F5A623]/50 hover:text-[#F5A623] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Hand className="w-3.5 h-3.5" />
            Interrupt
          </button>

          <button
            type="button"
            onClick={() => setCamActive((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              camActive
                ? 'border-[#00E5FF]/50 bg-[#00E5FF]/12 text-[#00E5FF]'
                : 'border-slate-400/20 text-[#EAF2FA] hover:border-[#00E5FF]/40'
            }`}
            title={camError ?? 'Toggle webcam mood detection'}
          >
            {camActive ? <CameraOff className="w-3.5 h-3.5" /> : <Camera className="w-3.5 h-3.5" />}
            {camActive ? 'Mood Cam ON' : 'Mood Cam'}
          </button>

          <button
            type="button"
            onClick={() =>
              onChangeSpeaker(
                speakerIdentity === 'KM Rafi Chowdhury'
                  ? 'Unfamiliar Caller'
                  : 'KM Rafi Chowdhury'
              )
            }
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              speakerIdentity === 'KM Rafi Chowdhury'
                ? 'border-[#44B78B]/35 text-[#44B78B]'
                : 'border-[#E25C5C]/45 bg-[#E25C5C]/10 text-[#F08A8A]'
            }`}
          >
            {speakerIdentity === 'KM Rafi Chowdhury' ? (
              <Lock className="w-3.5 h-3.5" />
            ) : (
              <ShieldAlert className="w-3.5 h-3.5" />
            )}
            {speakerIdentity === 'KM Rafi Chowdhury'
              ? bossLockStrict
                ? 'Boss Locked'
                : 'Relaxed'
              : 'Intruder'}
          </button>

          <button
            type="button"
            onClick={isAssembling ? onStopAssembly : onStartAssembly}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-400/20 text-xs font-medium text-[#EAF2FA] hover:border-[#00E5FF]/40 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Users className="w-3.5 h-3.5" />
            {isAssembling ? 'Stop' : 'Assemble'}
          </button>
        </div>
      </div>

      {/* Live Two-Way Transcript */}
      <div className="flex-1 overflow-y-auto px-5 py-3.5 space-y-3 min-h-[180px]">
        {messages.map((msg) => {
          const isBoss = msg.speaker === 'boss';
          const isJarvis = msg.speaker === 'jarvis';
          const isSecurity = msg.speaker === 'security';
          return (
            <div
              key={msg.id}
              className={`flex flex-col ${isBoss ? 'items-end' : 'items-start'} animate-fade-up`}
            >
              <div className="flex items-center gap-1.5 text-[10px] text-[#647792] mb-1">
                {!isBoss && msg.accent && (
                  <span
                    className="w-1.5 h-1.5 rounded-full"
                    style={{ backgroundColor: msg.accent }}
                    aria-hidden="true"
                  />
                )}
                <span
                  className={
                    isJarvis
                      ? 'text-[#00E5FF] font-medium'
                      : isSecurity
                        ? 'text-[#E25C5C] font-medium'
                        : 'text-[#EAF2FA] font-medium'
                  }
                >
                  {msg.speakerName}
                </span>
                {msg.agentMeta && <span>· {msg.agentMeta}</span>}
                {msg.mood && <span>· {msg.mood}</span>}
                <span className="font-mono uppercase">{msg.language}</span>
                <span className="font-mono-tab">{msg.dhakaTime}</span>
              </div>

              <div
                className={`max-w-[90%] rounded-xl px-3.5 py-2 text-sm leading-relaxed border ${
                  isBoss
                    ? 'bg-[#141C2E] border-slate-400/20 text-white'
                    : isJarvis
                      ? 'bg-[#00E5FF]/[0.06] border-[#00E5FF]/22 text-[#EAF2FA]'
                      : isSecurity
                        ? 'bg-[#E25C5C]/[0.08] border-[#E25C5C]/25 text-[#F6D3D3]'
                        : 'bg-[#090D16] border-slate-400/15 text-[#DCE6F3]'
                }`}
              >
                {msg.text}
              </div>
            </div>
          );
        })}

        {liveUserDraft && (
          <div className="flex flex-col items-end">
            <span className="text-[10px] text-[#98ABC4] mb-1">Listening...</span>
            <div className="max-w-[90%] rounded-xl px-3.5 py-2 text-sm border border-dashed border-slate-400/25 bg-[#141C2E] text-[#C7D4E5]">
              {liveUserDraft}
            </div>
          </div>
        )}

        {liveModelDraft && (
          <div className="flex flex-col items-start">
            <span className="text-[10px] text-[#00E5FF] mb-1">J.A.R.V.E.S speaking...</span>
            <div className="max-w-[90%] rounded-xl px-3.5 py-2 text-sm border border-dashed border-[#00E5FF]/35 bg-[#00E5FF]/[0.05] text-[#EAF2FA]">
              {liveModelDraft}
            </div>
          </div>
        )}
        <div ref={transcriptEndRef} />
      </div>

      {/* Quick Prompts + Composer */}
      <div className="border-t border-slate-400/10 px-4 py-2.5 space-y-2 bg-[#090D16]/80">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          <Sparkles className="w-3.5 h-3.5 text-[#00E5FF] shrink-0" aria-hidden="true" />
          {QUICK_PROMPTS.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => onSendMessage(item.text)}
              className="px-2.5 py-1 rounded-md border border-slate-400/15 text-[11px] text-[#98ABC4] hover:text-white hover:border-[#00E5FF]/40 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {item.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleDictation}
            title={isDictating ? 'Stop voice dictation' : 'Free Fallback SpeechRecognition'}
            className={`p-2 rounded-xl border transition-colors cursor-pointer shrink-0 ${
              isDictating
                ? 'border-[#00E5FF] bg-[#00E5FF]/20 text-[#00E5FF]'
                : 'border-slate-400/20 text-[#98ABC4] hover:text-white'
            }`}
            aria-label={isDictating ? 'Stop voice dictation' : 'Start voice dictation'}
          >
            {isDictating ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>

          <input
            type="text"
            value={composer}
            onChange={(e) => setComposer(e.target.value)}
            placeholder="Talk in বাংলা, English, or हिन्दी..."
            className="flex-1 rounded-xl border border-slate-400/15 bg-[#0E1422] px-3.5 py-2 text-sm text-[#EAF2FA] placeholder:text-[#647792] focus:outline-none focus:border-[#00E5FF]/55"
          />

          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#00E5FF] text-[#090D16] text-xs font-semibold hover:bg-[#55EEFF] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
            Send
          </button>
        </form>
      </div>
    </section>
  );
}
