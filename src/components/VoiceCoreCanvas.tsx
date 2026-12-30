import { useEffect, useRef } from 'react';
import type { ConnectionStatus, JarvisMood } from '../types/jarvis';

interface VoiceCoreCanvasProps {
  inputLevel: number;
  outputLevel: number;
  status: ConnectionStatus;
  mood: JarvisMood;
  isSpeaking: boolean;
  isListening: boolean;
  bargeInActive: boolean;
  orbImageUrl: string;
}

const MOOD_COLORS: Record<JarvisMood, { primary: string; secondary: string }> = {
  Affectionate: { primary: '0, 229, 255', secondary: '245, 166, 35' },
  Playful: { primary: '0, 229, 255', secondary: '251, 188, 70' },
  Jealous: { primary: '232, 121, 160', secondary: '0, 229, 255' },
  Ragi: { primary: '226, 92, 92', secondary: '245, 130, 60' },
  Pouting: { primary: '198, 152, 224', secondary: '0, 229, 255' },
  Protective: { primary: '226, 92, 92', secondary: '0, 229, 255' },
  Focused: { primary: '0, 229, 255', secondary: '88, 166, 214' },
  Sleepy: { primary: '148, 163, 184', secondary: '0, 229, 255' },
};

export function VoiceCoreCanvas({
  inputLevel,
  outputLevel,
  status,
  mood,
  isSpeaking,
  isListening,
  bargeInActive,
  orbImageUrl,
}: VoiceCoreCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const levelRef = useRef({ input: 0, output: 0 });

  useEffect(() => {
    levelRef.current = { input: inputLevel, output: outputLevel };
  }, [inputLevel, outputLevel]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let phase = 0;
    let smoothLevel = 0;
    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const draw = () => {
      const dpr = window.devicePixelRatio || 1;
      const size = canvas.clientWidth || 260;
      if (canvas.width !== size * dpr || canvas.height !== size * dpr) {
        canvas.width = size * dpr;
        canvas.height = size * dpr;
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, size, size);

      const cx = size / 2;
      const cy = size / 2;
      const baseRadius = size * 0.33;
      const activeEnergy = isSpeaking
        ? Math.max(0.24, levelRef.current.output)
        : isListening
          ? Math.max(0.1, levelRef.current.input)
          : status === 'connected'
            ? 0.06
            : 0.025;

      smoothLevel += (activeEnergy - smoothLevel) * 0.18;
      phase += prefersReduced ? 0 : 0.026 + smoothLevel * 0.07;

      const palette = bargeInActive
        ? { primary: '245, 166, 35', secondary: '226, 92, 92' }
        : MOOD_COLORS[mood];

      // Ambient Stark HUD radial halo (#00E5FF)
      const halo = ctx.createRadialGradient(cx, cy, baseRadius * 0.35, cx, cy, size * 0.49);
      halo.addColorStop(0, `rgba(${palette.primary}, ${0.18 + smoothLevel * 0.24})`);
      halo.addColorStop(0.55, `rgba(${palette.secondary}, ${0.06 + smoothLevel * 0.08})`);
      halo.addColorStop(1, 'rgba(9, 13, 22, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, size * 0.49, 0, Math.PI * 2);
      ctx.fill();

      // Rotating segmented Stark arcs
      for (let i = 0; i < 3; i += 1) {
        const start = phase * (i % 2 === 0 ? 0.55 : -0.42) + i * ((Math.PI * 2) / 3);
        const span = 1.05 + (i === 0 ? 0.4 : 0);
        ctx.beginPath();
        ctx.arc(cx, cy, baseRadius + 29 + i * 3, start, start + span);
        ctx.strokeStyle = `rgba(${palette.primary}, ${0.42 - i * 0.08 + smoothLevel * 0.25})`;
        ctx.lineWidth = i === 0 ? 2 : 1.25;
        ctx.stroke();
      }

      // Precision radial dial ticks
      const tickCount = 60;
      for (let i = 0; i < tickCount; i += 1) {
        const angle = (i / tickCount) * Math.PI * 2 + phase * 0.06;
        const isMajor = i % 5 === 0;
        const rInner = baseRadius + (isMajor ? 18 : 21);
        const rOuter = baseRadius + (isMajor ? 25 : 23) + (isMajor ? smoothLevel * 9 : smoothLevel * 4);
        ctx.strokeStyle = isMajor
          ? `rgba(${palette.primary}, ${0.42 + smoothLevel * 0.38})`
          : 'rgba(0, 229, 255, 0.14)';
        ctx.lineWidth = isMajor ? 1.5 : 1;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(angle) * rInner, cy + Math.sin(angle) * rInner);
        ctx.lineTo(cx + Math.cos(angle) * rOuter, cy + Math.sin(angle) * rOuter);
        ctx.stroke();
      }

      // Reactive acoustic waveform ring
      const points = 96;
      ctx.beginPath();
      for (let i = 0; i <= points; i += 1) {
        const theta = (i / points) * Math.PI * 2;
        const wave1 = Math.sin(theta * 6 + phase * 2.4) * (2.5 + smoothLevel * 20);
        const wave2 = Math.cos(theta * 12 - phase * 1.7) * (1.2 + smoothLevel * 10);
        const r = baseRadius + 9 + wave1 + wave2;
        const x = cx + Math.cos(theta) * r;
        const y = cy + Math.sin(theta) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.strokeStyle = `rgba(${isSpeaking ? palette.primary : palette.secondary}, ${0.65 + smoothLevel * 0.32})`;
      ctx.lineWidth = isSpeaking ? 2.1 : 1.4;
      ctx.stroke();

      ctx.restore();
      rafId = window.requestAnimationFrame(draw);
    };

    rafId = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(rafId);
  }, [status, mood, isSpeaking, isListening, bargeInActive]);

  return (
    <div className="relative flex items-center justify-center w-[228px] h-[228px] sm:w-[258px] sm:h-[258px] mx-auto select-none">
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full pointer-events-none" />
      <div
        className={`relative w-[134px] h-[134px] sm:w-[152px] sm:h-[152px] rounded-full overflow-hidden border bg-[#090D16] transition-transform duration-300 ${
          bargeInActive
            ? 'border-[#F5A623]/80 shadow-[0_0_45px_rgba(245,166,35,0.3)] scale-[1.03]'
            : 'border-[#00E5FF]/40 shadow-[0_0_45px_rgba(0,229,255,0.18)]'
        } ${isSpeaking ? 'scale-[1.045]' : isListening ? 'scale-[1.02]' : 'animate-breathe'}`}
      >
        <img
          src={orbImageUrl}
          alt="J.A.R.V.E.S HUD Core"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover scale-[1.18] animate-spin-slow"
        />
        <div className="absolute inset-0 rounded-full ring-1 ring-inset ring-[#00E5FF]/25 bg-gradient-to-t from-[#090D16]/45 via-transparent to-transparent" />
      </div>
    </div>
  );
}
