import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BookOpen,
  Calendar,
  Camera,
  CameraOff,
  ChevronLeft,
  ChevronRight,
  Code2,
  Cpu,
  Globe,
  Grid3X3,
  Mail,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  MoreHorizontal,
  Orbit,
  Palette,
  Radio,
  Send,
  Settings,
  Shield,
  Sliders,
  Sparkles,
  Terminal,
  Volume2,
  Zap,
} from 'lucide-react';
import type {
  AgentConfig,
  AgentStatus,
  BossMood,
  ConnectionStatus,
  JarvisMood,
  LanguageCode,
  SpeakerIdentity,
  TranscriptMessage,
} from '../types/jarvis';

interface OrbitalStageViewProps {
  agents: AgentConfig[];
  agentStatuses: Record<string, AgentStatus>;
  activeSpeakingAgentId: string | null;
  isAssembling: boolean;
  isSpeaking: boolean;
  isMuted: boolean;
  isDictating: boolean;
  pushToTalkActive: boolean;
  bargeInActive: boolean;
  connectionStatus: ConnectionStatus;
  connectionError: string | null;
  freeFallbackActive: boolean;
  localOnlyMode: boolean;
  multimodalMoodEnabled: boolean;
  inputLevel: number;
  outputLevel: number;
  jarvisMood: JarvisMood;
  bossMood: BossMood;
  activeLanguage: LanguageCode;
  speakerIdentity: SpeakerIdentity;
  bossLockStrict: boolean;
  dhakaClock: string;
  messages: TranscriptMessage[];
  liveUserDraft: string;
  liveModelDraft: string;
  jarvisVoiceName: string;
  orbImageUrl: string;
  onConnect: () => void;
  onDisconnect: () => void;
  onToggleMute: () => void;
  onInterrupt: () => void;
  onToggleDictation: () => void;
  onStartAssembly: () => void;
  onStopAssembly: () => void;
  onSendMessage: (text: string) => void;
  onSelectAgentSpeak: (agent: AgentConfig) => void;
  onPrevAgent: () => void;
  onNextAgent: () => void;
  onOpenVoiceLab: () => void;
  onOpenSettings: () => void;
  onToggleLocalOnly: () => void;
  onBossMoodDetected: (mood: BossMood) => void;
  onVideoFrame: (base64Jpeg: string) => void;
}

const AGENT_ICON_MAP: Record<string, typeof Code2> = {
  alexa: Code2,
  friday: Globe,
  nova: Palette,
  spaido: Terminal,
  orion: Calendar,
  vesper: Mail,
  kael: Shield,
  lyra: BookOpen,
  echo: Radio,
  atlas: Cpu,
  pip: Sparkles,
};

const AGENT_GLOW_PALETTE: Record<string, { ring: string; glow: string; bg: string; label: string }> = {
  alexa: { ring: '#00E5FF', glow: 'rgba(0, 229, 255, 0.45)', bg: 'from-[#062438] via-[#0B1C30] to-[#05101F]', label: 'Code Expert' },
  friday: { ring: '#A855F7', glow: 'rgba(168, 85, 247, 0.52)', bg: 'from-[#2A1144] via-[#17122D] to-[#0A0A1B]', label: 'Personal AI' },
  nova: { ring: '#EC4899', glow: 'rgba(236, 72, 153, 0.45)', bg: 'from-[#3B1030] via-[#1B1028] to-[#0A0A18]', label: 'UI & Prompt' },
  spaido: { ring: '#F59E0B', glow: 'rgba(245, 158, 11, 0.42)', bg: 'from-[#382108] via-[#1E150E] to-[#0C0A14]', label: 'Terminal Ops' },
  orion: { ring: '#8B5CF6', glow: 'rgba(139, 92, 246, 0.44)', bg: 'from-[#221442] via-[#14122D] to-[#090B1A]', label: 'Asia/Dhaka Time' },
  vesper: { ring: '#F5B942', glow: 'rgba(245, 185, 66, 0.42)', bg: 'from-[#34260C] via-[#1D1610] to-[#0B0C18]', label: 'Mail & Comms' },
  kael: { ring: '#EF5A6F', glow: 'rgba(239, 90, 111, 0.44)', bg: 'from-[#3B111C] via-[#1F0F1C] to-[#0C0A16]', label: 'Boss Lock Guard' },
  lyra: { ring: '#22D39C', glow: 'rgba(34, 211, 156, 0.42)', bg: 'from-[#0A2E26] via-[#0B1E24] to-[#07111A]', label: 'Memory Curator' },
  echo: { ring: '#F5B942', glow: 'rgba(245, 185, 66, 0.5)', bg: 'from-[#3B260A] via-[#201612] to-[#0B0A14]', label: 'Media Monitor' },
  atlas: { ring: '#38BDF8', glow: 'rgba(56, 189, 248, 0.42)', bg: 'from-[#0B253A] via-[#0F1B2E] to-[#070E1A]', label: 'Research Lead' },
  pip: { ring: '#FB923C', glow: 'rgba(251, 146, 60, 0.45)', bg: 'from-[#3A1E0A] via-[#1F1412] to-[#0C0A16]', label: '30-Excuse Router' },
};

function highlightBossToken(text: string) {
  const parts = text.split(/(Boss)/g);
  return parts.map((part, idx) =>
    part === 'Boss' ? (
      <span key={idx} className="text-[#00E5FF] font-semibold">
        Boss
      </span>
    ) : (
      <span key={idx}>{part}</span>
    )
  );
}

function formatTimer(seconds: number) {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  return [hrs, mins, secs].map((n) => String(n).padStart(2, '0')).join(':');
}

export function OrbitalStageView({
  agents,
  agentStatuses,
  activeSpeakingAgentId,
  isAssembling,
  isSpeaking,
  isMuted,
  isDictating,
  pushToTalkActive,
  bargeInActive,
  connectionStatus,
  connectionError,
  freeFallbackActive,
  localOnlyMode,
  multimodalMoodEnabled,
  inputLevel,
  outputLevel,
  jarvisMood,
  bossMood,
  activeLanguage,
  speakerIdentity,
  bossLockStrict,
  dhakaClock,
  messages,
  liveUserDraft,
  liveModelDraft,
  jarvisVoiceName,
  orbImageUrl,
  onConnect,
  onDisconnect,
  onToggleMute,
  onInterrupt,
  onToggleDictation,
  onStartAssembly,
  onStopAssembly,
  onSendMessage,
  onSelectAgentSpeak,
  onPrevAgent,
  onNextAgent,
  onOpenVoiceLab,
  onOpenSettings,
  onToggleLocalOnly,
  onBossMoodDetected,
  onVideoFrame,
}: OrbitalStageViewProps) {
  const [viewMode, setViewMode] = useState<'orbit' | 'grid'>('orbit');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [composer, setComposer] = useState('');
  const [elapsedSec, setElapsedSec] = useState(7);
  const [camActive, setCamActive] = useState(false);
  const [camError, setCamError] = useState<string | null>(null);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const waveCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const camCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const camStreamRef = useRef<MediaStream | null>(null);
  const lastLumRef = useRef<number>(0);
  const levelRef = useRef({ input: 0, output: 0 });

  useEffect(() => {
    levelRef.current = { input: inputLevel, output: outputLevel };
  }, [inputLevel, outputLevel]);

  // Speaking timer ticking live while speaking or assembling
  useEffect(() => {
    if (!isSpeaking && !isAssembling && connectionStatus !== 'connected') return;
    const id = window.setInterval(() => setElapsedSec((prev) => prev + 1), 1000);
    return () => window.clearInterval(id);
  }, [isSpeaking, isAssembling, connectionStatus]);

  // Optional 1 FPS webcam mood feed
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
          const canvas = camCanvasRef.current;
          if (!video || !canvas || video.readyState < 2) return;
          canvas.width = 240;
          canvas.height = 180;
          const ctx = canvas.getContext('2d');
          if (!ctx) return;
          ctx.drawImage(video, 0, 0, 240, 180);

          const sample = ctx.getImageData(0, 0, 240, 180).data;
          let sum = 0;
          for (let i = 0; i < sample.length; i += 64) {
            sum += 0.299 * sample[i] + 0.587 * sample[i + 1] + 0.114 * sample[i + 2];
          }
          const avgLum = sum / (sample.length / 64);
          const delta = Math.abs(avgLum - lastLumRef.current);
          lastLumRef.current = avgLum;

          if (multimodalMoodEnabled) {
            if (avgLum < 45 && inputLevel < 0.08) onBossMoodDetected('sleepy');
            else if (delta > 16 && inputLevel > 0.35) onBossMoodDetected('stressed');
            else if (inputLevel > 0.55) onBossMoodDetected('angry');
            else if (delta > 12) onBossMoodDetected('distracted');
            else if (avgLum > 125 && inputLevel > 0.18) onBossMoodDetected('happy');
          }

          if (!localOnlyMode && connectionStatus === 'connected') {
            const base64 = canvas.toDataURL('image/jpeg', 0.52).split(',')[1];
            if (base64) onVideoFrame(base64);
          }
        }, 1250);
      } catch (err) {
        const name = err instanceof Error ? err.name : '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setCamError('Boss, Chrome ক্যামেরার অনুমতি আটকে রাখছে। Camera Allow করে আবার চেষ্টা করো।');
        } else if (name === 'NotFoundError') {
          setCamError('Boss, কোনো ক্যামেরা খুঁজে পাই নাই।');
        } else if (name === 'NotReadableError') {
          setCamError('Boss, অন্য অ্যাপ ক্যামেরা ধরে রাখছে।');
        } else if (name === 'SecurityError') {
          setCamError('Boss, ক্যামেরার জন্য অ্যাপটা Fullscreen বা নতুন ট্যাবে খোলো।');
        } else {
          setCamError('Boss, ক্যামেরা চালু করা যায়নি।');
        }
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

  // Horizontal symmetric purple-cyan waveform bursting across the central orb
  useEffect(() => {
    const canvas = waveCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let phase = 0;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const render = () => {
      const dpr = window.devicePixelRatio || 1;
      const w = canvas.clientWidth || 620;
      const h = canvas.clientHeight || 160;
      if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
        canvas.width = w * dpr;
        canvas.height = h * dpr;
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, w, h);

      const midY = h / 2;
      const activeAmp = bargeInActive
        ? 0.42
        : isSpeaking
          ? Math.max(0.45, levelRef.current.output * 1.15)
          : isDictating || pushToTalkActive
            ? Math.max(0.32, levelRef.current.input * 1.3)
            : connectionStatus === 'connected'
              ? 0.24
              : 0.14;

      phase += reduced ? 0 : 0.055 + activeAmp * 0.08;

      const grad = ctx.createLinearGradient(0, 0, w, 0);
      grad.addColorStop(0, 'rgba(0, 229, 255, 0)');
      grad.addColorStop(0.2, 'rgba(0, 229, 255, 0.72)');
      grad.addColorStop(0.5, bargeInActive ? 'rgba(245, 185, 66, 0.95)' : 'rgba(192, 132, 252, 0.95)');
      grad.addColorStop(0.8, 'rgba(168, 85, 247, 0.75)');
      grad.addColorStop(1, 'rgba(168, 85, 247, 0)');

      const layers = [
        { ampScale: 1, freq: 0.032, speed: 1, alpha: 0.9, lw: 1.8 },
        { ampScale: 0.65, freq: 0.05, speed: -1.35, alpha: 0.55, lw: 1.2 },
      ];

      for (const layer of layers) {
        ctx.save();
        ctx.globalAlpha = layer.alpha;
        ctx.strokeStyle = grad;
        ctx.lineWidth = layer.lw;
        ctx.beginPath();
        for (let x = 0; x <= w; x += 3) {
          const norm = Math.abs((x / w) * 2 - 1);
          const env = Math.pow(Math.max(0, 1 - norm), 1.45);
          const wave =
            Math.sin(x * layer.freq + phase * layer.speed) *
            Math.cos(x * 0.014 - phase * 0.6) *
            (h * 0.44) *
            activeAmp *
            layer.ampScale *
            env;
          const y = midY + wave;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();

        // Mirror reflection
        ctx.beginPath();
        for (let x = 0; x <= w; x += 3) {
          const norm = Math.abs((x / w) * 2 - 1);
          const env = Math.pow(Math.max(0, 1 - norm), 1.45);
          const wave =
            Math.sin(x * layer.freq + phase * layer.speed) *
            Math.cos(x * 0.014 - phase * 0.6) *
            (h * 0.44) *
            activeAmp *
            layer.ampScale *
            env;
          const y = midY - wave;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.restore();
      }

      // Soft vertical equalizer ticks inside center
      const bars = 46;
      const barSpan = w * 0.52;
      const startX = (w - barSpan) / 2;
      for (let i = 0; i < bars; i += 1) {
        const bx = startX + (i / (bars - 1)) * barSpan;
        const centerDist = Math.abs((i / (bars - 1)) * 2 - 1);
        const envelope = Math.pow(Math.max(0, 1 - centerDist), 1.2);
        const barH =
          (3 + Math.abs(Math.sin(phase * 1.4 + i * 0.48)) * (26 * activeAmp + 4)) * envelope;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(0, 229, 255, 0.58)' : 'rgba(168, 85, 247, 0.58)';
        ctx.fillRect(bx - 1, midY - barH / 2, 2, barH);
      }

      ctx.restore();
      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(rafId);
  }, [bargeInActive, connectionStatus, isDictating, isSpeaking, pushToTalkActive]);

  const speakingAgent = useMemo(() => {
    if (activeSpeakingAgentId) {
      return agents.find((a) => a.id === activeSpeakingAgentId) ?? null;
    }
    const executing = agents.find((a) => agentStatuses[a.id] === 'executing' || agentStatuses[a.id] === 'reporting');
    return executing ?? null;
  }, [activeSpeakingAgentId, agentStatuses, agents]);

  // Compute Assembly live status breakdown
  const statusCounts = useMemo(() => {
    let speaking = 0;
    let listening = 0;
    let working = 0;
    let standby = 0;
    agents.forEach((a, idx) => {
      const s = agentStatuses[a.id] ?? 'idle';
      if (speakingAgent?.id === a.id || s === 'reporting') speaking += 1;
      else if (s === 'executing') working += 1;
      else if (s === 'ready' && idx % 3 === 0) listening += 1;
      else standby += 1;
    });
    return { speaking, listening, working, standby };
  }, [agentStatuses, agents, speakingAgent]);

  const orbitAgents = useMemo(() => {
    return agents.filter((a) => a.id !== speakingAgent?.id);
  }, [agents, speakingAgent]);

  const latestMessage = useMemo(() => {
    if (liveModelDraft) return liveModelDraft;
    if (liveUserDraft) return liveUserDraft;
    return messages[messages.length - 1]?.text ?? 'Listening... I’m here for you, Boss.';
  }, [liveModelDraft, liveUserDraft, messages]);

  const recentTranscript = useMemo(() => messages.slice(-4), [messages]);

  const centerStatusLine = bargeInActive
    ? 'J.A.R.V.E.S is listening, Boss'
    : speakingAgent
      ? `${speakingAgent.name} is speaking`
      : isSpeaking
        ? 'J.A.R.V.E.S is speaking'
        : connectionStatus === 'connected' || isDictating || pushToTalkActive
          ? 'J.A.R.V.E.S is listening, Boss'
          : 'Listening... I’m here. How can I help?';

  const handleToggleFullscreen = () => {
    if (!document.fullscreenElement && stageRef.current) {
      void stageRef.current.requestFullscreen?.().catch(() => {});
      setIsFullscreen(true);
    } else if (document.fullscreenElement) {
      void document.exitFullscreen?.().catch(() => {});
      setIsFullscreen(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = composer.trim();
    if (!trimmed) return;
    onSendMessage(trimmed);
    setComposer('');
  };

  const getAgentDisplayState = (agent: AgentConfig, idx: number) => {
    const raw = agentStatuses[agent.id] ?? 'idle';
    if (speakingAgent?.id === agent.id || raw === 'reporting') {
      return { text: 'SPEAKING', color: '#F5B942', dot: '#F5B942' };
    }
    if (raw === 'executing') {
      return { text: 'WORKING', color: '#F59E0B', dot: '#F59E0B' };
    }
    if (raw === 'ready') {
      return idx % 3 === 0
        ? { text: 'LISTENING', color: '#A855F7', dot: '#A855F7' }
        : { text: 'ONLINE', color: '#00E5FF', dot: '#22D39C' };
    }
    return idx % 4 === 1
      ? { text: 'WORKING', color: '#A855F7', dot: '#A855F7' }
      : { text: 'ONLINE', color: '#00E5FF', dot: '#22D39C' };
  };

  const speakingPalette = speakingAgent
    ? AGENT_GLOW_PALETTE[speakingAgent.id] ?? AGENT_GLOW_PALETTE.friday
    : null;
  const SpeakingIcon = speakingAgent ? AGENT_ICON_MAP[speakingAgent.id] ?? Sparkles : Sparkles;

  return (
    <div
      ref={stageRef}
      className="relative flex-1 flex flex-col justify-between min-h-[calc(100vh-4rem)] jarvis-cosmos overflow-hidden px-3 sm:px-5 pt-3 pb-4"
    >
      {/* Subtle Top Heading Row inside Agent Assembly Stage */}
      <div className="relative z-20 flex flex-wrap items-start justify-between gap-3 mb-2">
        <div>
          <div className="text-[10px] font-mono tracking-[0.26em] text-[#00E5FF] uppercase">
            Agent Assembly Mode
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-white leading-tight mt-0.5">
            Agent Assembly
          </h1>
          <p className="text-xs text-[#9BB0CB] tracking-wide mt-0.5">
            11 Agents Synchronized · One Intelligence · Asia/Dhaka {dhakaClock}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center p-0.5 rounded-lg jarvis-glass">
            <button
              type="button"
              onClick={() => setViewMode('orbit')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[11px] font-medium tracking-wide transition-colors cursor-pointer whitespace-nowrap ${
                viewMode === 'orbit'
                  ? 'bg-[#00E5FF]/18 text-[#00E5FF] shadow-[0_0_14px_rgba(0,229,255,0.22)]'
                  : 'text-[#9BB0CB] hover:text-white'
              }`}
            >
              <Orbit className="w-3.5 h-3.5" />
              ORBIT VIEW
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[11px] font-medium tracking-wide transition-colors cursor-pointer whitespace-nowrap ${
                viewMode === 'grid'
                  ? 'bg-[#00E5FF]/18 text-[#00E5FF] shadow-[0_0_14px_rgba(0,229,255,0.22)]'
                  : 'text-[#9BB0CB] hover:text-white'
              }`}
            >
              <Grid3X3 className="w-3.5 h-3.5" />
              GRID VIEW
            </button>
          </div>

          <button
            type="button"
            onClick={() => setCamActive((prev) => !prev)}
            title="Toggle multimodal webcam mood detection (max 1 FPS)"
            className={`p-2 rounded-lg jarvis-glass text-xs cursor-pointer transition-colors ${
              camActive ? 'text-[#00E5FF] border-[#00E5FF]/40' : 'text-[#9BB0CB] hover:text-white'
            }`}
          >
            {camActive ? <CameraOff className="w-4 h-4" /> : <Camera className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={handleToggleFullscreen}
            title="Toggle fullscreen"
            className="p-2 rounded-lg jarvis-glass text-[#9BB0CB] hover:text-white cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            title="Settings"
            className="p-2 rounded-lg jarvis-glass text-[#9BB0CB] hover:text-[#00E5FF] cursor-pointer"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Conditional Live Mode Banners */}
      {(bargeInActive || freeFallbackActive || connectionError || camError || isAssembling) && (
        <div className="relative z-20 flex flex-wrap items-center justify-center gap-2 mb-1">
          {bargeInActive && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F5B942]/15 border border-[#F5B942]/45 text-[11px] font-medium text-[#F5B942]">
              <Zap className="w-3 h-3" />
              Barge-in active — J.A.R.V.E.S is listening, Boss
            </span>
          )}
          {isAssembling && (
            <button
              type="button"
              onClick={onStopAssembly}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#A855F7]/20 border border-[#A855F7]/50 text-[11px] font-medium text-[#E9D5FF] cursor-pointer"
            >
              Assembly Running ({statusCounts.speaking + statusCounts.listening + statusCounts.standby}/11) · Click to stop
            </button>
          )}
          {freeFallbackActive && (
            <span className="px-3 py-1 rounded-full bg-[#00E5FF]/12 border border-[#00E5FF]/35 text-[11px] text-[#00E5FF]">
              Free Fallback Mode ({activeLanguage.toUpperCase()} SpeechRecognition + 30-Excuse Router)
            </span>
          )}
          {connectionError && (
            <span className="px-3 py-1 rounded-full bg-[#EF5A6F]/15 border border-[#EF5A6F]/40 text-[11px] text-[#FDA4AF]">
              {connectionError}
            </span>
          )}
          {camError && (
            <button
              type="button"
              onClick={() => setCamError(null)}
              className="px-3 py-1 rounded-full bg-[#F59E0B]/15 border border-[#F59E0B]/40 text-[11px] text-[#FCD34D] cursor-pointer"
            >
              {camError} ×
            </button>
          )}
        </div>
      )}

      {/* Optional compact webcam mood PiP */}
      {camActive && (
        <div className="fixed bottom-28 right-5 z-40 w-28 rounded-xl overflow-hidden jarvis-glass-glow">
          <video ref={videoRef} muted playsInline className="w-full h-20 object-cover scale-x-[-1]" />
          <div className="text-[9px] font-mono text-center py-0.5 text-[#00E5FF]">
            {localOnlyMode ? 'LOCAL MOOD' : '1 FPS'} · {bossMood.toUpperCase()}
          </div>
        </div>
      )}
      <canvas ref={camCanvasRef} className="hidden" />

      {/* MAIN ORBITAL STAGE OR GRID VIEW */}
      {viewMode === 'orbit' ? (
        <div className="relative z-10 flex-1 flex flex-col lg:flex-row items-center justify-center min-h-[430px] sm:min-h-[500px] my-1">
          {/* Left-Side Speaking Agent Spotlight (when an agent speaks) */}
          {speakingAgent && speakingPalette && (
            <div className="lg:absolute lg:left-2 lg:top-1/2 lg:-translate-y-1/2 z-30 flex flex-col items-center mb-4 lg:mb-0 animate-fade-up">
              <div className="relative flex items-center justify-center w-36 h-36 sm:w-44 sm:h-44">
                <span
                  className="absolute inset-0 rounded-full border animate-ring-pulse"
                  style={{ borderColor: speakingPalette.ring }}
                />
                <span
                  className="absolute inset-3 rounded-full border animate-spin-slow"
                  style={{
                    borderColor: `${speakingPalette.ring}88`,
                    borderStyle: 'dashed',
                  }}
                />
                <div
                  className={`relative w-24 h-24 sm:w-28 sm:h-28 rounded-full flex items-center justify-center bg-gradient-to-br ${speakingPalette.bg} border-2`}
                  style={{
                    borderColor: speakingPalette.ring,
                    boxShadow: `0 0 42px ${speakingPalette.glow}, inset 0 0 18px ${speakingPalette.glow}`,
                  }}
                >
                  <SpeakingIcon className="w-10 h-10 text-white drop-shadow-[0_0_12px_rgba(255,255,255,0.65)]" />
                  <span className="absolute bottom-1.5 right-1.5 w-3.5 h-3.5 rounded-full bg-[#22D39C] border-2 border-[#05070D]" />
                </div>
              </div>

              <div className="mt-2 jarvis-glass-glow rounded-xl px-4 py-2.5 text-center min-w-[188px]">
                <div className="flex items-center justify-center gap-1.5 text-[11px] text-[#00E5FF]">
                  <Activity className="w-3.5 h-3.5" />
                  {speakingAgent.name} is speaking
                </div>
                <div className="font-display text-lg font-semibold text-white tracking-wide mt-0.5">
                  {speakingAgent.name}
                </div>
                <div className="flex items-center justify-center gap-1.5 text-[11px] text-[#9BB0CB]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#22D39C]" />
                  {speakingPalette.label} · Online
                </div>
              </div>
            </div>
          )}

          {/* Concentric Orbital Constellation + Central J.A.R.V.E.S Orb */}
          <div className="relative w-[320px] h-[320px] sm:w-[440px] sm:h-[440px] lg:w-[480px] lg:h-[480px] 2xl:w-[560px] 2xl:h-[560px] flex items-center justify-center shrink-0">
            {/* Rotating SVG Orbit Rings & Radial Connection Filaments */}
            <svg
              viewBox="0 0 600 600"
              className="absolute inset-0 w-full h-full pointer-events-none"
            >
              <defs>
                <linearGradient id="jarvisRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#00E5FF" stopOpacity="0.48" />
                  <stop offset="50%" stopColor="#A855F7" stopOpacity="0.34" />
                  <stop offset="100%" stopColor="#00E5FF" stopOpacity="0.45" />
                </linearGradient>
                <linearGradient id="jarvisBeamGrad" x1="0%" y1="50%" x2="100%" y2="50%">
                  <stop offset="0%" stopColor="#F5B942" stopOpacity="0.9" />
                  <stop offset="100%" stopColor="#00E5FF" stopOpacity="0.85" />
                </linearGradient>
              </defs>

              {/* Outer orbit circles */}
              <circle cx="300" cy="300" r="268" fill="none" stroke="url(#jarvisRingGrad)" strokeWidth="1" strokeDasharray="3 5" opacity="0.55" />
              <circle cx="300" cy="300" r="236" fill="none" stroke="rgba(168, 85, 247, 0.25)" strokeWidth="1" />
              <circle cx="300" cy="300" r="184" fill="none" stroke="rgba(0, 229, 255, 0.18)" strokeWidth="1" strokeDasharray="8 6" />
              <circle cx="300" cy="300" r="134" fill="none" stroke="rgba(139, 92, 246, 0.32)" strokeWidth="1.2" />

              {/* Crosshair calibration ticks */}
              <line x1="300" y1="20" x2="300" y2="580" stroke="rgba(148,163,184,0.08)" strokeWidth="1" />
              <line x1="20" y1="300" x2="580" y2="300" stroke="rgba(148,163,184,0.08)" strokeWidth="1" />

              {/* Thin glowing filaments linking each orbiting agent to the central orb */}
              {orbitAgents.map((agent, idx) => {
                const angle = ((idx / Math.max(1, orbitAgents.length)) * 360 - 90) * (Math.PI / 180);
                const x2 = 300 + Math.cos(angle) * 236;
                const y2 = 300 + Math.sin(angle) * 236;
                const pal = AGENT_GLOW_PALETTE[agent.id] ?? AGENT_GLOW_PALETTE.alexa;
                return (
                  <line
                    key={`line-${agent.id}`}
                    x1="300"
                    y1="300"
                    x2={x2}
                    y2={y2}
                    stroke={pal.ring}
                    strokeOpacity="0.22"
                    strokeWidth="0.9"
                  />
                );
              })}

              {/* Glowing link line from left speaking spotlight to center orb */}
              {speakingAgent && (
                <line
                  x1="0"
                  y1="300"
                  x2="232"
                  y2="300"
                  stroke="url(#jarvisBeamGrad)"
                  strokeWidth="2"
                  strokeDasharray="6 4"
                  opacity="0.85"
                />
              )}
            </svg>

            {/* Horizontal live waveform beam bursting through the center orb */}
            <canvas
              ref={waveCanvasRef}
              className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[300px] sm:w-[430px] lg:w-[490px] 2xl:w-[590px] h-[108px] sm:h-[135px] pointer-events-none z-10"
            />

            {/* Central J.A.R.V.E.S Orb */}
            <div className="relative z-20 flex flex-col items-center justify-center">
              <div className="relative flex items-center justify-center w-[144px] h-[144px] sm:w-[178px] sm:h-[178px]">
                <span className="absolute inset-0 rounded-full border border-[#A855F7]/50 animate-spin-slow border-dashed" />
                <span className="absolute inset-2 rounded-full border border-[#00E5FF]/45 animate-spin-reverse" />
                <div
                  className={`relative w-[114px] h-[114px] sm:w-[144px] sm:h-[144px] rounded-full overflow-hidden border-2 border-[#A855F7]/70 transition-transform duration-300 ${
                    isSpeaking
                      ? 'scale-[1.06] shadow-[0_0_65px_rgba(168,85,247,0.65),0_0_32px_rgba(0,229,255,0.45)]'
                      : 'animate-breathe shadow-[0_0_48px_rgba(124,58,237,0.48),0_0_24px_rgba(0,229,255,0.3)]'
                  }`}
                >
                  <img
                    src={orbImageUrl}
                    alt="J.A.R.V.E.S Central Orb"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover scale-[1.2] hue-rotate-[175deg] saturate-150"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#090D16]/75 via-[#6D28D9]/25 to-[#00E5FF]/15" />
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2">
                    <span className="font-display text-xs sm:text-sm font-semibold tracking-[0.26em] text-white drop-shadow-[0_0_8px_rgba(0,229,255,0.8)]">
                      J.A.R.V.E.S
                    </span>
                    <span className="text-[9px] sm:text-[10px] text-[#00E5FF] mt-0.5 tracking-wide">
                      {bargeInActive
                        ? 'listening, Boss'
                        : isSpeaking
                          ? 'is speaking...'
                          : connectionStatus === 'connected'
                            ? 'is listening'
                            : jarvisMood.toLowerCase()}
                    </span>
                    {/* Moving bottom waveform bars inside orb */}
                    <div className="flex items-center gap-[3px] mt-2 h-3">
                      {[0, 1, 2, 3, 4, 5, 6].map((b) => (
                        <span
                          key={b}
                          className={`w-[2px] h-full rounded-full ${
                            b % 2 === 0 ? 'bg-[#00E5FF]' : 'bg-[#C084FC]'
                          } ${isSpeaking || connectionStatus === 'connected' || isDictating ? 'animate-eq-bar' : 'opacity-45'}`}
                          style={{ animationDelay: `${b * 0.11}s` }}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-2.5 text-center">
                <div className="text-[11px] font-medium text-[#E2E8F0] tracking-wide">
                  {centerStatusLine}
                </div>
                <div className="flex items-center justify-center gap-2 text-[10px] font-mono text-[#7C8FAC] mt-0.5">
                  <span className="text-[#22D39C]">● {speakerIdentity === 'KM Rafi Chowdhury' ? (bossLockStrict ? 'BOSS LOCK' : 'RELAXED') : 'INTRUDER'}</span>
                  <span>·</span>
                  <span>BOSS: {bossMood.toUpperCase()}</span>
                </div>
              </div>
            </div>

            {/* 11 Orbiting Agent Nodes around the Circle */}
            {orbitAgents.map((agent, idx) => {
              const angle = ((idx / Math.max(1, orbitAgents.length)) * 360 - 90) * (Math.PI / 180);
              const radiusPct = 39.5;
              const leftPct = 50 + Math.cos(angle) * radiusPct;
              const topPct = 50 + Math.sin(angle) * radiusPct;
              const pal = AGENT_GLOW_PALETTE[agent.id] ?? AGENT_GLOW_PALETTE.alexa;
              const Icon = AGENT_ICON_MAP[agent.id] ?? Sparkles;
              const state = getAgentDisplayState(agent, idx);
              const isDimmed = Boolean(speakingAgent && speakingAgent.id !== agent.id);

              return (
                <button
                  key={agent.id}
                  type="button"
                  onClick={() => onSelectAgentSpeak(agent)}
                  style={{
                    left: `${leftPct}%`,
                    top: `${topPct}%`,
                  }}
                  title={`${agent.name} (${agent.age}, ${agent.gender}) — Click to test voice`}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 z-20 flex flex-col items-center group cursor-pointer transition-all duration-500 ${
                    isDimmed ? 'opacity-55 scale-90 hover:opacity-100 hover:scale-105' : 'hover:scale-110'
                  }`}
                >
                  <div
                    className={`relative w-10 h-10 sm:w-12 sm:h-12 lg:w-14 lg:h-14 rounded-full flex items-center justify-center bg-gradient-to-br ${pal.bg} border-2 transition-shadow`}
                    style={{
                      borderColor: pal.ring,
                      boxShadow: `0 0 18px ${pal.glow}`,
                    }}
                  >
                    <Icon className="w-4 h-4 sm:w-5 sm:h-5 text-white/95" />
                    <span
                      className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full border-2 border-[#05070D]"
                      style={{ backgroundColor: state.dot }}
                    />
                  </div>
                  <span className="mt-1 font-display text-[9px] sm:text-[10px] font-semibold tracking-[0.16em] text-white whitespace-nowrap drop-shadow">
                    {agent.name.toUpperCase()}
                  </span>
                  <span
                    className="hidden sm:inline-block text-[8px] font-mono tracking-wider whitespace-nowrap"
                    style={{ color: state.color }}
                  >
                    ● {state.text}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Right Bottom Assembly Status + Active Channel Panels (matching reference image) */}
          <div className="hidden xl:flex flex-col gap-2.5 absolute right-1 bottom-1 z-20 w-[212px] 2xl:w-[240px]">
            <div className="jarvis-glass rounded-xl p-3.5 space-y-2.5">
              <div className="flex items-center justify-between text-[10px] font-mono tracking-widest">
                <span className="text-[#9BB0CB]">ASSEMBLY STATUS</span>
                <span className="text-[#22D39C]">11 / 11 ONLINE</span>
              </div>

              <div className="space-y-1.5 text-[11px]">
                <div>
                  <div className="flex justify-between text-[#9BB0CB] mb-0.5">
                    <span>Speaking</span>
                    <span className="font-mono-tab text-[#F5B942]">{statusCounts.speaking}</span>
                  </div>
                  <div className="h-1 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-[#F5B942] transition-all"
                      style={{ width: `${(statusCounts.speaking / 11) * 100}%` }}
                    />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between text-[#9BB0CB] mb-0.5">
                    <span>Listening</span>
                    <span className="font-mono-tab text-[#A855F7]">{statusCounts.listening}</span>
                  </div>
                  <div className="h-1 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-[#A855F7] transition-all"
                      style={{ width: `${(statusCounts.listening / 11) * 100}%` }}
                    />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between text-[#9BB0CB] mb-0.5">
                    <span>Standby</span>
                    <span className="font-mono-tab text-[#00E5FF]">{statusCounts.standby}</span>
                  </div>
                  <div className="h-1 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-[#00E5FF] transition-all"
                      style={{ width: `${(statusCounts.standby / 11) * 100}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="pt-2 border-t border-white/10 flex items-center justify-between text-[10px] font-mono text-[#7C8FAC]">
                <span>Sync Latency 12ms</span>
                <span className="text-[#22D39C]">● Network Stable</span>
              </div>
            </div>

            <div className="jarvis-glass-glow rounded-xl p-3.5 space-y-2">
              <div className="flex items-center justify-between text-[10px] font-mono tracking-widest text-[#9BB0CB]">
                <span>ACTIVE CHANNEL</span>
                <span className="text-[#00E5FF]">{localOnlyMode ? 'LOCAL' : 'LIVE'}</span>
              </div>
              <div className="text-xs font-medium text-white truncate">
                {speakingAgent
                  ? `${speakingAgent.name.toUpperCase()} — Specialist Voice`
                  : `J.A.R.V.E.S — ${jarvisVoiceName}`}
              </div>
              <div className="flex items-end justify-between gap-[2px] h-7 pt-1">
                {Array.from({ length: 28 }).map((_, i) => (
                  <span
                    key={i}
                    className={`w-[2px] rounded-full ${
                      i % 3 === 0 ? 'bg-[#00E5FF]' : i % 2 === 0 ? 'bg-[#F5B942]' : 'bg-[#A855F7]'
                    } ${isSpeaking || connectionStatus === 'connected' ? 'animate-eq-bar' : 'opacity-45'}`}
                    style={{
                      height: `${35 + ((i * 19) % 62)}%`,
                      animationDelay: `${(i % 8) * 0.08}s`,
                    }}
                  />
                ))}
              </div>
              <div className="text-[9px] font-mono tracking-widest text-[#5D708D] flex justify-between">
                <span>ENCRYPTED · BOSS LOCK</span>
                <span>UTC+6</span>
              </div>
            </div>
          </div>

          {/* Bottom-Left Live Transcript Card (matching reference image) */}
          <div className="hidden xl:flex flex-col absolute left-1 bottom-1 z-20 w-[224px] 2xl:w-[264px] jarvis-glass rounded-xl p-3 space-y-2">
            <div className="flex items-center justify-between text-[10px] font-mono tracking-widest text-[#9BB0CB]">
              <span>LIVE TRANSCRIPT</span>
              <span className="text-[#00E5FF]">{messages.length}</span>
            </div>
            <div className="space-y-2 max-h-[152px] overflow-y-auto pr-1">
              {recentTranscript.map((m) => (
                <div key={m.id} className="space-y-0.5">
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="flex items-center gap-1.5 font-medium text-white">
                      <span
                        className="w-1.5 h-1.5 rounded-full"
                        style={{
                          backgroundColor:
                            m.speaker === 'jarvis'
                              ? '#00E5FF'
                              : m.speaker === 'security'
                                ? '#EF5A6F'
                                : m.accent ?? '#A855F7',
                        }}
                      />
                      {m.speakerName}
                    </span>
                    <span className="font-mono-tab text-[#5D708D]">{m.dhakaTime}</span>
                  </div>
                  <p className="text-[11px] text-[#9BB0CB] leading-snug line-clamp-2 pl-3">
                    {highlightBossToken(m.text)}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        /* Grid View Mode (all 11 agents neatly visible) */
        <div className="relative z-10 flex-1 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-3 py-4 overflow-y-auto content-start">
          {agents.map((agent, idx) => {
            const pal = AGENT_GLOW_PALETTE[agent.id] ?? AGENT_GLOW_PALETTE.alexa;
            const Icon = AGENT_ICON_MAP[agent.id] ?? Sparkles;
            const state = getAgentDisplayState(agent, idx);
            return (
              <button
                key={agent.id}
                type="button"
                onClick={() => onSelectAgentSpeak(agent)}
                className="jarvis-glass rounded-xl p-4 flex flex-col items-center text-center gap-2 hover:border-[#00E5FF]/50 transition-all cursor-pointer"
              >
                <div
                  className={`relative w-14 h-14 rounded-full flex items-center justify-center bg-gradient-to-br ${pal.bg} border-2`}
                  style={{ borderColor: pal.ring, boxShadow: `0 0 22px ${pal.glow}` }}
                >
                  <Icon className="w-6 h-6 text-white" />
                  <span
                    className="absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-[#05070D]"
                    style={{ backgroundColor: state.dot }}
                  />
                </div>
                <div className="font-display text-sm font-semibold text-white">{agent.name}</div>
                <div className="text-[11px] text-[#9BB0CB] line-clamp-1">{agent.specialty}</div>
                <div className="text-[10px] font-mono" style={{ color: state.color }}>
                  ● {state.text}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Compact Transcript + Assembly Status row for tablet/mobile (< xl) */}
      {viewMode === 'orbit' && (
        <div className="relative z-20 grid grid-cols-1 sm:grid-cols-2 gap-2.5 xl:hidden mt-2 mb-1">
          <div className="jarvis-glass rounded-xl p-3 space-y-1.5">
            <div className="flex items-center justify-between text-[10px] font-mono tracking-widest text-[#9BB0CB]">
              <span>LIVE TRANSCRIPT</span>
              <span className="text-[#00E5FF]">{messages.length}</span>
            </div>
            <div className="space-y-1 max-h-20 overflow-y-auto">
              {recentTranscript.slice(-2).map((m) => (
                <div key={m.id} className="text-[11px] text-[#9BB0CB] leading-snug truncate">
                  <span className="text-white font-medium mr-1.5">{m.speakerName}:</span>
                  {highlightBossToken(m.text)}
                </div>
              ))}
            </div>
          </div>

          <div className="jarvis-glass rounded-xl p-3 space-y-1.5">
            <div className="flex items-center justify-between text-[10px] font-mono tracking-widest">
              <span className="text-[#9BB0CB]">ASSEMBLY STATUS</span>
              <span className="text-[#22D39C]">11 / 11 ONLINE</span>
            </div>
            <div className="grid grid-cols-3 gap-2 text-[10px] font-mono">
              <div className="space-y-1">
                <div className="flex justify-between text-[#9BB0CB]">
                  <span>Speaking</span>
                  <span className="text-[#F5B942]">{statusCounts.speaking}</span>
                </div>
                <div className="h-1 rounded-full bg-white/10 overflow-hidden">
                  <div className="h-full bg-[#F5B942]" style={{ width: `${(statusCounts.speaking / 11) * 100}%` }} />
                </div>
              </div>
              <div className="space-y-1">
                <div className="flex justify-between text-[#9BB0CB]">
                  <span>Listening</span>
                  <span className="text-[#A855F7]">{statusCounts.listening}</span>
                </div>
                <div className="h-1 rounded-full bg-white/10 overflow-hidden">
                  <div className="h-full bg-[#A855F7]" style={{ width: `${(statusCounts.listening / 11) * 100}%` }} />
                </div>
              </div>
              <div className="space-y-1">
                <div className="flex justify-between text-[#9BB0CB]">
                  <span>Standby</span>
                  <span className="text-[#00E5FF]">{statusCounts.standby}</span>
                </div>
                <div className="h-1 rounded-full bg-white/10 overflow-hidden">
                  <div className="h-full bg-[#00E5FF]" style={{ width: `${(statusCounts.standby / 11) * 100}%` }} />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Bottom Center Long Dark Glass Transcript / Command Bar + Voice Controls */}
      <div className="relative z-20 flex flex-col items-center gap-2.5 pt-1">
        <form
          onSubmit={handleSubmit}
          className="w-full max-w-2xl jarvis-glass-glow rounded-full px-2.5 py-1.5 flex items-center gap-2.5"
        >
          <button
            type="button"
            onClick={onToggleDictation}
            className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
              isDictating || pushToTalkActive
                ? 'bg-[#00E5FF] text-[#05070D] shadow-[0_0_16px_rgba(0,229,255,0.65)]'
                : 'bg-[#00E5FF]/15 text-[#00E5FF] border border-[#00E5FF]/35 hover:bg-[#00E5FF]/25'
            }`}
            aria-label="Toggle voice input"
          >
            <Mic className="w-4 h-4" />
          </button>

          <div className="relative flex-1 min-w-0 flex items-center">
            {!composer && (
              <span className="pointer-events-none absolute inset-0 flex items-center text-xs sm:text-sm text-[#9BB0CB] truncate pr-2">
                {highlightBossToken(latestMessage.slice(0, 88))}
              </span>
            )}
            <input
              type="text"
              value={composer}
              onChange={(e) => setComposer(e.target.value)}
              aria-label="Command or message J.A.R.V.E.S"
              className="relative w-full bg-transparent text-xs sm:text-sm text-white focus:outline-none min-w-0"
            />
          </div>

          <span className="hidden sm:inline font-mono-tab text-[11px] text-[#7C8FAC] shrink-0">
            {formatTimer(elapsedSec)}
          </span>

          <button
            type="button"
            onClick={onToggleLocalOnly}
            title="Toggle Local-Only Mode"
            className="hidden sm:flex p-1.5 text-[#7C8FAC] hover:text-[#00E5FF] cursor-pointer"
          >
            <MoreHorizontal className="w-4 h-4" />
          </button>

          <button
            type="submit"
            className="w-8 h-8 rounded-full bg-gradient-to-br from-[#00E5FF] to-[#8B5CF6] text-white flex items-center justify-center shrink-0 hover:brightness-110 transition-all cursor-pointer shadow-[0_0_16px_rgba(139,92,246,0.5)]"
            aria-label="Send message"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </form>

        {/* Push-to-Talk & Voice Control Row */}
        <div className="flex items-center justify-center gap-3 sm:gap-4">
          <button
            type="button"
            onClick={onToggleMute}
            title={isMuted ? 'Unmute microphone' : 'Mute microphone'}
            className="w-9 h-9 rounded-full jarvis-glass flex items-center justify-center text-[#9BB0CB] hover:text-white cursor-pointer"
          >
            {isMuted ? <MicOff className="w-4 h-4 text-[#EF5A6F]" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onPrevAgent}
            title="Previous agent focus"
            className="w-9 h-9 rounded-full jarvis-glass flex items-center justify-center text-[#9BB0CB] hover:text-white cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              if (connectionStatus === 'connected') onDisconnect();
              else if (isSpeaking || isAssembling) onInterrupt();
              else onConnect();
            }}
            className={`relative w-12 h-12 rounded-full flex items-center justify-center transition-all cursor-pointer ${
              connectionStatus === 'connected' || pushToTalkActive || isDictating
                ? 'bg-gradient-to-br from-[#00E5FF] to-[#A855F7] text-[#05070D] shadow-[0_0_28px_rgba(0,229,255,0.65)] scale-105'
                : 'bg-gradient-to-br from-[#16203C] to-[#281546] border border-[#00E5FF]/55 text-[#00E5FF] shadow-[0_0_22px_rgba(168,85,247,0.35)] hover:scale-105'
            }`}
            title="Connect Live Voice / Interrupt"
          >
            <Mic className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={onNextAgent}
            title="Next agent focus"
            className="w-9 h-9 rounded-full jarvis-glass flex items-center justify-center text-[#9BB0CB] hover:text-white cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onOpenVoiceLab}
            title="Open Voice Lab (11-agent tuning)"
            className="w-9 h-9 rounded-full jarvis-glass flex items-center justify-center text-[#9BB0CB] hover:text-[#00E5FF] cursor-pointer"
          >
            <Sliders className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-2 text-[10px] font-mono tracking-wider text-[#5D708D]">
          <span className={pushToTalkActive ? 'text-[#00E5FF]' : ''}>Push to Talk</span>
          <span>·</span>
          <span>Hold SPACE</span>
          <span>·</span>
          <button
            type="button"
            onClick={isAssembling ? onStopAssembly : onStartAssembly}
            className="text-[#00E5FF] hover:underline cursor-pointer"
          >
            {isAssembling ? 'Stop Assembly' : 'Start Assembly'}
          </button>
        </div>
      </div>
    </div>
  );
}
