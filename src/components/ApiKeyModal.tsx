import { useEffect, useState } from 'react';
import { Camera, Lock, ShieldCheck, Trash2, X } from 'lucide-react';
import type { AppSettings } from '../types/jarvis';

interface ApiKeyModalProps {
  mode: 'init' | 'settings';
  settings: AppSettings;
  orbImageUrl: string;
  faceCaptureCount: number;
  onOpenFaceOnboarding: () => void;
  onDeleteFaceData: () => void;
  onSave: (next: AppSettings) => void;
  onClose: () => void;
}

const LIVE_VOICE_OPTIONS = ['Aoede', 'Kore', 'Leda', 'Zephyr', 'Callirrhoe', 'Autonoe', 'Puck', 'Charon'];

export function ApiKeyModal({
  mode,
  settings,
  orbImageUrl,
  faceCaptureCount,
  onOpenFaceOnboarding,
  onDeleteFaceData,
  onSave,
  onClose,
}: ApiKeyModalProps) {
  const [localBridgeUrl, setLocalBridgeUrl] = useState(settings.localBridgeUrl);
  const [liveModel, setLiveModel] = useState(settings.liveModel);
  const [jarvisLiveVoice, setJarvisLiveVoice] = useState(settings.jarvisLiveVoice);
  const [jarvisSpeechPitch, setJarvisSpeechPitch] = useState(settings.jarvisSpeechPitch);
  const [jarvisSpeechRate, setJarvisSpeechRate] = useState(settings.jarvisSpeechRate);
  const [bargeInSensitivity, setBargeInSensitivity] = useState(settings.bargeInSensitivity);
  const [ttsEnabled, setTtsEnabled] = useState(settings.ttsEnabled);
  const [bossLockStrict, setBossLockStrict] = useState(settings.bossLockStrict);
  const [localOnlyMode, setLocalOnlyMode] = useState(settings.localOnlyMode);
  const [multimodalMoodEnabled, setMultimodalMoodEnabled] = useState(settings.multimodalMoodEnabled);
  const [serverConfigured, setServerConfigured] = useState<boolean | null>(null);
  const [confirmDeleteFace, setConfirmDeleteFace] = useState(false);

  useEffect(() => {
    setLocalBridgeUrl(settings.localBridgeUrl);
    setLiveModel(settings.liveModel);
    setJarvisLiveVoice(settings.jarvisLiveVoice);
    setJarvisSpeechPitch(settings.jarvisSpeechPitch);
    setJarvisSpeechRate(settings.jarvisSpeechRate);
    setBargeInSensitivity(settings.bargeInSensitivity);
    setTtsEnabled(settings.ttsEnabled);
    setBossLockStrict(settings.bossLockStrict);
    setLocalOnlyMode(settings.localOnlyMode);
    setMultimodalMoodEnabled(settings.multimodalMoodEnabled);
  }, [settings]);

  useEffect(() => {
    let active = true;
    fetch('/api/gemini/status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { configured?: boolean } | null) => {
        if (active) setServerConfigured(Boolean(data?.configured));
      })
      .catch(() => {
        if (active) setServerConfigured(null);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      ...settings,
      localBridgeUrl: localBridgeUrl.trim() || 'http://localhost:8000',
      liveModel: liveModel.trim() || 'gemini-4-live',
      jarvisLiveVoice,
      jarvisSpeechPitch,
      jarvisSpeechRate,
      bargeInSensitivity,
      ttsEnabled,
      bossLockStrict,
      localOnlyMode,
      multimodalMoodEnabled,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#030508]/80 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={mode === 'init' ? 'J.A.R.V.E.S Initialization' : 'J.A.R.V.E.S Settings'}
        className="w-full max-w-lg rounded-2xl border border-[#00E5FF]/20 bg-[#0E1422] text-[#EAF2FA] shadow-2xl overflow-hidden animate-fade-up"
      >
        <div className="flex items-start justify-between gap-4 px-6 pt-6 pb-4 border-b border-slate-400/10">
          <div className="flex items-center gap-3.5">
            <img
              src={orbImageUrl}
              alt="J.A.R.V.E.S"
              referrerPolicy="no-referrer"
              className="w-11 h-11 rounded-full object-cover border border-[#00E5FF]/35 shrink-0"
            />
            <div>
              <h2 className="font-display text-lg font-semibold tracking-tight text-white">
                {mode === 'init' ? 'J.A.R.V.E.S Initialization' : 'Voice & Connection Settings'}
              </h2>
              <p className="text-xs text-[#98ABC4] mt-0.5">
                {mode === 'init'
                  ? 'Free-tier local setup for KM Rafi Chowdhury · Asia/Dhaka (UTC+6)'
                  : 'Update your Local Bridge URL, Local-Only privacy, and voice tuning.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 rounded-lg text-[#98ABC4] hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="px-6 py-5 space-y-4 max-h-[75vh] overflow-y-auto">
          <div className="rounded-xl border border-[#00E5FF]/20 bg-[#090D16] px-4 py-3 flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-[#44B78B] shrink-0 mt-0.5" />
            <div className="text-xs leading-relaxed text-[#98ABC4]">
              <div className="text-[#EAF2FA] font-medium">
                {serverConfigured === true
                  ? 'Live Voice Server Ready'
                  : serverConfigured === false
                    ? 'Live Voice Server Awaiting Configuration'
                    : 'Server-Managed Live Voice'}
              </div>
              <p className="mt-0.5">
                Real-time Gemini Live voice connects automatically through this app&apos;s server so everyone who opens it can talk without extra setup.
              </p>
            </div>
          </div>

          <div>
            <label htmlFor="jarvis-bridge-url" className="block text-xs font-medium text-[#EAF2FA] mb-1.5">
              Optional Local Bridge URL
            </label>
            <input
              id="jarvis-bridge-url"
              type="url"
              value={localBridgeUrl}
              onChange={(e) => setLocalBridgeUrl(e.target.value)}
              placeholder="http://localhost:8000"
              className="w-full rounded-lg border border-slate-400/20 bg-[#090D16] px-3.5 py-2.5 text-sm font-mono text-[#EAF2FA] placeholder:text-[#647792] focus:outline-none focus:border-[#00E5FF]/60"
            />
            <p className="mt-1 text-xs text-[#647792]">
              Used for <span className="font-mono">/execute</span> and <span className="font-mono">/sync/face_angles</span>. When offline, simulated previews and Pip&apos;s 30 Bengali excuses take over seamlessly.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <label className="flex items-center gap-2 text-xs text-[#EAF2FA] cursor-pointer rounded-lg border border-slate-400/15 bg-[#090D16] px-3 py-2">
              <input
                type="checkbox"
                checked={localOnlyMode}
                onChange={(e) => setLocalOnlyMode(e.target.checked)}
                className="accent-[#00E5FF]"
              />
              Local-Only Mode (IndexedDB)
            </label>
            <label className="flex items-center gap-2 text-xs text-[#EAF2FA] cursor-pointer rounded-lg border border-slate-400/15 bg-[#090D16] px-3 py-2">
              <input
                type="checkbox"
                checked={multimodalMoodEnabled}
                onChange={(e) => setMultimodalMoodEnabled(e.target.checked)}
                className="accent-[#00E5FF]"
              />
              Multimodal Mood Detection
            </label>
          </div>

          {mode === 'settings' && (
            <div className="pt-3 border-t border-slate-400/10 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="jarvis-live-model" className="block text-xs font-medium text-[#98ABC4] mb-1">
                    Gemini Live Model
                  </label>
                  <input
                    id="jarvis-live-model"
                    type="text"
                    value={liveModel}
                    onChange={(e) => setLiveModel(e.target.value)}
                    className="w-full rounded-lg border border-slate-400/20 bg-[#090D16] px-3 py-2 text-xs font-mono text-[#EAF2FA] focus:outline-none focus:border-[#00E5FF]/60"
                  />
                </div>
                <div>
                  <label htmlFor="jarvis-live-voice" className="block text-xs font-medium text-[#98ABC4] mb-1">
                    J.A.R.V.E.S Live Voice
                  </label>
                  <select
                    id="jarvis-live-voice"
                    value={jarvisLiveVoice}
                    onChange={(e) => setJarvisLiveVoice(e.target.value)}
                    className="w-full rounded-lg border border-slate-400/20 bg-[#090D16] px-3 py-2 text-xs text-[#EAF2FA] focus:outline-none focus:border-[#00E5FF]/60"
                  >
                    {LIVE_VOICE_OPTIONS.map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="text-[#98ABC4]">Companion Speech Pitch</span>
                    <span className="font-mono-tab text-[#EAF2FA]">{jarvisSpeechPitch.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min="0.8"
                    max="1.6"
                    step="0.02"
                    value={jarvisSpeechPitch}
                    onChange={(e) => setJarvisSpeechPitch(Number(e.target.value))}
                    className="w-full accent-[#00E5FF]"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="text-[#98ABC4]">Companion Speech Rate</span>
                    <span className="font-mono-tab text-[#EAF2FA]">{jarvisSpeechRate.toFixed(2)}x</span>
                  </div>
                  <input
                    type="range"
                    min="0.8"
                    max="1.35"
                    step="0.02"
                    value={jarvisSpeechRate}
                    onChange={(e) => setJarvisSpeechRate(Number(e.target.value))}
                    className="w-full accent-[#00E5FF]"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="text-[#98ABC4]">Barge-in Mic Sensitivity (Lower = faster interrupt)</span>
                  <span className="font-mono-tab text-[#EAF2FA]">{bargeInSensitivity.toFixed(3)}</span>
                </div>
                <input
                  type="range"
                  min="0.02"
                  max="0.14"
                  step="0.005"
                  value={bargeInSensitivity}
                  onChange={(e) => setBargeInSensitivity(Number(e.target.value))}
                  className="w-full accent-[#00E5FF]"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <label className="flex items-center gap-2 text-xs text-[#EAF2FA] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={ttsEnabled}
                    onChange={(e) => setTtsEnabled(e.target.checked)}
                    className="accent-[#00E5FF]"
                  />
                  Enable browser voice fallback & Assembly speech
                </label>
                <label className="flex items-center gap-2 text-xs text-[#EAF2FA] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={bossLockStrict}
                    onChange={(e) => setBossLockStrict(e.target.checked)}
                    className="accent-[#00E5FF]"
                  />
                  <Lock className="w-3.5 h-3.5 text-[#00E5FF]" />
                  Strict Boss Lock
                </label>
              </div>

              {/* Boss Lock Face Data Controls */}
              <div className="pt-3 border-t border-slate-400/10 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[#EAF2FA]">Boss Lock 10-Angle Face Data</span>
                  <span className="font-mono-tab text-[#00E5FF]">{faceCaptureCount}/10 saved</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenFaceOnboarding();
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#00E5FF]/40 bg-[#00E5FF]/10 text-xs font-medium text-[#00E5FF] hover:bg-[#00E5FF]/20 cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    Reopen 10-Angle Capture
                  </button>

                  {!confirmDeleteFace ? (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteFace(true)}
                      disabled={faceCaptureCount === 0}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E25C5C]/40 text-xs font-medium text-[#F08A8A] hover:bg-[#E25C5C]/12 disabled:opacity-40 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete Face Data
                    </button>
                  ) : (
                    <div className="inline-flex items-center gap-2 rounded-lg border border-[#E25C5C]/50 bg-[#E25C5C]/12 px-2.5 py-1">
                      <span className="text-[11px] text-[#FECDD3]">সব ছবি মুছবে?</span>
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteFaceData();
                          setConfirmDeleteFace(false);
                        }}
                        className="text-[11px] font-semibold text-[#FDA4AF] hover:underline cursor-pointer"
                      >
                        হ্যাঁ, Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteFace(false)}
                        className="text-[11px] text-[#9BB0CB] hover:text-white cursor-pointer"
                      >
                        না
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-400/10">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg text-xs font-medium text-[#98ABC4] hover:text-white hover:bg-white/5 transition-colors cursor-pointer whitespace-nowrap"
              >
                {mode === 'init' ? 'Continue Offline' : 'Cancel'}
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#00E5FF] text-[#090D16] hover:bg-[#55EEFF] transition-colors cursor-pointer whitespace-nowrap"
              >
                {mode === 'init' ? 'Next: 10-Angle Setup' : 'Save Settings'}
              </button>
          </div>
        </form>
      </div>
    </div>
  );
}
