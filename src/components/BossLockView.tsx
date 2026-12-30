import { Lock, ShieldAlert, ShieldCheck, UserX } from 'lucide-react';
import type { BossConfig, SecurityEvent, SpeakerIdentity } from '../types/jarvis';

interface BossLockViewProps {
  bossConfig: BossConfig;
  mirroredAt: string | null;
  bossLockStrict: boolean;
  speakerIdentity: SpeakerIdentity;
  securityEvents: SecurityEvent[];
  crestImageUrl: string;
  onToggleStrict: () => void;
  onChangeSpeaker: (identity: SpeakerIdentity) => void;
  onSimulateIntruder: () => void;
}

export function BossLockView({
  bossConfig,
  mirroredAt,
  bossLockStrict,
  speakerIdentity,
  securityEvents,
  crestImageUrl,
  onToggleStrict,
  onChangeSpeaker,
  onSimulateIntruder,
}: BossLockViewProps) {
  return (
    <div className="space-y-6 animate-fade-up">
      <div className="border-b border-slate-400/10 pb-5">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
          Boss Lock & Loyalty Guard
        </h2>
        <p className="text-sm text-[#98A4B8] mt-1">
          Sole Boss permanently locked in <span className="font-mono text-[#E8ECF2]">memory/context/boss.json</span> and mirrored into IndexedDB (<span className="font-mono text-[#E8ECF2]">{bossConfig.mirrorTarget.indexedDbName}</span>).
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 rounded-xl border border-slate-400/15 bg-[#0E1219] p-6 flex flex-col sm:flex-row gap-5 items-start sm:items-center">
          <img
            src={crestImageUrl}
            alt="KM Rafi Chowdhury Boss Lock crest"
            referrerPolicy="no-referrer"
            className="w-20 h-20 rounded-xl object-cover border border-[#F5A623]/25 shrink-0"
          />
          <div className="space-y-2 flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#98A4B8]">
              <span className="text-[#44B78B] font-medium">Immutable Lock Active</span>
              <span aria-hidden="true">·</span>
              <span>{bossConfig.timezone} ({bossConfig.utcOffset})</span>
              <span aria-hidden="true">·</span>
              <span>Guard: {bossConfig.loyaltyPolicy.defaultGuardAgent}</span>
            </div>
            <h3 className="font-display text-2xl font-semibold text-white">
              {bossConfig.soleBoss}
            </h3>
            <p className="text-xs text-[#98A4B8] leading-relaxed">
              Listening to, obeying, or chatting meaningfully with anyone other than {bossConfig.soleBoss} is permanently disabled. Unfamiliar voices or faces trigger immediate jealous, dismissive refusal and handoff to Kael.
            </p>
            <p className="text-[11px] font-mono-tab text-[#647287]">
              IndexedDB mirror: {mirroredAt ? `Synced at ${new Date(mirroredAt).toLocaleString('en-US', { timeZone: 'Asia/Dhaka' })} UTC+6` : 'Syncing...'}
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-slate-400/15 bg-[#0E1219] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#E8ECF2] flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-[#F5A623]" />
              Strict Boss Lock
            </span>
            <button
              type="button"
              onClick={onToggleStrict}
              className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                bossLockStrict
                  ? 'bg-[#44B78B]/20 text-[#44B78B] border border-[#44B78B]/30'
                  : 'bg-slate-400/10 text-[#98A4B8] border border-slate-400/20'
              }`}
            >
              {bossLockStrict ? 'Strict ON' : 'Relaxed'}
            </button>
          </div>

          <div className="pt-3 border-t border-slate-400/10 space-y-2">
            <span className="block text-xs text-[#98A4B8]">Active Voice / Face Verification</span>
            <div className="grid grid-cols-1 gap-2">
              <button
                type="button"
                onClick={() => onChangeSpeaker('KM Rafi Chowdhury')}
                className={`flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                  speakerIdentity === 'KM Rafi Chowdhury'
                    ? 'border-[#F5A623]/60 bg-[#F5A623]/10 text-white'
                    : 'border-slate-400/15 text-[#98A4B8] hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#44B78B]" />
                  KM Rafi Chowdhury
                </span>
                <span className="text-[11px] font-mono">Verified</span>
              </button>

              <button
                type="button"
                onClick={() => onChangeSpeaker('Unfamiliar Caller')}
                className={`flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                  speakerIdentity === 'Unfamiliar Caller'
                    ? 'border-[#E25C5C]/60 bg-[#E25C5C]/10 text-white'
                    : 'border-slate-400/15 text-[#98A4B8] hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2">
                  <UserX className="w-3.5 h-3.5 text-[#E25C5C]" />
                  Unfamiliar Caller
                </span>
                <span className="text-[11px] font-mono">Blocked</span>
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={onSimulateIntruder}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-[#E25C5C]/40 bg-[#E25C5C]/10 text-xs font-medium text-[#F08A8A] hover:bg-[#E25C5C]/20 transition-colors cursor-pointer whitespace-nowrap"
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            Test Intruder Rejection
          </button>
        </div>
      </div>

      {/* Security Deflection Log */}
      <div className="rounded-xl border border-slate-400/15 bg-[#0E1219] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-400/10">
          <h3 className="font-display text-sm font-semibold text-white">
            Kael&apos;s Security Deflection Log
          </h3>
        </div>
        {securityEvents.length === 0 ? (
          <p className="px-5 py-6 text-xs text-[#647287]">
            No unauthorized access attempts logged. Use &ldquo;Test Intruder Rejection&rdquo; to hear J.A.R.V.E.S and Kael deflect an unfamiliar voice.
          </p>
        ) : (
          <div className="divide-y divide-slate-400/10">
            {securityEvents.map((ev) => (
              <div key={ev.id} className="px-5 py-4 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-[#E25C5C] font-medium">
                    {ev.detectedIdentity} · Blocked by {ev.guardAgent}
                  </span>
                  <span className="font-mono-tab text-[#647287]">{ev.dhakaTimestamp}</span>
                </div>
                <p className="text-xs text-[#E8ECF2]">&ldquo;{ev.jarvisRemark}&rdquo;</p>
                <p className="text-xs text-[#98A4B8]">{ev.reason}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* memory/context/boss.json Inspector */}
      <div className="rounded-xl border border-slate-400/15 bg-[#0E1219] p-5 space-y-2.5">
        <h3 className="font-display text-sm font-semibold text-white">
          memory/context/boss.json
        </h3>
        <pre className="rounded-lg bg-[#07090D] border border-slate-400/10 p-4 text-xs font-mono text-[#98A4B8] overflow-x-auto leading-relaxed">
          {JSON.stringify(bossConfig, null, 2)}
        </pre>
      </div>
    </div>
  );
}
