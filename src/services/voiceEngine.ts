import type { AgentConfig, LanguageCode, VoiceTuningMap } from '../types/jarvis';

export function getAvailableBrowserVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return [];
  }
  return window.speechSynthesis.getVoices();
}

export function resolveVoiceForHints(
  hints: string[],
  lang: LanguageCode,
  preferredVoiceURI?: string
): SpeechSynthesisVoice | null {
  const voices = getAvailableBrowserVoices();
  if (!voices.length) return null;

  if (preferredVoiceURI) {
    const exact = voices.find((v) => v.voiceURI === preferredVoiceURI);
    if (exact) return exact;
  }

  // Prefer matching language script voices when Bengali/Hindi is spoken
  if (lang === 'bn') {
    const bnVoice = voices.find((v) => v.lang.toLowerCase().startsWith('bn'));
    if (bnVoice) return bnVoice;
  }
  if (lang === 'hi') {
    const hiVoice = voices.find((v) => v.lang.toLowerCase().startsWith('hi'));
    if (hiVoice) return hiVoice;
  }

  for (const hint of hints) {
    const lowerHint = hint.toLowerCase();
    const match = voices.find(
      (v) => v.name.toLowerCase().includes(lowerHint) || v.lang.toLowerCase().includes(lowerHint)
    );
    if (match) return match;
  }

  return voices.find((v) => v.lang.toLowerCase().startsWith('en')) ?? voices[0] ?? null;
}

export function cancelAllSpeech(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

export interface SpeakOptions {
  text: string;
  lang: LanguageCode;
  pitch: number;
  rate: number;
  voiceHints?: string[];
  preferredVoiceURI?: string;
  signal?: AbortSignal;
  onStart?: () => void;
  onEnd?: () => void;
}

export function speakText(options: SpeakOptions): Promise<void> {
  const { text, lang, pitch, rate, voiceHints = [], preferredVoiceURI, signal, onStart, onEnd } = options;

  return new Promise((resolve) => {
    if (signal?.aborted) {
      resolve();
      return;
    }

    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      onStart?.();
      const timeout = globalThis.setTimeout(() => {
        onEnd?.();
        resolve();
      }, Math.min(2600, Math.max(1000, text.length * 32)));
      signal?.addEventListener('abort', () => {
        globalThis.clearTimeout(timeout);
        onEnd?.();
        resolve();
      });
      return;
    }

    const utterance = new SpeechSynthesisUtterance(text);
    const chosenVoice = resolveVoiceForHints(voiceHints, lang, preferredVoiceURI);
    if (chosenVoice) {
      utterance.voice = chosenVoice;
      utterance.lang = chosenVoice.lang;
    } else {
      utterance.lang = lang === 'bn' ? 'bn-BD' : lang === 'hi' ? 'hi-IN' : 'en-US';
    }

    utterance.pitch = Math.max(0.5, Math.min(1.8, pitch));
    utterance.rate = Math.max(0.7, Math.min(1.5, rate));

    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(safetyTimer);
      onEnd?.();
      resolve();
    };

    const onAbort = () => {
      window.speechSynthesis.cancel();
      finish();
    };

    signal?.addEventListener('abort', onAbort, { once: true });

    // Safety timer prevents browsers from hanging silent queues forever
    const safetyTimer = window.setTimeout(finish, Math.max(3200, text.length * 95));

    utterance.onstart = () => onStart?.();
    utterance.onend = () => {
      signal?.removeEventListener('abort', onAbort);
      finish();
    };
    utterance.onerror = () => {
      signal?.removeEventListener('abort', onAbort);
      finish();
    };

    try {
      window.speechSynthesis.speak(utterance);
    } catch {
      finish();
    }
  });
}

export function getEffectiveVoiceProfile(agent: AgentConfig, tuning: VoiceTuningMap) {
  const custom = tuning[agent.id];
  return {
    pitch: custom?.pitch ?? agent.voiceProfile.pitch,
    rate: custom?.rate ?? agent.voiceProfile.rate,
    preferredVoiceURI: custom?.preferredVoiceURI ?? agent.voiceProfile.preferredVoiceURI,
    voiceHints: agent.voiceProfile.preferredVoiceHints,
  };
}
