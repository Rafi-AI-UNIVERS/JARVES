import bossSeed from '../../memory/context/boss.json';
import agentsSeed from '../../memory/skills/agents.json';
import type {
  AgentConfig,
  AppSettings,
  AssemblyHistoryEntry,
  BossConfig,
  DelegationRecord,
  FaceAngleCapture,
  HandExecution,
  MemoryNote,
  MemoryProject,
  SecurityEvent,
  VoiceSampleRecord,
  VoiceTuningMap,
} from '../types/jarvis';

export const STORAGE_KEYS = {
  LOCAL_BRIDGE_URL: 'jarvis_local_bridge_url',
  LAST_ASSEMBLY_DATE: 'jarvis_last_assembly_date',
  SETTINGS: 'jarvis_app_settings',
  VOICE_TUNING: 'jarvis_agent_voice_tuning',
  ONBOARDED: 'jarvis_initialized_once',
  FACE_ONBOARDED: 'jarvis_face_onboarding_done',
  LAST_EXCUSE_INDEX: 'jarvis_last_excuse_index',
} as const;

const DB_NAME = 'jarvis_memory_db';
const DB_VERSION = 2;

const DEFAULT_SETTINGS: AppSettings = {
  localBridgeUrl: 'http://localhost:8000',
  liveModel: 'gemini-4-live',
  jarvisLiveVoice: 'Aoede',
  jarvisSpeechPitch: 1.22,
  jarvisSpeechRate: 1.03,
  bossLockStrict: true,
  ttsEnabled: true,
  bargeInSensitivity: 0.045,
  localOnlyMode: false,
  multimodalMoodEnabled: true,
};

function openMemoryDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('context')) {
        db.createObjectStore('context');
      }
      if (!db.objectStoreNames.contains('skills')) {
        db.createObjectStore('skills');
      }
      if (!db.objectStoreNames.contains('logs')) {
        db.createObjectStore('logs');
      }
      if (!db.objectStoreNames.contains('notes')) {
        db.createObjectStore('notes');
      }
      if (!db.objectStoreNames.contains('projects')) {
        db.createObjectStore('projects');
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB'));
  });
}

async function idbPut<T>(storeName: string, key: string, value: T): Promise<void> {
  try {
    const db = await openMemoryDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Graceful no-op in restricted browser contexts
  }
}

async function idbGet<T>(storeName: string, key: string): Promise<T | null> {
  try {
    const db = await openMemoryDb();
    const result = await new Promise<T | null>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).get(key);
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return result;
  } catch {
    return null;
  }
}

async function idbDelete(storeName: string, key: string): Promise<void> {
  try {
    const db = await openMemoryDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Graceful no-op in restricted browser contexts
  }
}

export async function mirrorSeedMemoryToIndexedDb(): Promise<{
  boss: BossConfig;
  agents: AgentConfig[];
  mirroredAt: string;
}> {
  const mirroredAt = new Date().toISOString();
  const boss = bossSeed as BossConfig;
  const agents = agentsSeed.agents as AgentConfig[];

  await idbPut('context', 'boss_lock', { ...boss, mirroredAt });
  await idbPut('skills', 'agents_roster', {
    schemaVersion: agentsSeed.schemaVersion,
    timezone: agentsSeed.timezone,
    agents,
    pipExcuses: agentsSeed.pipExcuses,
    mirroredAt,
  });

  return { boss, agents, mirroredAt };
}

export async function saveFaceAngles(
  captures: FaceAngleCapture[],
  voiceSample: VoiceSampleRecord | null
): Promise<void> {
  await idbPut('context', 'memory/context/face_angles/', {
    owner: 'KM Rafi Chowdhury',
    timezone: 'Asia/Dhaka',
    count: captures.length,
    captures,
    voiceSample,
    updatedAt: new Date().toISOString(),
  });
}

export async function loadFaceAngles(): Promise<{
  captures: FaceAngleCapture[];
  voiceSample: VoiceSampleRecord | null;
}> {
  const stored = await idbGet<{
    captures?: FaceAngleCapture[];
    voiceSample?: VoiceSampleRecord | null;
  }>('context', 'memory/context/face_angles/');
  return {
    captures: stored?.captures ?? [],
    voiceSample: stored?.voiceSample ?? null,
  };
}

export async function deleteFaceAngles(): Promise<void> {
  await idbDelete('context', 'memory/context/face_angles/');
  try {
    localStorage.removeItem(STORAGE_KEYS.FACE_ONBOARDED);
  } catch {
    // ignore
  }
}

export async function saveMemoryNotes(notes: MemoryNote[]): Promise<void> {
  await idbPut('notes', 'all_notes', notes);
}

export async function loadMemoryNotes(): Promise<MemoryNote[]> {
  return (await idbGet<MemoryNote[]>('notes', 'all_notes')) ?? [];
}

export async function saveMemoryProjects(projects: MemoryProject[]): Promise<void> {
  await idbPut('projects', 'all_projects', projects);
}

export async function loadMemoryProjects(): Promise<MemoryProject[]> {
  return (await idbGet<MemoryProject[]>('projects', 'all_projects')) ?? [];
}

export async function saveHandExecutions(items: HandExecution[]): Promise<void> {
  await idbPut('logs', 'hand_executions', items.slice(0, 120));
}

export async function loadHandExecutions(): Promise<HandExecution[]> {
  return (await idbGet<HandExecution[]>('logs', 'hand_executions')) ?? [];
}

export async function loadMirroredBoss(): Promise<BossConfig | null> {
  return idbGet<BossConfig>('context', 'boss_lock');
}

export async function saveDelegations(records: DelegationRecord[]): Promise<void> {
  await idbPut('logs', 'delegations', records.slice(0, 120));
}

export async function loadDelegations(): Promise<DelegationRecord[]> {
  return (await idbGet<DelegationRecord[]>('logs', 'delegations')) ?? [];
}

export async function saveSecurityEvents(events: SecurityEvent[]): Promise<void> {
  await idbPut('logs', 'security_events', events.slice(0, 100));
}

export async function loadSecurityEvents(): Promise<SecurityEvent[]> {
  return (await idbGet<SecurityEvent[]>('logs', 'security_events')) ?? [];
}

export async function saveAssemblyHistory(history: AssemblyHistoryEntry[]): Promise<void> {
  await idbPut('logs', 'assembly_history', history.slice(0, 60));
}

export async function loadAssemblyHistory(): Promise<AssemblyHistoryEntry[]> {
  return (await idbGet<AssemblyHistoryEntry[]>('logs', 'assembly_history')) ?? [];
}

export function loadSettings(): AppSettings {
  try {
    const rawBridge = localStorage.getItem(STORAGE_KEYS.LOCAL_BRIDGE_URL) ?? DEFAULT_SETTINGS.localBridgeUrl;
    const rawSettings = localStorage.getItem(STORAGE_KEYS.SETTINGS);
    const parsed = rawSettings ? (JSON.parse(rawSettings) as Partial<AppSettings>) : {};
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      localBridgeUrl: rawBridge || DEFAULT_SETTINGS.localBridgeUrl,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(STORAGE_KEYS.LOCAL_BRIDGE_URL, settings.localBridgeUrl.trim() || 'http://localhost:8000');
    localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(settings));
    localStorage.setItem(STORAGE_KEYS.ONBOARDED, 'true');
  } catch {
    // ignore storage errors
  }
}

export function loadVoiceTuning(): VoiceTuningMap {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.VOICE_TUNING);
    return raw ? (JSON.parse(raw) as VoiceTuningMap) : {};
  } catch {
    return {};
  }
}

export async function saveVoiceTuning(map: VoiceTuningMap): Promise<void> {
  try {
    localStorage.setItem(STORAGE_KEYS.VOICE_TUNING, JSON.stringify(map));
  } catch {
    // ignore
  }
  await idbPut('skills', 'voice_tuning', map);
}

export function getLastAssemblyDate(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEYS.LAST_ASSEMBLY_DATE);
  } catch {
    return null;
  }
}

export function setLastAssemblyDate(dateKey: string): void {
  try {
    localStorage.setItem(STORAGE_KEYS.LAST_ASSEMBLY_DATE, dateKey);
  } catch {
    // ignore
  }
}

export function hasBeenInitialized(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEYS.ONBOARDED) === 'true';
  } catch {
    return false;
  }
}

export function hasCompletedFaceOnboarding(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEYS.FACE_ONBOARDED) === 'true';
  } catch {
    return false;
  }
}

export function markFaceOnboardingDone(): void {
  try {
    localStorage.setItem(STORAGE_KEYS.FACE_ONBOARDED, 'true');
  } catch {
    // ignore
  }
}

// Non-repeating 30-excuse rotator (never repeats back-to-back)
let lastExcuseMemoryIdx = -1;

export function getNextNonRepeatingExcuse(): { index: number; text: string } {
  const excuses = agentsSeed.pipExcuses;
  if (!excuses.length) {
    return { index: 0, text: 'সার্কিটে জ্যাম ধরে গেছে।' };
  }
  try {
    const stored = Number(localStorage.getItem(STORAGE_KEYS.LAST_EXCUSE_INDEX));
    if (Number.isInteger(stored) && stored >= 0 && stored < excuses.length) {
      lastExcuseMemoryIdx = stored;
    }
  } catch {
    // ignore
  }

  let nextIdx = Math.floor(Math.random() * excuses.length);
  if (excuses.length > 1 && nextIdx === lastExcuseMemoryIdx) {
    nextIdx = (lastExcuseMemoryIdx + 1 + Math.floor(Math.random() * (excuses.length - 1))) % excuses.length;
  }
  lastExcuseMemoryIdx = nextIdx;
  try {
    localStorage.setItem(STORAGE_KEYS.LAST_EXCUSE_INDEX, String(nextIdx));
  } catch {
    // ignore
  }
  return { index: nextIdx + 1, text: excuses[nextIdx] };
}

export function getPipRandomExcuse(): string {
  return getNextNonRepeatingExcuse().text;
}

export const INITIAL_BOSS_CONFIG: BossConfig = bossSeed as BossConfig;
export const INITIAL_AGENTS: AgentConfig[] = agentsSeed.agents as AgentConfig[];
export const PIP_EXCUSES: string[] = agentsSeed.pipExcuses;
