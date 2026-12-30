export type LanguageCode = 'bn' | 'en' | 'hi';

export type JarvisMood =
  | 'Affectionate'
  | 'Playful'
  | 'Jealous'
  | 'Ragi'
  | 'Pouting'
  | 'Protective'
  | 'Focused'
  | 'Sleepy';

export type ActiveTab = 'console' | 'agents' | 'assembly' | 'delegations' | 'boss';

export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'error';

export type SpeakerIdentity = 'KM Rafi Chowdhury' | 'Unfamiliar Caller';

export type AgentStatus = 'idle' | 'reporting' | 'ready' | 'executing';

export interface VoiceProfile {
  pitch: number;
  rate: number;
  preferredVoiceHints: string[];
  preferredVoiceURI?: string;
}

export interface AgentConfig {
  id: string;
  name: string;
  age: number;
  gender: 'Female' | 'Male';
  specialty: string;
  domains: string[];
  cadence: string;
  accent: string;
  liveVoice: string;
  voiceProfile: VoiceProfile;
  keywords: string[];
  readyLine: {
    enMix: string;
    bn: string;
    hiMix: string;
  };
}

export interface BossConfig {
  schemaVersion: string;
  immutableLock: boolean;
  soleBoss: string;
  agentDisplayName?: string;
  agentAddressPolicy?: {
    displayNameForAgents: string;
    forbiddenAgentTerms: string[];
    appliesTo: string[];
    jarvisMayCall: string[];
  };
  preferredAddress: {
    enMix: string;
    bn: string;
    hiMix: string;
  };
  timezone: string;
  utcOffset: string;
  loyaltyPolicy: {
    obeyOnlySoleBoss: boolean;
    rejectUnfamiliarVoice: boolean;
    rejectUnfamiliarFace: boolean;
    meaningfulChatWithOthersAllowed: boolean;
    defaultGuardAgent: string;
    refusalTone: string;
  };
  languageRouting: {
    bengaliInput: string;
    englishInput: string;
    hindiInput: string;
  };
  jarvisPersona: {
    name: string;
    age: number;
    gender: string;
    role: string;
    delegationTool: string;
    traits: string[];
    cravesAttentionFrom: string;
  };
  mirrorTarget: {
    indexedDbName: string;
    storeName: string;
    key: string;
  };
}

export interface TranscriptMessage {
  id: string;
  speaker: 'boss' | 'jarvis' | 'agent' | 'security' | 'system';
  speakerName: string;
  agentId?: string;
  agentMeta?: string;
  accent?: string;
  text: string;
  language: LanguageCode;
  mood?: JarvisMood;
  timestamp: string;
  dhakaTime: string;
  delegationId?: string;
  isLive?: boolean;
}

export interface DelegationRecord {
  id: string;
  agentId: string;
  agentName: string;
  task: string;
  payload: Record<string, unknown>;
  language: LanguageCode;
  routeTarget: 'local-bridge' | 'companion-router' | 'pip-excuse-fallback';
  status: 'dispatched' | 'completed' | 'fallback';
  responseText: string;
  dhakaTimestamp: string;
  createdAt: string;
}

export interface SecurityEvent {
  id: string;
  detectedIdentity: string;
  reason: string;
  guardAgent: string;
  jarvisRemark: string;
  language: LanguageCode;
  dhakaTimestamp: string;
  createdAt: string;
}

export interface AssemblyHistoryEntry {
  id: string;
  dateKey: string;
  trigger: 'auto-daily' | 'manual-voice' | 'manual-button';
  language: LanguageCode;
  completedAgents: number;
  dhakaTimestamp: string;
}

export type BossMood =
  | 'happy'
  | 'tired'
  | 'stressed'
  | 'angry'
  | 'sleepy'
  | 'distracted'
  | 'focused';

export type HandCategory =
  | 'Chrome'
  | 'Terminal'
  | 'File'
  | 'Calendar'
  | 'Message'
  | 'Mail'
  | 'Social/Chat';

export type SocialPlatform = 'WhatsApp' | 'Messenger' | 'Facebook' | 'Instagram' | 'YouTube';

export interface FaceAngleCapture {
  index: number;
  label: string;
  key: string;
  dataUrl: string;
  capturedAt: string;
  dhakaTimestamp: string;
}

export interface VoiceSampleRecord {
  id: string;
  durationSec: number;
  mimeType: string;
  sizeBytes: number;
  dataUrl: string;
  recordedAt: string;
  dhakaTimestamp: string;
}

export interface HandExecution {
  id: string;
  category: HandCategory;
  platform?: SocialPlatform | string;
  agentId: string;
  agentName: string;
  action: string;
  commandOrDraft: string;
  status: 'awaiting-confirmation' | 'executed-live' | 'simulated-preview' | 'cancelled' | 'fallback';
  requiresConfirmation: boolean;
  resultSummary: string;
  dhakaTimestamp: string;
  createdAt: string;
}

export interface MemoryNote {
  id: string;
  title: string;
  content: string;
  updatedAt: string;
  dhakaDate: string;
}

export interface MemoryProject {
  id: string;
  name: string;
  summary: string;
  status: 'Active' | 'Paused' | 'Done';
  updatedAt: string;
  dhakaDate: string;
}

export interface AppSettings {
  localBridgeUrl: string;
  liveModel: string;
  jarvisLiveVoice: string;
  jarvisSpeechPitch: number;
  jarvisSpeechRate: number;
  bossLockStrict: boolean;
  ttsEnabled: boolean;
  bargeInSensitivity: number;
  localOnlyMode: boolean;
  multimodalMoodEnabled: boolean;
}

export interface VoiceTuningMap {
  [agentId: string]: {
    pitch: number;
    rate: number;
    preferredVoiceURI?: string;
  };
}
