import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  Check,
  ChevronRight,
  ExternalLink,
  Loader2,
  Maximize2,
  Mic,
  MicOff,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Square,
  Upload,
  UploadCloud,
  X,
} from 'lucide-react';
import type { FaceAngleCapture, VoiceSampleRecord } from '../types/jarvis';
import { formatDhakaClock, getDhakaDateKey } from '../services/dhakaTime';

const REQUIRED_ANGLES: Array<{
  index: number;
  key: string;
  bnLabel: string;
  enLabel: string;
  cue: string;
}> = [
  { index: 1, key: 'front_neutral', bnLabel: 'সামনে তাকাও', enLabel: 'Front', cue: 'সোজা ক্যামেরার দিকে তাকাও, Boss।' },
  { index: 2, key: 'slight_left', bnLabel: 'একটু বামে', enLabel: 'Slight Left', cue: 'মাথা একটু বামে ঘোরাও (~২০°)।' },
  { index: 3, key: 'slight_right', bnLabel: 'একটু ডানে', enLabel: 'Slight Right', cue: 'মাথা একটু ডানে ঘোরাও (~২০°)।' },
  { index: 4, key: 'full_left', bnLabel: 'পুরা বামে', enLabel: 'Full Left', cue: 'মাথা ভালোমতো বামে ঘোরাও (~৪৫–৬০°)।' },
  { index: 5, key: 'full_right', bnLabel: 'পুরা ডানে', enLabel: 'Full Right', cue: 'মাথা ভালোমতো ডানে ঘোরাও (~৪৫–৬০°)।' },
  { index: 6, key: 'looking_up', bnLabel: 'উপরে', enLabel: 'Looking Up', cue: 'চোখ ও থুতনি হালকা উপরে তোলো।' },
  { index: 7, key: 'looking_down', bnLabel: 'নিচে', enLabel: 'Looking Down', cue: 'মাথা হালকা নিচে নামাও।' },
  { index: 8, key: 'smiling', bnLabel: 'হাসি', enLabel: 'Smiling', cue: 'একটা সুন্দর হাসি দাও, Boss!' },
  { index: 9, key: 'serious_focused', bnLabel: 'সিরিয়াস', enLabel: 'Serious', cue: 'শান্ত ও ফোকাসড লুক দাও।' },
  { index: 10, key: 'side_profile_closeup', bnLabel: 'পাশ থেকে', enLabel: 'Side Profile', cue: 'একটু কাছে এসে সাইড প্রোফাইল দেখাও।' },
];

type CameraStatus = 'off' | 'starting' | 'on' | 'blocked';
type MicStatus = 'off' | 'recording' | 'saved' | 'blocked';

const CAMERA_ERROR_BN = {
  NotAllowedError:
    'Boss, Chrome ক্যামেরার অনুমতি আটকে রাখছে। ঠিকানার বামপাশের তালা আইকনে চাপ দিয়ে Camera Allow করো, তারপর Retry Camera চাপ দাও।',
  NotFoundError: 'Boss, কোনো ক্যামেরা খুঁজে পাই নাই। ক্যামেরা লাগানো আছে কিনা দেখো।',
  NotReadableError:
    'Boss, অন্য অ্যাপ ক্যামেরা ধরে রাখছে। Messenger, Zoom, Meet বন্ধ করে আবার চেষ্টা করো।',
  SecurityError: 'Boss, এই পেজে ক্যামেরা চলবে না। অ্যাপটা Fullscreen বা নতুন ট্যাবে খোলো।',
} as const;

function getBengaliCameraError(err: unknown): { message: string; blocked: boolean } {
  const errName = err instanceof Error ? err.name : '';
  if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
    return { message: CAMERA_ERROR_BN.NotAllowedError, blocked: true };
  }
  if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
    return { message: CAMERA_ERROR_BN.NotFoundError, blocked: false };
  }
  if (errName === 'NotReadableError' || errName === 'TrackStartError') {
    return { message: CAMERA_ERROR_BN.NotReadableError, blocked: false };
  }
  if (errName === 'SecurityError') {
    return { message: CAMERA_ERROR_BN.SecurityError, blocked: true };
  }
  if (errName === 'OverconstrainedError' || errName === 'ConstraintNotSatisfiedError') {
    return {
      message: 'Boss, ক্যামেরার রেজোলিউশন মিলেনি। সাধারণ মোডে আবার চেষ্টা করতেছি — Retry Camera চাপ দাও।',
      blocked: false,
    };
  }
  const detail = err instanceof Error ? err.message : '';
  return {
    message: detail
      ? `Boss, ক্যামেরা চালু করা যায়নি (${detail})। Retry Camera চাপ দাও অথবা ছবি আপলোড করে দাও।`
      : 'Boss, ক্যামেরা চালু করা যায়নি। Retry Camera চাপ দাও অথবা ছবি আপলোড করে দাও।',
    blocked: false,
  };
}

function stopMediaStream(stream: MediaStream | null) {
  if (!stream) return;
  for (const track of stream.getTracks()) {
    try {
      track.stop();
    } catch {
      // ignore
    }
  }
}

function resizeImageFileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const targetW = 320;
        const targetH = 240;
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(typeof reader.result === 'string' ? reader.result : '');
          return;
        }
        const scale = Math.max(targetW / img.width, targetH / img.height);
        const drawW = img.width * scale;
        const drawH = img.height * scale;
        ctx.drawImage(img, (targetW - drawW) / 2, (targetH - drawH) / 2, drawW, drawH);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.onerror = () => reject(new Error('Image load failed'));
      img.src = typeof reader.result === 'string' ? reader.result : '';
    };
    reader.onerror = () => reject(new Error('File read failed'));
    reader.readAsDataURL(file);
  });
}

interface FaceOnboardingModalProps {
  existingCaptures: FaceAngleCapture[];
  existingVoiceSample: VoiceSampleRecord | null;
  localBridgeUrl: string;
  localOnlyMode: boolean;
  onComplete: (captures: FaceAngleCapture[], voiceSample: VoiceSampleRecord | null, syncMessage: string) => void;
  onSkip: () => void;
}

export function FaceOnboardingModal({
  existingCaptures,
  existingVoiceSample,
  localBridgeUrl,
  localOnlyMode,
  onComplete,
  onSkip,
}: FaceOnboardingModalProps) {
  const [captures, setCaptures] = useState<FaceAngleCapture[]>(existingCaptures);
  const [voiceSample, setVoiceSample] = useState<VoiceSampleRecord | null>(existingVoiceSample);
  const [activeAngleIdx, setActiveAngleIdx] = useState<number>(() => {
    const existingKeys = new Set(existingCaptures.map((c) => c.key));
    const firstMissing = REQUIRED_ANGLES.findIndex((a) => !existingKeys.has(a.key));
    return firstMissing >= 0 ? firstMissing : 0;
  });

  const [cameraStatus, setCameraStatus] = useState<CameraStatus>('off');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isVideoPlaying, setIsVideoPlaying] = useState(false);
  const [cameraNote, setCameraNote] = useState<string | null>(null);

  const [micStatus, setMicStatus] = useState<MicStatus>(existingVoiceSample ? 'saved' : 'off');
  const [micError, setMicError] = useState<string | null>(null);
  const [recordingSec, setRecordingSec] = useState(0);

  const [syncing, setSyncing] = useState(false);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const [uploadTargetKey, setUploadTargetKey] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const singleFileInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const timerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  const activeAngle = REQUIRED_ANGLES[activeAngleIdx] ?? REQUIRED_ANGLES[0];
  const activeCapture = captures.find((c) => c.key === activeAngle.key) ?? null;
  const allCaptured = captures.length >= 10;

  const stopCamera = useCallback(() => {
    stopMediaStream(streamRef.current);
    streamRef.current = null;
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsVideoPlaying(false);
  }, []);

  const stopMic = useCallback(() => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    stopMediaStream(micStreamRef.current);
    micStreamRef.current = null;
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stopCamera();
      stopMic();
    };
  }, [stopCamera, stopMic]);

  const attachStreamAndWait = useCallback(async (stream: MediaStream): Promise<boolean> => {
    const video = videoRef.current;
    if (!video) return false;

    video.srcObject = stream;
    video.autoplay = true;
    video.playsInline = true;
    video.muted = true;

    await new Promise<void>((resolve) => {
      if (video.readyState >= 1) {
        resolve();
        return;
      }
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        video.removeEventListener('loadedmetadata', done);
        resolve();
      };
      video.addEventListener('loadedmetadata', done, { once: true });
      window.setTimeout(done, 2500);
    });

    try {
      await video.play();
    } catch {
      // retry once muted
      video.muted = true;
      await video.play().catch(() => {});
    }

    // Confirm real frames are arriving before enabling Capture
    const ready = await new Promise<boolean>((resolve) => {
      const check = () => video.readyState >= 2 && video.videoWidth > 0 && !video.paused;
      if (check()) {
        resolve(true);
        return;
      }
      let attempts = 0;
      const id = window.setInterval(() => {
        attempts += 1;
        if (check()) {
          window.clearInterval(id);
          resolve(true);
        } else if (attempts >= 20) {
          window.clearInterval(id);
          resolve(video.readyState >= 2);
        }
      }, 150);
    });

    return ready;
  }, []);

  const requestCameraWithFallbacks = useCallback(async (): Promise<{
    stream: MediaStream;
    note: string | null;
  }> => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      const unsupportedErr = new Error('MediaDevices unavailable');
      unsupportedErr.name = 'SecurityError';
      throw unsupportedErr;
    }

    // Attempt 1: Preferred 640x480 front-facing camera (audio strictly false)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      return { stream, note: null };
    } catch (firstErr) {
      const firstName = firstErr instanceof Error ? firstErr.name : '';
      // Attempt 2: Simple fallback { video: true, audio: false }
      if (firstName === 'OverconstrainedError' || firstName === 'ConstraintNotSatisfiedError') {
        setCameraNote('Boss, রেজোলিউশন অ্যাডজাস্ট করে সাধারণ ক্যামেরা মোডে চেষ্টা করতেছি...');
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: false,
        });
        return {
          stream,
          note: firstName === 'OverconstrainedError' ? 'Boss, সাধারণ ক্যামেরা মোডে চালু হইছে।' : null,
        };
      } catch (secondErr) {
        const secondName = secondErr instanceof Error ? secondErr.name : '';
        if (
          secondName === 'NotAllowedError' ||
          secondName === 'PermissionDeniedError' ||
          secondName === 'SecurityError'
        ) {
          throw secondErr;
        }

        // Attempt 3: Enumerate available video devices and try the first deviceId
        if (navigator.mediaDevices.enumerateDevices) {
          const devices = await navigator.mediaDevices.enumerateDevices().catch(() => []);
          const cameras = devices.filter((d) => d.kind === 'videoinput' && d.deviceId);
          for (const cam of cameras) {
            try {
              const stream = await navigator.mediaDevices.getUserMedia({
                video: { deviceId: { exact: cam.deviceId } },
                audio: false,
              });
              return {
                stream,
                note: `Boss, ${cam.label || 'প্রথম ক্যামেরা'} দিয়ে চালু হইছে।`,
              };
            } catch {
              // continue trying next device
            }
          }
        }
        throw secondErr;
      }
    }
  }, []);

  const startCamera = useCallback(async () => {
    // Always stop previous tracks cleanly before every request/retry
    stopCamera();
    setCameraError(null);
    setCameraNote(null);
    setIsVideoPlaying(false);
    setCameraStatus('starting');

    try {
      const { stream, note } = await requestCameraWithFallbacks();
      if (!mountedRef.current) {
        stopMediaStream(stream);
        return;
      }
      streamRef.current = stream;
      if (note) setCameraNote(note);

      const playing = await attachStreamAndWait(stream);
      if (!mountedRef.current) {
        stopMediaStream(stream);
        return;
      }
      if (playing) {
        setIsVideoPlaying(true);
        setCameraStatus('on');
      } else {
        setIsVideoPlaying(false);
        setCameraStatus('off');
        setCameraError('Boss, ক্যামেরা কানেক্ট হয়েছে কিন্তু ভিডিও চালু হয়নি। Retry Camera চাপ দাও।');
      }
    } catch (err) {
      if (!mountedRef.current) return;
      const mapped = getBengaliCameraError(err);
      setCameraError(mapped.message);
      setCameraStatus(mapped.blocked ? 'blocked' : 'off');
      setIsVideoPlaying(false);
    }
  }, [attachStreamAndWait, requestCameraWithFallbacks, stopCamera]);

  const handleOpenFullscreen = () => {
    const el = document.documentElement;
    if (!document.fullscreenElement && el.requestFullscreen) {
      void el.requestFullscreen().catch(() => {});
    } else if (document.fullscreenElement && document.exitFullscreen) {
      void document.exitFullscreen().catch(() => {});
    }
  };

  const handleCaptureFrame = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !isVideoPlaying || cameraStatus !== 'on') return;

    canvas.width = 320;
    canvas.height = 240;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, 320, 240);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
    const entry: FaceAngleCapture = {
      index: activeAngle.index,
      key: activeAngle.key,
      label: `${activeAngle.bnLabel} / ${activeAngle.enLabel}`,
      dataUrl,
      capturedAt: new Date().toISOString(),
      dhakaTimestamp: `${getDhakaDateKey()} · ${formatDhakaClock()}`,
    };

    setCaptures((prev) => {
      const without = prev.filter((c) => c.key !== activeAngle.key);
      return [...without, entry].sort((a, b) => a.index - b.index);
    });
    setUploadNotice(null);
  };

  const handleNextAngle = () => {
    const keys = new Set(captures.map((c) => c.key));
    for (let offset = 1; offset <= REQUIRED_ANGLES.length; offset += 1) {
      const idx = (activeAngleIdx + offset) % REQUIRED_ANGLES.length;
      if (!keys.has(REQUIRED_ANGLES[idx].key)) {
        setActiveAngleIdx(idx);
        return;
      }
    }
    setActiveAngleIdx((prev) => (prev + 1) % REQUIRED_ANGLES.length);
  };

  const handleRetakeAngle = (key: string) => {
    const idx = REQUIRED_ANGLES.findIndex((a) => a.key === key);
    if (idx >= 0) setActiveAngleIdx(idx);
    setCaptures((prev) => prev.filter((c) => c.key !== key));
  };

  const handleUploadMultiple = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []).slice(0, 10);
    event.target.value = '';
    if (!files.length) return;

    const updated = [...captures];
    let filledCount = 0;

    for (const file of files) {
      try {
        const dataUrl = await resizeImageFileToDataUrl(file);
        const existingKeys = new Set(updated.map((c) => c.key));
        const target =
          REQUIRED_ANGLES.slice(activeAngleIdx).find((a) => !existingKeys.has(a.key)) ??
          REQUIRED_ANGLES.find((a) => !existingKeys.has(a.key)) ??
          REQUIRED_ANGLES[Math.min(REQUIRED_ANGLES.length - 1, activeAngleIdx + filledCount)];

        const entry: FaceAngleCapture = {
          index: target.index,
          key: target.key,
          label: `${target.bnLabel} / ${target.enLabel}`,
          dataUrl,
          capturedAt: new Date().toISOString(),
          dhakaTimestamp: `${getDhakaDateKey()} · ${formatDhakaClock()}`,
        };
        const idx = updated.findIndex((c) => c.key === target.key);
        if (idx >= 0) updated[idx] = entry;
        else updated.push(entry);
        filledCount += 1;
      } catch {
        // skip unreadable file
      }
    }

    updated.sort((a, b) => a.index - b.index);
    setCaptures(updated);
    setUploadNotice(`Boss, ${filledCount}টি ছবি যোগ হয়েছে (${updated.length}/10)।`);
  };

  const handleUploadSingle = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !uploadTargetKey) return;

    const target = REQUIRED_ANGLES.find((a) => a.key === uploadTargetKey);
    if (!target) return;

    try {
      const dataUrl = await resizeImageFileToDataUrl(file);
      const entry: FaceAngleCapture = {
        index: target.index,
        key: target.key,
        label: `${target.bnLabel} / ${target.enLabel}`,
        dataUrl,
        capturedAt: new Date().toISOString(),
        dhakaTimestamp: `${getDhakaDateKey()} · ${formatDhakaClock()}`,
      };
      setCaptures((prev) => {
        const without = prev.filter((c) => c.key !== target.key);
        return [...without, entry].sort((a, b) => a.index - b.index);
      });
      setUploadNotice(`Boss, ${target.index}. ${target.bnLabel} ছবি সেট হয়েছে।`);
    } catch {
      setUploadNotice('Boss, এই ছবিটি পড়া যায়নি। অন্য ছবি দিয়ে চেষ্টা করো।');
    }
    setUploadTargetKey(null);
  };

  // Microphone completely independent from Camera!
  const handleStartVoiceSample = async () => {
    setMicError(null);
    if (micStatus === 'recording') {
      recorderRef.current?.stop();
      return;
    }

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setMicStatus('blocked');
      setMicError('Boss, এই পেজে মাইক্রোফোন সাপোর্ট করছে না।');
      return;
    }

    try {
      const audioStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = audioStream;
      const chunks: Blob[] = [];
      const recorder = new MediaRecorder(audioStream);
      recorderRef.current = recorder;
      setRecordingSec(0);
      setMicStatus('recording');

      const startedAt = Date.now();
      timerRef.current = window.setInterval(() => {
        setRecordingSec(Math.round((Date.now() - startedAt) / 1000));
      }, 250);

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };

      recorder.onstop = () => {
        if (timerRef.current) {
          window.clearInterval(timerRef.current);
          timerRef.current = null;
        }
        stopMediaStream(audioStream);
        micStreamRef.current = null;

        const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
        const reader = new FileReader();
        reader.onloadend = () => {
          const durationSec = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
          setVoiceSample({
            id: `voice_${Date.now()}`,
            durationSec,
            mimeType: blob.type || 'audio/webm',
            sizeBytes: blob.size,
            dataUrl: typeof reader.result === 'string' ? reader.result : '',
            recordedAt: new Date().toISOString(),
            dhakaTimestamp: `${getDhakaDateKey()} · ${formatDhakaClock()}`,
          });
          setMicStatus('saved');
        };
        reader.readAsDataURL(blob);
      };

      recorder.start();
      window.setTimeout(() => {
        if (recorder.state === 'recording') recorder.stop();
      }, 6000);
    } catch (err) {
      const errName = err instanceof Error ? err.name : '';
      setMicStatus('blocked');
      setMicError(
        errName === 'NotAllowedError'
          ? 'Boss, মাইক্রোফোন ব্লক করা আছে — এতে ক্যামেরার কোনো সমস্যা হবে না।'
          : 'Boss, মাইক্রোফোন এখন পাওয়া যায়নি — পরে ভয়েস স্যাম্পল দিতে পারবে।'
      );
    }
  };

  const handleSaveAndUnlock = async () => {
    setSyncing(true);
    let syncMessage = 'Saved locally in IndexedDB (memory/context/face_angles/).';

    if (!localOnlyMode && localBridgeUrl.trim()) {
      try {
        const controller = new AbortController();
        const tid = window.setTimeout(() => controller.abort(), 1400);
        const res = await fetch(`${localBridgeUrl.replace(/\/+$/, '')}/sync/face_angles`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            targetPath: 'local-hands/memory/context/face_angles/',
            owner: 'Boss',
            timezone: 'Asia/Dhaka',
            captures,
            voiceSample,
          }),
          signal: controller.signal,
        });
        window.clearTimeout(tid);
        if (res.ok) {
          syncMessage = 'Saved in IndexedDB & synced to Local Bridge.';
        }
      } catch {
        syncMessage = 'Saved locally in IndexedDB (Local Bridge offline).';
      }
    } else if (localOnlyMode) {
      syncMessage = 'Local-Only Mode: saved strictly on this device in IndexedDB.';
    }

    stopCamera();
    stopMic();
    setSyncing(false);
    onComplete(captures, voiceSample, syncMessage);
  };

  const cameraBadge =
    cameraStatus === 'on'
      ? { label: 'Camera ON', dot: 'bg-[#22D39C]', text: 'text-[#22D39C] border-[#22D39C]/35 bg-[#22D39C]/10' }
      : cameraStatus === 'starting'
        ? { label: 'Camera Starting', dot: 'bg-[#00E5FF] animate-pulse', text: 'text-[#00E5FF] border-[#00E5FF]/35 bg-[#00E5FF]/10' }
        : cameraStatus === 'blocked'
          ? { label: 'Camera Blocked', dot: 'bg-[#EF5A6F]', text: 'text-[#FDA4AF] border-[#EF5A6F]/35 bg-[#EF5A6F]/10' }
          : { label: 'Camera OFF', dot: 'bg-slate-400', text: 'text-[#9BB0CB] border-white/15 bg-white/[0.04]' };

  const micBadge =
    micStatus === 'recording'
      ? { label: 'Mic Recording', dot: 'bg-[#EF5A6F] animate-pulse', text: 'text-[#FDA4AF] border-[#EF5A6F]/35 bg-[#EF5A6F]/10' }
      : micStatus === 'saved'
        ? { label: 'Mic Ready', dot: 'bg-[#22D39C]', text: 'text-[#22D39C] border-[#22D39C]/35 bg-[#22D39C]/10' }
        : micStatus === 'blocked'
          ? { label: 'Mic Blocked', dot: 'bg-[#F59E0B]', text: 'text-[#FCD34D] border-[#F59E0B]/35 bg-[#F59E0B]/10' }
          : { label: 'Mic OFF', dot: 'bg-slate-400', text: 'text-[#9BB0CB] border-white/15 bg-white/[0.04]' };

  const currentUrl = typeof window !== 'undefined' ? window.location.href : '#';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#03050B]/88 backdrop-blur-md">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Boss Lock 10-Angle Capture"
        className="w-full max-w-5xl rounded-2xl border border-[#00E5FF]/30 bg-[#090D16] text-[#EAF2FA] shadow-[0_0_50px_rgba(0,229,255,0.12)] overflow-hidden animate-fade-up max-h-[94vh] flex flex-col"
      >
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-3 px-5 py-4 border-b border-[#00E5FF]/15 bg-[#060912]/80">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-semibold text-white tracking-wide">
              Boss Lock: 10-Angle Capture
            </h2>
            <p className="text-xs text-[#9BB0CB] mt-0.5">
              Stored privately in <span className="font-mono text-[#00E5FF]">IndexedDB</span>
              {localOnlyMode ? ' (Local-Only Mode: শুধুমাত্র এই ডিভাইসেই থাকবে)' : ' · Local Bridge অনলাইন থাকলে সিঙ্ক হবে'}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {/* Separate Camera Status */}
            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-mono ${cameraBadge.text}`}>
              <span className={`w-1.5 h-1.5 rounded-full ${cameraBadge.dot}`} />
              {cameraBadge.label}
            </span>
            {/* Separate Microphone Status */}
            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-mono ${micBadge.text}`}>
              <span className={`w-1.5 h-1.5 rounded-full ${micBadge.dot}`} />
              {micBadge.label}
            </span>
            <button
              type="button"
              onClick={() => {
                stopCamera();
                stopMic();
                onSkip();
              }}
              aria-label="Close onboarding"
              className="p-2 rounded-lg text-[#9BB0CB] hover:text-white hover:bg-white/5 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Hidden file inputs for device upload */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          onChange={(e) => void handleUploadMultiple(e)}
          className="hidden"
        />
        <input
          ref={singleFileInputRef}
          type="file"
          accept="image/*"
          onChange={(e) => void handleUploadSingle(e)}
          className="hidden"
        />

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Camera Preview & Controls */}
          <div className="lg:col-span-6 space-y-3.5">
            <div className="relative rounded-xl overflow-hidden border border-[#00E5FF]/25 bg-[#05070D] aspect-[4/3] flex items-center justify-center">
              <video
                ref={videoRef}
                autoPlay
                muted
                playsInline
                className={`w-full h-full object-cover scale-x-[-1] transition-opacity ${
                  cameraStatus === 'on' && isVideoPlaying ? 'opacity-100' : 'opacity-0'
                }`}
              />
              <canvas ref={canvasRef} className="hidden" />

              {/* Overlay when Camera OFF / Starting / Blocked */}
              {(cameraStatus !== 'on' || !isVideoPlaying) && (
                <div className="absolute inset-0 flex flex-col items-center justify-center p-5 text-center bg-[#05070D]/95 gap-3">
                  {cameraStatus === 'starting' ? (
                    <>
                      <Loader2 className="w-9 h-9 text-[#00E5FF] animate-spin" />
                      <div className="text-sm font-medium text-[#00E5FF]">
                        ক্যামেরা খুলতেছি, Boss...
                      </div>
                      <p className="text-xs text-[#9BB0CB]">
                        ব্রাউজারে অনুমতি চাইলে Allow চাপ দাও।
                      </p>
                    </>
                  ) : (
                    <>
                      <div
                        className={`w-12 h-12 rounded-full flex items-center justify-center border ${
                          cameraStatus === 'blocked'
                            ? 'border-[#EF5A6F]/45 bg-[#EF5A6F]/10 text-[#FDA4AF]'
                            : 'border-[#00E5FF]/35 bg-[#00E5FF]/10 text-[#00E5FF]'
                        }`}
                      >
                        {cameraStatus === 'blocked' ? (
                          <ShieldAlert className="w-6 h-6" />
                        ) : (
                          <Camera className="w-6 h-6" />
                        )}
                      </div>

                      {cameraError ? (
                        <div className="max-w-sm rounded-xl border border-[#EF5A6F]/30 bg-[#EF5A6F]/10 px-3.5 py-2.5 text-xs leading-relaxed text-[#FECDD3]">
                          {cameraError}
                        </div>
                      ) : (
                        <p className="text-xs text-[#9BB0CB] max-w-xs leading-relaxed">
                          ক্যামেরা নিজে থেকে চালু করা হয়নি। নিচের বাটনে চাপ দাও, Boss।
                        </p>
                      )}

                      <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => void startCamera()}
                          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#00E5FF] text-[#05070D] text-xs font-semibold hover:bg-[#55EEFF] shadow-[0_0_20px_rgba(0,229,255,0.3)] cursor-pointer"
                        >
                          {cameraError ? <RefreshCw className="w-3.5 h-3.5" /> : <Camera className="w-3.5 h-3.5" />}
                          {cameraError ? 'Retry Camera' : 'ক্যামেরা চালু করো, Boss'}
                        </button>

                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#A855F7]/45 bg-[#A855F7]/12 text-[#E9D5FF] text-xs font-medium hover:bg-[#A855F7]/20 cursor-pointer"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          ছবি আপলোড করে দাও
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* Live Angle Prompt Overlay when Camera ON */}
              {cameraStatus === 'on' && isVideoPlaying && (
                <div className="absolute bottom-3 left-3 right-3 rounded-xl bg-[#05070D]/82 backdrop-blur-md border border-[#00E5FF]/35 px-3.5 py-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#00E5FF]">
                      {activeAngle.index}/10 · {activeAngle.bnLabel} / {activeAngle.enLabel}
                    </div>
                    <div className="text-[11px] text-[#EAF2FA]/90 truncate">{activeAngle.cue}</div>
                  </div>
                </div>
              )}
            </div>

            {cameraNote && (
              <div className="text-[11px] text-[#00E5FF] bg-[#00E5FF]/10 border border-[#00E5FF]/25 rounded-lg px-3 py-1.5">
                {cameraNote}
              </div>
            )}

            {/* Iframe / Fullscreen Helper Note */}
            <div className="rounded-xl border border-white/10 bg-[#060912] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] text-[#9BB0CB]">
                ক্যামেরা না আসলে Fullscreen এ খোলো
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleOpenFullscreen}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#00E5FF]/30 text-[11px] text-[#00E5FF] hover:bg-[#00E5FF]/10 cursor-pointer"
                >
                  <Maximize2 className="w-3 h-3" />
                  Fullscreen
                </button>
                <a
                  href={currentUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-white/15 text-[11px] text-[#EAF2FA] hover:border-[#00E5FF]/40 hover:text-[#00E5FF]"
                >
                  <ExternalLink className="w-3 h-3" />
                  নতুন ট্যাবে খোলো
                </a>
              </div>
            </div>

            {/* Active Angle Preview + Retake + Next */}
            {activeCapture && (
              <div className="rounded-xl border border-[#22D39C]/35 bg-[#22D39C]/[0.06] p-3 flex items-center gap-3">
                <img
                  src={activeCapture.dataUrl}
                  alt={activeAngle.enLabel}
                  className="w-20 h-14 rounded-lg object-cover border border-[#22D39C]/40 scale-x-[-1] shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-white truncate">
                    {activeAngle.index}. {activeAngle.bnLabel} / {activeAngle.enLabel}
                  </div>
                  <div className="text-[10px] text-[#22D39C] mt-0.5">ছবি ক্যাপচার সম্পন্ন ✓</div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleRetakeAngle(activeAngle.key)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-white/15 text-[11px] text-[#EAF2FA] hover:border-[#F59E0B]/50 hover:text-[#FCD34D] cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Retake
                  </button>
                  <button
                    type="button"
                    onClick={handleNextAngle}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#00E5FF]/20 border border-[#00E5FF]/40 text-[11px] font-medium text-[#00E5FF] hover:bg-[#00E5FF]/30 cursor-pointer"
                  >
                    Next
                    <ChevronRight className="w-3 h-3" />
                  </button>
                </div>
              </div>
            )}

            {/* Primary Action Buttons */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCaptureFrame}
                disabled={cameraStatus !== 'on' || !isVideoPlaying}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#00E5FF] text-[#05070D] text-xs font-semibold hover:bg-[#55EEFF] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
              >
                <Camera className="w-3.5 h-3.5" />
                Capture ({activeAngle.index}. {activeAngle.bnLabel})
              </button>

              {cameraStatus === 'on' ? (
                <button
                  type="button"
                  onClick={() => {
                    stopCamera();
                    setCameraStatus('off');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-white/15 text-xs text-[#9BB0CB] hover:text-white cursor-pointer"
                >
                  <CameraOff className="w-3.5 h-3.5" />
                  Stop Camera
                </button>
              ) : (
                <button
                  type="button"
                  disabled={cameraStatus === 'starting'}
                  onClick={() => void startCamera()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#00E5FF]/40 text-xs text-[#00E5FF] hover:bg-[#00E5FF]/10 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  {cameraStatus === 'starting' ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ক্যামেরা খুলতেছি, Boss...
                    </>
                  ) : (
                    <>
                      <RefreshCw className="w-3.5 h-3.5" />
                      Retry Camera
                    </>
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#A855F7]/40 text-xs text-[#E9D5FF] hover:bg-[#A855F7]/12 cursor-pointer whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" />
                ছবি আপলোড করে দাও
              </button>

              <button
                type="button"
                onClick={() => void handleStartVoiceSample()}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-medium cursor-pointer whitespace-nowrap ${
                  micStatus === 'recording'
                    ? 'border-[#EF5A6F] bg-[#EF5A6F]/15 text-[#FDA4AF]'
                    : voiceSample
                      ? 'border-[#22D39C]/40 bg-[#22D39C]/10 text-[#22D39C]'
                      : 'border-white/15 text-[#EAF2FA] hover:border-[#00E5FF]/40'
                }`}
              >
                {micStatus === 'recording' ? (
                  <Square className="w-3.5 h-3.5 fill-current" />
                ) : micStatus === 'blocked' ? (
                  <MicOff className="w-3.5 h-3.5" />
                ) : (
                  <Mic className="w-3.5 h-3.5" />
                )}
                {micStatus === 'recording'
                  ? `Stop Mic (${recordingSec}s)`
                  : voiceSample
                    ? `Voice Saved (${voiceSample.durationSec}s)`
                    : 'Record Voice (Optional)'}
              </button>
            </div>

            {micError && (
              <div className="text-[11px] text-[#FCD34D] bg-[#F59E0B]/10 border border-[#F59E0B]/30 rounded-lg px-3 py-1.5">
                {micError}
              </div>
            )}
            {uploadNotice && (
              <div className="text-[11px] text-[#22D39C] bg-[#22D39C]/10 border border-[#22D39C]/30 rounded-lg px-3 py-1.5">
                {uploadNotice}
              </div>
            )}
          </div>

          {/* Right: 10-Angle Checklist & Thumbnails */}
          <div className="lg:col-span-6 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-white">১০টি অ্যাঙ্গেল (10 Angles)</span>
              <span className="font-mono-tab text-[#00E5FF]">{captures.length} / 10</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {REQUIRED_ANGLES.map((angle, idx) => {
                const shot = captures.find((c) => c.key === angle.key);
                const isSelected = activeAngleIdx === idx;
                return (
                  <div
                    key={angle.key}
                    onClick={() => setActiveAngleIdx(idx)}
                    className={`rounded-xl border p-2.5 flex items-center gap-2.5 cursor-pointer transition-all ${
                      shot
                        ? isSelected
                          ? 'border-[#22D39C] bg-[#22D39C]/12'
                          : 'border-[#22D39C]/35 bg-[#22D39C]/[0.06]'
                        : isSelected
                          ? 'border-[#00E5FF] bg-[#00E5FF]/10 shadow-[0_0_16px_rgba(0,229,255,0.16)]'
                          : 'border-white/10 bg-[#060912] hover:border-white/25'
                    }`}
                  >
                    <div className="w-12 h-9 rounded-lg overflow-hidden bg-[#0E1422] border border-white/10 shrink-0 flex items-center justify-center">
                      {shot ? (
                        <img
                          src={shot.dataUrl}
                          alt={angle.enLabel}
                          className="w-full h-full object-cover scale-x-[-1]"
                        />
                      ) : (
                        <span className="text-[10px] font-mono-tab text-[#7C8FAC]">{angle.index}</span>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] font-medium text-white truncate">
                        {angle.index}. {angle.bnLabel}
                      </div>
                      <div className="text-[10px] text-[#7C8FAC] truncate">{angle.enLabel}</div>
                      <div className="flex items-center gap-2 mt-0.5">
                        {shot ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRetakeAngle(angle.key);
                            }}
                            className="text-[10px] text-[#FCD34D] hover:underline cursor-pointer"
                          >
                            Retake
                          </button>
                        ) : (
                          <span className="text-[10px] text-[#647792]">Pending</span>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setUploadTargetKey(angle.key);
                            singleFileInputRef.current?.click();
                          }}
                          className="text-[10px] text-[#A855F7] hover:underline cursor-pointer"
                        >
                          Upload
                        </button>
                      </div>
                    </div>
                    {shot && <Check className="w-4 h-4 text-[#22D39C] shrink-0" />}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-[#00E5FF]/15 flex flex-wrap items-center justify-between gap-3 bg-[#060912]/85">
          <button
            type="button"
            onClick={() => {
              stopCamera();
              stopMic();
              onSkip();
            }}
            className="px-4 py-2 rounded-lg border border-white/15 text-xs font-medium text-[#EAF2FA] hover:border-[#00E5FF]/40 hover:text-[#00E5FF] transition-colors cursor-pointer whitespace-nowrap"
          >
            এখন বাদ দাও, পরে করবো
          </button>

          <button
            type="button"
            onClick={() => void handleSaveAndUnlock()}
            disabled={syncing}
            className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-[#00E5FF] text-[#05070D] text-xs font-semibold hover:bg-[#55EEFF] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
          >
            <UploadCloud className="w-4 h-4" />
            {syncing
              ? 'সেভ হচ্ছে...'
              : allCaptured
                ? 'Save 10 Angles & Unlock Brain'
                : `Save (${captures.length}/10) & Unlock Brain`}
          </button>
        </div>
      </div>
    </div>
  );
}
