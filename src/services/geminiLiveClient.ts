import type { ConnectionStatus } from '../types/jarvis';
import { cancelAllSpeech } from './voiceEngine';

export interface LiveToolCall {
  id: string;
  name: string;
  args: Record<string, unknown>;
}

export interface GeminiLiveCallbacks {
  onStatusChange: (status: ConnectionStatus, error?: string) => void;
  onUserTranscript: (text: string, isFinal: boolean) => void;
  onModelTranscript: (text: string, isFinal: boolean) => void;
  onToolCall: (call: LiveToolCall) => Promise<Record<string, unknown>>;
  onSpeakingChange: (speaking: boolean) => void;
  onBargeIn: () => void;
  onAudioLevel: (inputLevel: number, outputLevel: number) => void;
  onQuotaOrDrop?: (reason: string) => void;
}

export interface GeminiLiveConnectOptions {
  model: string;
  voiceName: string;
  systemInstruction: string;
  bargeInSensitivity: number;
}

function float32ToBase64Pcm16(float32: Float32Array, sourceSampleRate: number, targetRate = 16000): string {
  const ratio = sourceSampleRate / targetRate;
  const newLength = Math.max(1, Math.round(float32.length / ratio));
  const pcm16 = new Int16Array(newLength);

  for (let i = 0; i < newLength; i += 1) {
    const start = Math.floor(i * ratio);
    const end = Math.min(float32.length, Math.floor((i + 1) * ratio));
    let sum = 0;
    let count = 0;
    for (let j = start; j < end; j += 1) {
      sum += float32[j];
      count += 1;
    }
    const sample = count > 0 ? sum / count : float32[Math.min(start, float32.length - 1)];
    const clamped = Math.max(-1, Math.min(1, sample));
    pcm16[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
  }

  const bytes = new Uint8Array(pcm16.buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64Pcm16ToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  const pcm16 = new Int16Array(bytes.buffer, bytes.byteOffset, Math.floor(bytes.byteLength / 2));
  const float32 = new Float32Array(pcm16.length);
  for (let i = 0; i < pcm16.length; i += 1) {
    float32[i] = pcm16[i] / 0x8000;
  }
  return float32;
}

function computeRms(samples: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < samples.length; i += 1) {
    sum += samples[i] * samples[i];
  }
  return Math.sqrt(sum / Math.max(1, samples.length));
}

export class GeminiLiveSession {
  private ws: WebSocket | null = null;
  private inputCtx: AudioContext | null = null;
  private outputCtx: AudioContext | null = null;
  private mediaStream: MediaStream | null = null;
  private processor: ScriptProcessorNode | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private activeSources = new Set<AudioBufferSourceNode>();
  private nextStartTime = 0;
  private muted = false;
  private isModelSpeaking = false;
  private bargeInFrames = 0;
  private currentOutputLevel = 0;
  private sensitivity = 0.045;
  private modelTranscriptBuffer = '';
  private userTranscriptBuffer = '';
  private callbacks: GeminiLiveCallbacks;
  private setupComplete = false;

  constructor(callbacks: GeminiLiveCallbacks) {
    this.callbacks = callbacks;
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (muted) {
      this.callbacks.onAudioLevel(0, this.currentOutputLevel);
    }
  }

  public setSensitivity(value: number) {
    this.sensitivity = Math.max(0.015, Math.min(0.2, value));
  }

  public async connect(options: GeminiLiveConnectOptions): Promise<void> {
    this.disconnect();
    this.sensitivity = options.bargeInSensitivity;
    this.callbacks.onStatusChange('connecting');

    const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${wsProtocol}//${window.location.host}/api/gemini/live`;

    try {
      this.mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Microphone access denied';
      this.callbacks.onStatusChange('error', `Microphone error: ${msg}`);
      return;
    }

    this.inputCtx = new AudioContext({ sampleRate: 16000 });
    this.outputCtx = new AudioContext({ sampleRate: 24000 });
    if (this.inputCtx.state === 'suspended') await this.inputCtx.resume().catch(() => {});
    if (this.outputCtx.state === 'suspended') await this.outputCtx.resume().catch(() => {});

    this.ws = new WebSocket(wsUrl);

    this.ws.onopen = () => {
      const setupPayload = {
        type: 'setup',
        model: options.model || 'gemini-4-live',
        voiceName: options.voiceName || 'Aoede',
        systemInstruction: options.systemInstruction,
      };

      this.ws?.send(JSON.stringify(setupPayload));
    };

    this.ws.onmessage = async (event) => {
      let textData: string;
      if (typeof event.data === 'string') {
        textData = event.data;
      } else if (event.data instanceof Blob) {
        textData = await event.data.text();
      } else {
        return;
      }

      let message: Record<string, any>;
      try {
        message = JSON.parse(textData);
      } catch {
        return;
      }

      if (message.setupComplete && !this.setupComplete) {
        this.setupComplete = true;
        this.startMicStreaming();
        this.callbacks.onStatusChange('connected');
        return;
      }

      if (message.error) {
        const errMsg = String(message.error.message || 'Live API error');
        const isQuota =
          message.error.code === 429 ||
          /429|quota|resource_exhausted|rate/i.test(errMsg);
        this.callbacks.onStatusChange('error', errMsg);
        if (isQuota) {
          this.callbacks.onQuotaOrDrop?.(`429 Quota reached: ${errMsg}`);
        }
        return;
      }

      const serverContent = message.serverContent;
      if (serverContent) {
        if (serverContent.interrupted) {
          this.interruptPlayback(false);
        }

        if (serverContent.inputTranscription?.text) {
          this.userTranscriptBuffer += serverContent.inputTranscription.text;
          this.callbacks.onUserTranscript(this.userTranscriptBuffer, false);
        }

        if (serverContent.outputTranscription?.text) {
          this.modelTranscriptBuffer += serverContent.outputTranscription.text;
          this.callbacks.onModelTranscript(this.modelTranscriptBuffer, false);
        }

        const parts = serverContent.modelTurn?.parts ?? [];
        for (const part of parts) {
          if (part.inlineData?.data) {
            this.enqueueAudioChunk(part.inlineData.data);
          }
          if (part.text && !serverContent.outputTranscription?.text) {
            this.modelTranscriptBuffer += part.text;
            this.callbacks.onModelTranscript(this.modelTranscriptBuffer, false);
          }
        }

        if (serverContent.turnComplete) {
          if (this.userTranscriptBuffer.trim()) {
            this.callbacks.onUserTranscript(this.userTranscriptBuffer.trim(), true);
            this.userTranscriptBuffer = '';
          }
          if (this.modelTranscriptBuffer.trim()) {
            this.callbacks.onModelTranscript(this.modelTranscriptBuffer.trim(), true);
            this.modelTranscriptBuffer = '';
          }
        }
      }

      const functionCalls = message.toolCall?.functionCalls;
      if (Array.isArray(functionCalls) && functionCalls.length > 0) {
        const functionResponses = [];
        for (const call of functionCalls) {
          const response = await this.callbacks.onToolCall({
            id: call.id,
            name: call.name,
            args: (call.args as Record<string, unknown>) ?? {},
          });
          functionResponses.push({
            id: call.id,
            name: call.name,
            response,
          });
        }
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
          this.ws.send(JSON.stringify({ toolResponse: { functionResponses } }));
        }
      }
    };

    this.ws.onerror = () => {
      this.callbacks.onStatusChange(
        'error',
        'Live voice connection failed. Please try reconnecting or check Settings.'
      );
    };

    this.ws.onclose = (event) => {
      const wasConnected = this.setupComplete;
      this.cleanupMedia();
      if (event.code !== 1000) {
        const reason =
          event.reason ||
          (wasConnected
            ? `Live stream dropped (${event.code}).`
            : `Connection closed (${event.code}).`);
        this.callbacks.onStatusChange('error', reason);
        this.callbacks.onQuotaOrDrop?.(reason);
      } else {
        this.callbacks.onStatusChange('disconnected');
      }
    };
  }

  private startMicStreaming() {
    if (!this.inputCtx || !this.mediaStream) return;
    this.sourceNode = this.inputCtx.createMediaStreamSource(this.mediaStream);
    this.processor = this.inputCtx.createScriptProcessor(2048, 1, 1);

    this.processor.onaudioprocess = (event) => {
      if (this.muted || !this.ws || this.ws.readyState !== WebSocket.OPEN || !this.setupComplete) {
        return;
      }

      const channel = event.inputBuffer.getChannelData(0);
      const rms = computeRms(channel);
      this.callbacks.onAudioLevel(Math.min(1, rms * 6.5), this.currentOutputLevel);

      // Client-side barge-in: immediately silence J.A.R.V.E.S when the user starts talking
      if (this.isModelSpeaking && rms > this.sensitivity) {
        this.bargeInFrames += 1;
        if (this.bargeInFrames >= 2) {
          this.bargeInFrames = 0;
          this.interruptPlayback(true);
        }
      } else {
        this.bargeInFrames = 0;
      }

      const base64Audio = float32ToBase64Pcm16(channel, this.inputCtx?.sampleRate ?? 16000, 16000);
      this.ws.send(
        JSON.stringify({
          realtimeInput: {
            audio: {
              data: base64Audio,
              mimeType: 'audio/pcm;rate=16000',
            },
          },
        })
      );
    };

    this.sourceNode.connect(this.processor);
    this.processor.connect(this.inputCtx.destination);
  }

  private enqueueAudioChunk(base64Pcm: string) {
    if (!this.outputCtx) return;
    if (this.outputCtx.state === 'suspended') {
      void this.outputCtx.resume().catch(() => {});
    }

    const float32 = base64Pcm16ToFloat32(base64Pcm);
    const rms = computeRms(float32);
    this.currentOutputLevel = Math.min(1, rms * 5.2);
    this.callbacks.onAudioLevel(0, this.currentOutputLevel);

    const buffer = this.outputCtx.createBuffer(1, float32.length, 24000);
    buffer.getChannelData(0).set(float32);

    const source = this.outputCtx.createBufferSource();
    source.buffer = buffer;
    source.connect(this.outputCtx.destination);

    const now = this.outputCtx.currentTime;
    if (this.nextStartTime < now) {
      this.nextStartTime = now + 0.02;
    }

    source.start(this.nextStartTime);
    this.nextStartTime += buffer.duration;
    this.activeSources.add(source);

    if (!this.isModelSpeaking) {
      this.isModelSpeaking = true;
      this.callbacks.onSpeakingChange(true);
    }

    source.onended = () => {
      this.activeSources.delete(source);
      if (this.activeSources.size === 0) {
        this.isModelSpeaking = false;
        this.currentOutputLevel = 0;
        this.callbacks.onSpeakingChange(false);
        this.callbacks.onAudioLevel(0, 0);
      }
    };
  }

  public interruptPlayback(notifyBargeIn = true) {
    cancelAllSpeech();
    for (const source of this.activeSources) {
      try {
        source.stop();
        source.disconnect();
      } catch {
        // already stopped
      }
    }
    this.activeSources.clear();
    if (this.outputCtx) {
      this.nextStartTime = this.outputCtx.currentTime;
    }
    if (this.isModelSpeaking) {
      this.isModelSpeaking = false;
      this.callbacks.onSpeakingChange(false);
    }
    this.currentOutputLevel = 0;
    this.callbacks.onAudioLevel(0, 0);
    if (notifyBargeIn) {
      this.callbacks.onBargeIn();
    }
  }

  public sendVideoFrame(base64Jpeg: string): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || !this.setupComplete) {
      return false;
    }
    this.ws.send(
      JSON.stringify({
        realtimeInput: {
          video: {
            data: base64Jpeg,
            mimeType: 'image/jpeg',
          },
        },
      })
    );
    return true;
  }

  public sendText(text: string): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || !this.setupComplete) {
      return false;
    }
    this.interruptPlayback(false);
    this.ws.send(
      JSON.stringify({
        clientContent: {
          turns: [
            {
              role: 'user',
              parts: [{ text }],
            },
          ],
          turnComplete: true,
        },
      })
    );
    return true;
  }

  public updateSystemInstruction(instruction: string) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || !this.setupComplete) return;
    this.ws.send(
      JSON.stringify({
        contextUpdate: {
          systemInstruction: instruction.slice(0, 16000),
        },
      })
    );
  }

  private cleanupMedia() {
    this.setupComplete = false;
    if (this.processor) {
      try {
        this.processor.disconnect();
      } catch {
        // ignore
      }
      this.processor.onaudioprocess = null;
      this.processor = null;
    }
    if (this.sourceNode) {
      try {
        this.sourceNode.disconnect();
      } catch {
        // ignore
      }
      this.sourceNode = null;
    }
    if (this.mediaStream) {
      for (const track of this.mediaStream.getTracks()) {
        track.stop();
      }
      this.mediaStream = null;
    }
    if (this.inputCtx) {
      void this.inputCtx.close().catch(() => {});
      this.inputCtx = null;
    }
    if (this.outputCtx) {
      void this.outputCtx.close().catch(() => {});
      this.outputCtx = null;
    }
  }

  public disconnect() {
    this.interruptPlayback(false);
    if (this.ws) {
      try {
        this.ws.onclose = null;
        this.ws.close(1000, 'Disconnected by boss');
      } catch {
        // ignore
      }
      this.ws = null;
    }
    this.cleanupMedia();
    this.modelTranscriptBuffer = '';
    this.userTranscriptBuffer = '';
    this.callbacks.onStatusChange('disconnected');
  }
}
