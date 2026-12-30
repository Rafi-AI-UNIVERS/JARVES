import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bell,
  Camera,
  CheckSquare,
  Database,
  LayoutDashboard,
  ListChecks,
  Lock,
  Menu,
  Mic,
  Orbit,
  Puzzle,
  ScrollText,
  Search,
  Settings,
  ShieldCheck,
  Users,
  Waves,
  X,
} from 'lucide-react';
import type {
  ActiveTab,
  AgentConfig,
  AgentStatus,
  AppSettings,
  AssemblyHistoryEntry,
  BossConfig,
  BossMood,
  ConnectionStatus,
  DelegationRecord,
  FaceAngleCapture,
  HandCategory,
  HandExecution,
  JarvisMood,
  LanguageCode,
  MemoryNote,
  MemoryProject,
  SecurityEvent,
  SocialPlatform,
  SpeakerIdentity,
  TranscriptMessage,
  VoiceSampleRecord,
  VoiceTuningMap,
} from './types/jarvis';
import {
  formatDhakaClock,
  formatDhakaShortTime,
  getDhakaDateKey,
  getDhakaGreeting,
} from './services/dhakaTime';
import {
  buildAgentExcuseReply,
  buildCompanionReply,
  buildExcuseFallbackReply,
  buildJarvisSystemInstruction,
  detectLanguage,
  enforceAgentBossRule,
  getAssemblyCompleteLine,
  getAssemblyIntroLine,
  getBossLockRefusal,
  inferMoodFromInput,
  isAssemblyTrigger,
  pickBestAgentForTask,
} from './services/languageRouter';
import {
  deleteFaceAngles,
  getLastAssemblyDate,
  getNextNonRepeatingExcuse,
  hasBeenInitialized,
  hasCompletedFaceOnboarding,
  INITIAL_AGENTS,
  INITIAL_BOSS_CONFIG,
  loadAssemblyHistory,
  loadDelegations,
  loadFaceAngles,
  loadHandExecutions,
  loadMemoryNotes,
  loadMemoryProjects,
  loadSecurityEvents,
  loadSettings,
  loadVoiceTuning,
  markFaceOnboardingDone,
  mirrorSeedMemoryToIndexedDb,
  saveAssemblyHistory,
  saveDelegations,
  saveFaceAngles,
  saveHandExecutions,
  saveMemoryNotes,
  saveMemoryProjects,
  saveSecurityEvents,
  saveSettings,
  saveVoiceTuning,
  setLastAssemblyDate,
} from './services/memoryDb';
import {
  cancelAllSpeech,
  getAvailableBrowserVoices,
  getEffectiveVoiceProfile,
  speakText,
} from './services/voiceEngine';
import { GeminiLiveSession } from './services/geminiLiveClient';
import { ConsoleView } from './components/ConsoleView';
import { MemoryLeftSidebar } from './components/MemoryLeftSidebar';
import { HandsRightSidebar } from './components/HandsRightSidebar';
import { AgentsView } from './components/AgentsView';
import { AssemblyView } from './components/AssemblyView';
import { DelegationsView } from './components/DelegationsView';
import { BossLockView } from './components/BossLockView';
import { OrbitalStageView } from './components/OrbitalStageView';
import { ApiKeyModal } from './components/ApiKeyModal';
import { FaceOnboardingModal } from './components/FaceOnboardingModal';

const ORB_IMAGE_URL = '/src/assets/images/jarvis_persona_orb_1798638251662.jpg';
const CREST_IMAGE_URL = '/src/assets/images/boss_crest_emblem_1798638252986.jpg';

function createId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

type SidebarNavId =
  | 'dashboard'
  | 'assembly'
  | 'voice'
  | 'tasks'
  | 'memory'
  | 'integrations'
  | 'security'
  | 'logs';

type TopNavId = 'overview' | 'assembly' | 'voice' | 'memory' | 'automation' | 'settings';

const TOP_NAV_ITEMS: Array<{ id: TopNavId; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'assembly', label: 'Agent Assembly' },
  { id: 'voice', label: 'Voice Lab' },
  { id: 'memory', label: 'Memory' },
  { id: 'automation', label: 'Automation' },
  { id: 'settings', label: 'Settings' },
];

const SIDEBAR_NAV_ITEMS: Array<{ id: SidebarNavId; label: string; icon: typeof Waves }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'assembly', label: 'Agent Assembly', icon: Orbit },
  { id: 'voice', label: 'Voice Control', icon: Mic },
  { id: 'tasks', label: 'Tasks', icon: CheckSquare },
  { id: 'memory', label: 'Memory Core', icon: Database },
  { id: 'integrations', label: 'Integrations', icon: Puzzle },
  { id: 'security', label: 'Security', icon: Lock },
  { id: 'logs', label: 'Logs', icon: ScrollText },
];

const MOBILE_BOTTOM_TABS: Array<{ id: SidebarNavId; label: string; icon: typeof Waves }> = [
  { id: 'assembly', label: 'Assembly', icon: Orbit },
  { id: 'voice', label: 'Voice', icon: Mic },
  { id: 'memory', label: 'Memory', icon: Database },
  { id: 'integrations', label: 'Hands', icon: Puzzle },
  { id: 'security', label: 'Lock', icon: Lock },
];

const HAND_AGENT_MAP: Record<HandCategory, string> = {
  Chrome: 'friday',
  Terminal: 'spaido',
  File: 'spaido',
  Calendar: 'orion',
  Message: 'vesper',
  Mail: 'vesper',
  'Social/Chat': 'echo',
};

export default function App() {
  const [, setActiveTab] = useState<ActiveTab>('assembly');
  const [sidebarView, setSidebarView] = useState<SidebarNavId>('assembly');
  const [showClassicConsole, setShowClassicConsole] = useState(false);
  const [showClassicAssembly, setShowClassicAssembly] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [modalMode, setModalMode] = useState<'init' | 'settings' | null>(() => {
    if (!hasBeenInitialized()) return 'init';
    return null;
  });
  const [showFaceOnboarding, setShowFaceOnboarding] = useState<boolean>(() => {
    return hasBeenInitialized() && !hasCompletedFaceOnboarding();
  });

  const [bossConfig, setBossConfig] = useState<BossConfig>(INITIAL_BOSS_CONFIG);
  const [agents, setAgents] = useState<AgentConfig[]>(INITIAL_AGENTS);
  const [mirroredAt, setMirroredAt] = useState<string | null>(null);

  const [faceCaptures, setFaceCaptures] = useState<FaceAngleCapture[]>([]);
  const [voiceSample, setVoiceSample] = useState<VoiceSampleRecord | null>(null);
  const [notes, setNotes] = useState<MemoryNote[]>([]);
  const [projects, setProjects] = useState<MemoryProject[]>([]);
  const [handExecutions, setHandExecutions] = useState<HandExecution[]>([]);

  const [dhakaClock, setDhakaClock] = useState<string>(() => formatDhakaClock());
  const [activeLanguage, setActiveLanguage] = useState<LanguageCode>('en');
  const [mood, setMood] = useState<JarvisMood>('Affectionate');
  const [bossMood, setBossMood] = useState<BossMood>('focused');
  const [speakerIdentity, setSpeakerIdentity] = useState<SpeakerIdentity>('KM Rafi Chowdhury');

  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('disconnected');
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [freeFallbackActive, setFreeFallbackActive] = useState(false);
  const [bargeInActive, setBargeInActive] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isDictating, setIsDictating] = useState(false);
  const [inputLevel, setInputLevel] = useState(0);
  const [outputLevel, setOutputLevel] = useState(0);
  const [liveUserDraft, setLiveUserDraft] = useState('');
  const [liveModelDraft, setLiveModelDraft] = useState('');

  const [browserVoices, setBrowserVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [voiceTuning, setVoiceTuning] = useState<VoiceTuningMap>(() => loadVoiceTuning());
  const [agentStatuses, setAgentStatuses] = useState<Record<string, AgentStatus>>({});
  const [isAssembling, setIsAssembling] = useState(false);
  const [currentSpeakerName, setCurrentSpeakerName] = useState<string | null>(null);
  const [activeSpeakingAgentId, setActiveSpeakingAgentId] = useState<string | null>(null);
  const [pushToTalkActive, setPushToTalkActive] = useState(false);
  const [lastAssemblyDate, setLastAssemblyDateState] = useState<string | null>(() => getLastAssemblyDate());
  const [assemblyHistory, setAssemblyHistory] = useState<AssemblyHistoryEntry[]>([]);
  const [delegations, setDelegations] = useState<DelegationRecord[]>([]);
  const [securityEvents, setSecurityEvents] = useState<SecurityEvent[]>([]);

  const [messages, setMessages] = useState<TranscriptMessage[]>(() => [
    {
      id: createId('msg'),
      speaker: 'jarvis',
      speakerName: 'J.A.R.V.E.S',
      accent: '#00E5FF',
      text: getDhakaGreeting('en'),
      language: 'en',
      mood: 'Affectionate',
      timestamp: new Date().toISOString(),
      dhakaTime: formatDhakaShortTime(),
    },
  ]);

  const liveSessionRef = useRef<GeminiLiveSession | null>(null);
  const assemblyAbortRef = useRef<AbortController | null>(null);
  const recognitionRef = useRef<any>(null);
  const autoAssemblyCheckedRef = useRef(false);
  const bargeInTimerRef = useRef<number | null>(null);
  const pttStartedDictationRef = useRef(false);

  const stateRef = useRef({
    agents,
    settings,
    voiceTuning,
    speakerIdentity,
    activeLanguage,
    mood,
    bossMood,
    connectionStatus,
    isAssembling,
  });
  useEffect(() => {
    stateRef.current = {
      agents,
      settings,
      voiceTuning,
      speakerIdentity,
      activeLanguage,
      mood,
      bossMood,
      connectionStatus,
      isAssembling,
    };
  }, [agents, settings, voiceTuning, speakerIdentity, activeLanguage, mood, bossMood, connectionStatus, isAssembling]);

  // Strict Asia/Dhaka clock tick
  useEffect(() => {
    const id = window.setInterval(() => setDhakaClock(formatDhakaClock()), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Load browser voices
  useEffect(() => {
    const refresh = () => setBrowserVoices(getAvailableBrowserVoices());
    refresh();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.addEventListener('voiceschanged', refresh);
      return () => window.speechSynthesis.removeEventListener('voiceschanged', refresh);
    }
  }, []);

  // Mirror boss.json + agents.json & load all IndexedDB memory stores
  useEffect(() => {
    let active = true;
    (async () => {
      const mirrored = await mirrorSeedMemoryToIndexedDb();
      if (!active) return;
      setBossConfig(mirrored.boss);
      setAgents(mirrored.agents);
      setMirroredAt(mirrored.mirroredAt);

      const [
        savedFace,
        savedNotes,
        savedProjects,
        savedHands,
        savedDelegations,
        savedSecurity,
        savedHistory,
      ] = await Promise.all([
        loadFaceAngles(),
        loadMemoryNotes(),
        loadMemoryProjects(),
        loadHandExecutions(),
        loadDelegations(),
        loadSecurityEvents(),
        loadAssemblyHistory(),
      ]);
      if (!active) return;
      setFaceCaptures(savedFace.captures);
      setVoiceSample(savedFace.voiceSample);
      setNotes(savedNotes);
      setProjects(savedProjects);
      setHandExecutions(savedHands);
      setDelegations(savedDelegations);
      setSecurityEvents(savedSecurity);
      setAssemblyHistory(savedHistory);
    })();
    return () => {
      active = false;
    };
  }, []);

  const flashBargeIn = useCallback(() => {
    setBargeInActive(true);
    if (bargeInTimerRef.current) window.clearTimeout(bargeInTimerRef.current);
    bargeInTimerRef.current = window.setTimeout(() => setBargeInActive(false), 2600);
  }, []);

  const appendMessage = useCallback((entry: Omit<TranscriptMessage, 'id' | 'timestamp' | 'dhakaTime'>) => {
    const msg: TranscriptMessage = {
      ...entry,
      id: createId('msg'),
      timestamp: new Date().toISOString(),
      dhakaTime: formatDhakaShortTime(),
    };
    setMessages((prev) => [...prev.slice(-140), msg]);
  }, []);

  // Non-repeating 30-excuse safety helper (never says "আমি পারি না" / "আমি জানি না")
  const speakWithExcuseFallback = useCallback(
    async (workaround: string, langOverride?: LanguageCode, reasonLabel?: string) => {
      const lang = langOverride ?? stateRef.current.activeLanguage;
      const excuse = getNextNonRepeatingExcuse();
      const line = buildExcuseFallbackReply(excuse.text, lang, workaround);

      appendMessage({
        speaker: 'jarvis',
        speakerName: 'J.A.R.V.E.S',
        agentMeta: `Excuse #${excuse.index}/30${reasonLabel ? ` · ${reasonLabel}` : ''}`,
        accent: '#F5A623',
        text: line,
        language: lang,
        mood: 'Playful',
      });

      if (stateRef.current.settings.ttsEnabled && stateRef.current.connectionStatus !== 'connected') {
        cancelAllSpeech();
        await speakText({
          text: line,
          lang,
          pitch: stateRef.current.settings.jarvisSpeechPitch,
          rate: stateRef.current.settings.jarvisSpeechRate,
          voiceHints: ['Google UK English Female', 'Samantha', 'female'],
          onStart: () => setIsSpeaking(true),
          onEnd: () => setIsSpeaking(false),
        });
      }
      return line;
    },
    [appendMessage]
  );

  const triggerSecurityRejection = useCallback(
    async (lang: LanguageCode, callerLabel = 'Unfamiliar Caller') => {
      const { jarvisRemark, kaelReport } = getBossLockRefusal(lang, callerLabel);
      setMood('Protective');

      const event: SecurityEvent = {
        id: createId('sec'),
        detectedIdentity: callerLabel,
        reason: 'Blocked by strict Boss Lock policy — sole Boss is KM Rafi Chowdhury.',
        guardAgent: 'Kael',
        jarvisRemark,
        language: lang,
        dhakaTimestamp: `${getDhakaDateKey()} · ${formatDhakaClock()}`,
        createdAt: new Date().toISOString(),
      };

      setSecurityEvents((prev) => {
        const next = [event, ...prev].slice(0, 100);
        void saveSecurityEvents(next);
        return next;
      });

      appendMessage({
        speaker: 'jarvis',
        speakerName: 'J.A.R.V.E.S',
        accent: '#E25C5C',
        text: jarvisRemark,
        language: lang,
        mood: 'Protective',
      });

      appendMessage({
        speaker: 'security',
        speakerName: 'Kael',
        agentId: 'kael',
        agentMeta: '25, Male · Security Guard',
        accent: '#E26A6A',
        text: kaelReport,
        language: lang,
      });

      if (stateRef.current.settings.ttsEnabled && stateRef.current.connectionStatus !== 'connected') {
        cancelAllSpeech();
        await speakText({
          text: jarvisRemark,
          lang,
          pitch: stateRef.current.settings.jarvisSpeechPitch,
          rate: stateRef.current.settings.jarvisSpeechRate,
          voiceHints: ['Google UK English Female', 'Samantha', 'female'],
          onStart: () => setIsSpeaking(true),
          onEnd: () => setIsSpeaking(false),
        });
        const kael = stateRef.current.agents.find((a) => a.id === 'kael');
        if (kael) {
          const vp = getEffectiveVoiceProfile(kael, stateRef.current.voiceTuning);
          await speakText({
            text: kaelReport,
            lang,
            pitch: vp.pitch,
            rate: vp.rate,
            voiceHints: vp.voiceHints,
            preferredVoiceURI: vp.preferredVoiceURI,
            onStart: () => setIsSpeaking(true),
            onEnd: () => setIsSpeaking(false),
          });
        }
      }
    },
    [appendMessage]
  );

  const stopAssembly = useCallback(() => {
    assemblyAbortRef.current?.abort();
    assemblyAbortRef.current = null;
    cancelAllSpeech();
    setIsAssembling(false);
    setCurrentSpeakerName(null);
    setActiveSpeakingAgentId(null);
    setIsSpeaking(false);
  }, []);

  const runAgentAssembly = useCallback(
    async (
      trigger: 'auto-daily' | 'manual-voice' | 'manual-button',
      forcedLang?: LanguageCode
    ) => {
      const { agents: currentAgents, settings: currentSettings, voiceTuning: currentTuning, speakerIdentity: currentSpeaker } = stateRef.current;
      const lang = forcedLang ?? stateRef.current.activeLanguage;

      if (currentSettings.bossLockStrict && currentSpeaker !== 'KM Rafi Chowdhury') {
        await triggerSecurityRejection(lang, currentSpeaker);
        return;
      }

      stopAssembly();
      const abort = new AbortController();
      assemblyAbortRef.current = abort;

      setIsAssembling(true);
      setMood(trigger === 'manual-voice' ? 'Playful' : 'Affectionate');

      const resetMap: Record<string, AgentStatus> = {};
      for (const a of currentAgents) resetMap[a.id] = 'idle';
      setAgentStatuses(resetMap);

      const intro = getAssemblyIntroLine(lang);
      setCurrentSpeakerName('J.A.R.V.E.S');
      appendMessage({
        speaker: 'jarvis',
        speakerName: 'J.A.R.V.E.S',
        accent: '#00E5FF',
        text: intro,
        language: lang,
        mood: trigger === 'manual-voice' ? 'Playful' : 'Affectionate',
      });

      if (currentSettings.ttsEnabled && stateRef.current.connectionStatus !== 'connected') {
        await speakText({
          text: intro,
          lang,
          pitch: currentSettings.jarvisSpeechPitch,
          rate: currentSettings.jarvisSpeechRate,
          voiceHints: ['Google UK English Female', 'Samantha', 'female'],
          signal: abort.signal,
          onStart: () => setIsSpeaking(true),
          onEnd: () => setIsSpeaking(false),
        });
      } else {
        await new Promise((r) => setTimeout(r, 850));
      }

      let completedCount = 0;
      for (const agent of currentAgents) {
        if (abort.signal.aborted) break;

        setCurrentSpeakerName(agent.name);
        setActiveSpeakingAgentId(agent.id);
        setAgentStatuses((prev) => ({ ...prev, [agent.id]: 'reporting' }));

        const rawReadyLine =
          lang === 'bn'
            ? agent.readyLine.bn
            : lang === 'hi'
              ? agent.readyLine.hiMix
              : agent.readyLine.enMix;
        const readyLine = enforceAgentBossRule(rawReadyLine, true);

        appendMessage({
          speaker: 'agent',
          speakerName: agent.name,
          agentId: agent.id,
          agentMeta: `${agent.age}, ${agent.gender} · ${agent.cadence}`,
          accent: agent.accent,
          text: readyLine,
          language: lang,
        });

        if (currentSettings.ttsEnabled && stateRef.current.connectionStatus !== 'connected') {
          const vp = getEffectiveVoiceProfile(agent, currentTuning);
          await speakText({
            text: readyLine,
            lang,
            pitch: vp.pitch,
            rate: vp.rate,
            voiceHints: vp.voiceHints,
            preferredVoiceURI: vp.preferredVoiceURI,
            signal: abort.signal,
            onStart: () => setIsSpeaking(true),
            onEnd: () => setIsSpeaking(false),
          });
        } else {
          await new Promise((r) => setTimeout(r, 480));
        }

        if (abort.signal.aborted) break;
        setAgentStatuses((prev) => ({ ...prev, [agent.id]: 'ready' }));
        completedCount += 1;
      }

      if (!abort.signal.aborted) {
        const todayKey = getDhakaDateKey();
        setLastAssemblyDate(todayKey);
        setLastAssemblyDateState(todayKey);

        const completeLine = getAssemblyCompleteLine(lang);
        setCurrentSpeakerName('J.A.R.V.E.S');
        appendMessage({
          speaker: 'jarvis',
          speakerName: 'J.A.R.V.E.S',
          accent: '#00E5FF',
          text: completeLine,
          language: lang,
          mood: 'Affectionate',
        });

        if (currentSettings.ttsEnabled && stateRef.current.connectionStatus !== 'connected') {
          await speakText({
            text: completeLine,
            lang,
            pitch: currentSettings.jarvisSpeechPitch,
            rate: currentSettings.jarvisSpeechRate,
            voiceHints: ['Google UK English Female', 'Samantha', 'female'],
            signal: abort.signal,
            onStart: () => setIsSpeaking(true),
            onEnd: () => setIsSpeaking(false),
          });
        }

        const entry: AssemblyHistoryEntry = {
          id: createId('asm'),
          dateKey: todayKey,
          trigger,
          language: lang,
          completedAgents: completedCount,
          dhakaTimestamp: `${todayKey} · ${formatDhakaClock()}`,
        };
        setAssemblyHistory((prev) => {
          const next = [entry, ...prev].slice(0, 60);
          void saveAssemblyHistory(next);
          return next;
        });
      }

      setIsAssembling(false);
      setCurrentSpeakerName(null);
      setActiveSpeakingAgentId(null);
      setIsSpeaking(false);
      assemblyAbortRef.current = null;
    },
    [appendMessage, stopAssembly, triggerSecurityRejection]
  );

  // Automatic once-per-day Agent Assembly (Asia/Dhaka) once onboarding modals finish
  useEffect(() => {
    if (modalMode !== null || showFaceOnboarding || autoAssemblyCheckedRef.current) return;
    autoAssemblyCheckedRef.current = true;
    const todayKey = getDhakaDateKey();
    if (getLastAssemblyDate() !== todayKey) {
      const timer = window.setTimeout(() => {
        void runAgentAssembly('auto-daily', 'en');
      }, 650);
      return () => window.clearTimeout(timer);
    }
  }, [modalMode, showFaceOnboarding, runAgentAssembly]);

  const executeDelegation = useCallback(
    async (
      agentName: string,
      task: string,
      payload: Record<string, unknown> = {},
      langOverride?: LanguageCode,
      speakAgentReply = true
    ): Promise<Record<string, unknown>> => {
      const { agents: currentAgents, settings: currentSettings, voiceTuning: currentTuning, speakerIdentity: currentSpeaker } = stateRef.current;
      const lang = langOverride ?? detectLanguage(task);

      if (currentSettings.bossLockStrict && currentSpeaker !== 'KM Rafi Chowdhury' && agentName.toLowerCase() !== 'kael') {
        await triggerSecurityRejection(lang, currentSpeaker);
        return { status: 'blocked', reason: 'Strict Boss Lock active. Only KM Rafi Chowdhury is authorized.' };
      }

      const target =
        currentAgents.find((a) => a.name.toLowerCase() === agentName.toLowerCase() || a.id === agentName.toLowerCase()) ??
        pickBestAgentForTask(task, currentAgents);

      setActiveSpeakingAgentId(target.id);
      setAgentStatuses((prev) => ({ ...prev, [target.id]: 'executing' }));

      let routeTarget: DelegationRecord['routeTarget'] = 'companion-router';
      let status: DelegationRecord['status'] = 'completed';
      let responseText = '';

      const bridgeUrl = currentSettings.localBridgeUrl.replace(/\/+$/, '');
      if (!currentSettings.localOnlyMode && bridgeUrl) {
        try {
          const controller = new AbortController();
          const timeoutId = window.setTimeout(() => controller.abort(), 1100);
          const res = await fetch(`${bridgeUrl}/delegate`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ agent_name: target.name, task, payload, timezone: 'Asia/Dhaka' }),
            signal: controller.signal,
          });
          window.clearTimeout(timeoutId);
          if (res.ok) {
            const data = (await res.json().catch(() => null)) as { reply?: string; message?: string } | null;
            routeTarget = 'local-bridge';
            responseText =
              data?.reply ||
              data?.message ||
              `Boss, executed via local bridge (${bridgeUrl}).`;
          }
        } catch {
          // Safe fallback below
        }
      }

      if (!responseText) {
        if (target.id === 'pip') {
          const excuse = getNextNonRepeatingExcuse();
          routeTarget = 'pip-excuse-fallback';
          status = 'fallback';
          responseText = buildAgentExcuseReply(
            excuse.text,
            lang,
            lang === 'bn'
              ? 'ক্লোজেস্ট ফ্রি ওয়ার্কঅ্যারাউন্ড হিসেবে লোকাল কম্প্যানিয়ন রাউটারে কাজটা করে দিচ্ছি!'
              : 'routing through the free local companion console right now!'
          );
        } else {
          const reply = buildCompanionReply(task, lang, stateRef.current.mood, target);
          responseText = reply.agentText ?? `Boss, queued "${task}".`;
        }
      }

      responseText = enforceAgentBossRule(responseText, true);

      const record: DelegationRecord = {
        id: createId('del'),
        agentId: target.id,
        agentName: target.name,
        task,
        payload: {
          ...payload,
          dhakaDate: getDhakaDateKey(),
          dhakaTime: formatDhakaClock(),
          requestedBy: currentSpeaker === 'KM Rafi Chowdhury' ? 'Boss' : currentSpeaker,
        },
        language: lang,
        routeTarget,
        status,
        responseText,
        dhakaTimestamp: `${getDhakaDateKey()} · ${formatDhakaClock()}`,
        createdAt: new Date().toISOString(),
      };

      setDelegations((prev) => {
        const next = [record, ...prev].slice(0, 120);
        void saveDelegations(next);
        return next;
      });

      appendMessage({
        speaker: 'agent',
        speakerName: target.name,
        agentId: target.id,
        agentMeta: `${target.age}, ${target.gender} · ${routeTarget}`,
        accent: target.accent,
        text: responseText,
        language: lang,
        delegationId: record.id,
      });

      if (speakAgentReply && currentSettings.ttsEnabled && stateRef.current.connectionStatus !== 'connected') {
        const vp = getEffectiveVoiceProfile(target, currentTuning);
        await speakText({
          text: responseText,
          lang,
          pitch: vp.pitch,
          rate: vp.rate,
          voiceHints: vp.voiceHints,
          preferredVoiceURI: vp.preferredVoiceURI,
          onStart: () => setIsSpeaking(true),
          onEnd: () => setIsSpeaking(false),
        });
      }

      setAgentStatuses((prev) => ({ ...prev, [target.id]: 'ready' }));
      setActiveSpeakingAgentId((prev) => (prev === target.id ? null : prev));
      return {
        status,
        agent_name: target.name,
        route_target: routeTarget,
        message: responseText,
      };
    },
    [appendMessage, triggerSecurityRejection]
  );

  // Hands Execution Launcher (Right Sidebar) with Confirmation Gate & localhost:8000/execute preview fallback
  const dispatchHandToBridge = useCallback(
    async (execution: HandExecution) => {
      const bridgeUrl = stateRef.current.settings.localBridgeUrl.replace(/\/+$/, '');
      try {
        const controller = new AbortController();
        const tid = window.setTimeout(() => controller.abort(), 1200);
        const res = await fetch(`${bridgeUrl}/execute`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            category: execution.category,
            platform: execution.platform,
            agent_name: execution.agentName,
            command: execution.commandOrDraft,
            timezone: 'Asia/Dhaka',
            boss: 'Boss',
          }),
          signal: controller.signal,
        });
        window.clearTimeout(tid);
        if (res.ok) {
          const data = (await res.json().catch(() => null)) as { output?: string; message?: string } | null;
          return {
            status: 'executed-live' as const,
            resultSummary: enforceAgentBossRule(
              data?.output || data?.message || `Boss, executed on ${bridgeUrl}/execute.`,
              true
            ),
          };
        }
      } catch {
        // Offline local bridge -> safe simulated preview + funny excuse note
      }

      const excuse = getNextNonRepeatingExcuse();
      return {
        status: 'simulated-preview' as const,
        resultSummary: enforceAgentBossRule(
          `Boss, bridge offline (${excuse.text}) — simulated preview ready for ${execution.category}${execution.platform ? ` (${execution.platform})` : ''}.`,
          true
        ),
      };
    },
    []
  );

  const handleExecuteHand = useCallback(
    async (category: HandCategory, commandOrDraft: string, platform?: SocialPlatform | string) => {
      if (settings.bossLockStrict && speakerIdentity !== 'KM Rafi Chowdhury') {
        await triggerSecurityRejection(activeLanguage, speakerIdentity);
        return;
      }

      const agentId = HAND_AGENT_MAP[category] ?? 'spaido';
      const agent = agents.find((a) => a.id === agentId) ?? agents[0];
      const requiresConfirmation = category === 'Message' || category === 'Mail' || category === 'Social/Chat';

      const baseItem: HandExecution = {
        id: createId('hand'),
        category,
        platform,
        agentId: agent.id,
        agentName: agent.name,
        action: requiresConfirmation ? 'Draft preview' : 'Execute command',
        commandOrDraft,
        status: requiresConfirmation ? 'awaiting-confirmation' : 'simulated-preview',
        requiresConfirmation,
        resultSummary: requiresConfirmation
          ? `Boss, draft prepared by ${agent.name}. Waiting for your confirmation before sending.`
          : `Boss, routing through ${agent.name}...`,
        dhakaTimestamp: `${getDhakaDateKey()} · ${formatDhakaClock()}`,
        createdAt: new Date().toISOString(),
      };

      setHandExecutions((prev) => {
        const next = [baseItem, ...prev].slice(0, 120);
        void saveHandExecutions(next);
        return next;
      });

      if (requiresConfirmation) {
        appendMessage({
          speaker: 'agent',
          speakerName: agent.name,
          agentId: agent.id,
          agentMeta: `${category}${platform ? ` · ${platform}` : ''} Draft`,
          accent: agent.accent,
          text: `Boss, draft ready for your confirmation — "${commandOrDraft}"`,
          language: activeLanguage,
        });
        return;
      }

      const outcome = await dispatchHandToBridge(baseItem);
      setHandExecutions((prev) => {
        const next = prev.map((it) => (it.id === baseItem.id ? { ...it, ...outcome } : it));
        void saveHandExecutions(next);
        return next;
      });
    },
    [activeLanguage, agents, appendMessage, dispatchHandToBridge, settings.bossLockStrict, speakerIdentity, triggerSecurityRejection]
  );

  const handleConfirmHandExecution = useCallback(
    async (id: string) => {
      const target = handExecutions.find((h) => h.id === id);
      if (!target) return;
      const outcome = await dispatchHandToBridge(target);
      setHandExecutions((prev) => {
        const next = prev.map((it) => (it.id === id ? { ...it, ...outcome } : it));
        void saveHandExecutions(next);
        return next;
      });
    },
    [dispatchHandToBridge, handExecutions]
  );

  const handleCancelHandExecution = useCallback((id: string) => {
    setHandExecutions((prev) => {
      const next = prev.map((it) =>
        it.id === id
          ? { ...it, status: 'cancelled' as const, resultSummary: 'Boss, draft cancelled.' }
          : it
      );
      void saveHandExecutions(next);
      return next;
    });
  }, []);

  // Connect / Disconnect Gemini Live API
  const handleConnectLive = useCallback(async () => {
    setConnectionError(null);
    if (settings.localOnlyMode) {
      setFreeFallbackActive(true);
      await speakWithExcuseFallback(
        'Local-Only Mode is active, so I switched to private browser speech without sending audio or frames to the cloud!',
        activeLanguage,
        'Local-Only Mode'
      );
      return;
    }

    stopAssembly();
    cancelAllSpeech();
    setFreeFallbackActive(false);

    const session = new GeminiLiveSession({
      onStatusChange: (status, err) => {
        setConnectionStatus(status);
        if (err) setConnectionError(err);
        if (status === 'disconnected') {
          setInputLevel(0);
          setOutputLevel(0);
          setIsSpeaking(false);
        }
      },
      onQuotaOrDrop: (reason) => {
        setFreeFallbackActive(true);
        void speakWithExcuseFallback(
          stateRef.current.activeLanguage === 'bn'
            ? 'ফ্রি ফলব্যাক মোড চালু করছি (SpeechRecognition + speechSynthesis)!'
            : 'switching straight into Free Fallback Mode (SpeechRecognition + speechSynthesis)!',
          stateRef.current.activeLanguage,
          reason
        );
      },
      onUserTranscript: (text, isFinal) => {
        if (isFinal) {
          setLiveUserDraft('');
          const lang = detectLanguage(text);
          setActiveLanguage(lang);
          appendMessage({
            speaker: 'boss',
            speakerName: stateRef.current.speakerIdentity,
            text,
            language: lang,
          });
          if (isAssemblyTrigger(text)) {
            void runAgentAssembly('manual-voice', lang);
          }
        } else {
          setLiveUserDraft(text);
        }
      },
      onModelTranscript: (text, isFinal) => {
        if (isFinal) {
          setLiveModelDraft('');
          appendMessage({
            speaker: 'jarvis',
            speakerName: 'J.A.R.V.E.S',
            accent: '#00E5FF',
            text,
            language: stateRef.current.activeLanguage,
            mood: stateRef.current.mood,
          });
        } else {
          setLiveModelDraft(text);
        }
      },
      onToolCall: async (call) => {
        if (call.name === 'delegate_to_agent') {
          const agentName = String(call.args.agent_name ?? 'Pip');
          const task = String(call.args.task ?? '');
          const payload = (call.args.payload as Record<string, unknown>) ?? {};
          return executeDelegation(agentName, task, payload, stateRef.current.activeLanguage, false);
        }
        if (call.name === 'trigger_agent_assembly') {
          const lang = (call.args.language as LanguageCode) ?? stateRef.current.activeLanguage;
          void runAgentAssembly('manual-voice', lang);
          return { status: 'started', agents: 11 };
        }
        return { status: 'unknown_tool' };
      },
      onSpeakingChange: (speaking) => setIsSpeaking(speaking),
      onBargeIn: () => {
        setMood('Focused');
        flashBargeIn();
      },
      onAudioLevel: (inLvl, outLvl) => {
        setInputLevel(inLvl);
        setOutputLevel(outLvl);
      },
    });

    liveSessionRef.current = session;
    const instruction = buildJarvisSystemInstruction(
      agents,
      settings.bossLockStrict,
      speakerIdentity,
      mood,
      bossMood
    );

    await session.connect({
      model: settings.liveModel,
      voiceName: settings.jarvisLiveVoice,
      systemInstruction: instruction,
      bargeInSensitivity: settings.bargeInSensitivity,
    });
  }, [
    activeLanguage,
    agents,
    appendMessage,
    bossMood,
    executeDelegation,
    flashBargeIn,
    mood,
    runAgentAssembly,
    settings,
    speakerIdentity,
    speakWithExcuseFallback,
    stopAssembly,
  ]);

  const handleDisconnectLive = useCallback(() => {
    liveSessionRef.current?.disconnect();
    liveSessionRef.current = null;
    setConnectionStatus('disconnected');
    setIsMuted(false);
    setLiveUserDraft('');
    setLiveModelDraft('');
  }, []);

  useEffect(() => {
    return () => {
      liveSessionRef.current?.disconnect();
      assemblyAbortRef.current?.abort();
      cancelAllSpeech();
      recognitionRef.current?.stop?.();
      if (bargeInTimerRef.current) window.clearTimeout(bargeInTimerRef.current);
    };
  }, []);

  const handleToggleMute = () => {
    setIsMuted((prev) => {
      const next = !prev;
      liveSessionRef.current?.setMuted(next);
      return next;
    });
  };

  const handleInterrupt = () => {
    liveSessionRef.current?.interruptPlayback(true);
    stopAssembly();
    cancelAllSpeech();
    setIsSpeaking(false);
    flashBargeIn();
  };

  const handleSendMessage = useCallback(
    async (rawText: string) => {
      const text = rawText.trim();
      if (!text) return;

      const lang = detectLanguage(text);
      setActiveLanguage(lang);

      appendMessage({
        speaker: 'boss',
        speakerName: speakerIdentity,
        text,
        language: lang,
      });

      if (settings.bossLockStrict && speakerIdentity !== 'KM Rafi Chowdhury') {
        await triggerSecurityRejection(lang, speakerIdentity);
        return;
      }

      if (isAssemblyTrigger(text)) {
        void runAgentAssembly('manual-voice', lang);
        return;
      }

      if (!settings.localOnlyMode && connectionStatus === 'connected' && liveSessionRef.current?.sendText(text)) {
        return;
      }

      const isTaskLike =
        /(code|bug|debug|python|vs code|git|network|internet|chrome|api|dns|ui|ux|design|prompt|terminal|cmd|powershell|script|file|calendar|schedule|meeting|reminder|time|mail|email|message|draft|security|lock|note|memory|project|youtube|video|comment|research|compare|explain|excuse|fallback|alexa|friday|nova|spaido|orion|vesper|kael|lyra|echo|atlas|pip|কোড|বাগ|ফাইল|ইমেইল|নোট|ভিডিও|রিমাইন্ডার|শিডিউল|গবেষণা|অজুহাত)/i.test(
          text
        );

      const delegatedAgent = isTaskLike ? pickBestAgentForTask(text, agents) : undefined;
      const nextMood = inferMoodFromInput(text, false, delegatedAgent?.name);
      setMood(nextMood);

      const reply = buildCompanionReply(text, lang, nextMood, delegatedAgent);
      appendMessage({
        speaker: 'jarvis',
        speakerName: 'J.A.R.V.E.S',
        accent: '#00E5FF',
        text: reply.jarvisText,
        language: lang,
        mood: nextMood,
      });

      if (settings.ttsEnabled) {
        cancelAllSpeech();
        await speakText({
          text: reply.jarvisText,
          lang,
          pitch: settings.jarvisSpeechPitch,
          rate: settings.jarvisSpeechRate,
          voiceHints: ['Google UK English Female', 'Samantha', 'female'],
          onStart: () => setIsSpeaking(true),
          onEnd: () => setIsSpeaking(false),
        });
      }

      if (delegatedAgent) {
        await executeDelegation(delegatedAgent.name, text, { source: 'brain-console' }, lang, true);
      }
    },
    [
      agents,
      appendMessage,
      connectionStatus,
      executeDelegation,
      runAgentAssembly,
      settings,
      speakerIdentity,
      triggerSecurityRejection,
    ]
  );

  // Free Fallback Mode SpeechRecognition (bn-BD / en-US / hi-IN)
  const handleToggleDictation = () => {
    if (isDictating) {
      recognitionRef.current?.stop?.();
      setIsDictating(false);
      return;
    }

    const SpeechRecognitionCtor =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognitionCtor) {
      void speakWithExcuseFallback(
        'browser SpeechRecognition is unavailable here, so type in the Brain console box!',
        activeLanguage,
        'Mic Fallback'
      );
      return;
    }

    handleInterrupt();
    const recognition = new SpeechRecognitionCtor();
    recognition.lang = activeLanguage === 'bn' ? 'bn-BD' : activeLanguage === 'hi' ? 'hi-IN' : 'en-US';
    recognition.interimResults = true;
    recognition.continuous = false;

    recognition.onstart = () => setIsDictating(true);
    recognition.onresult = (event: any) => {
      let interim = '';
      let finalChunk = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const res = event.results[i];
        if (res.isFinal) finalChunk += res[0].transcript;
        else interim += res[0].transcript;
      }
      setLiveUserDraft(interim);
      if (finalChunk.trim()) {
        setLiveUserDraft('');
        void handleSendMessage(finalChunk.trim());
      }
    };
    recognition.onerror = () => {
      setIsDictating(false);
      setLiveUserDraft('');
    };
    recognition.onend = () => {
      setIsDictating(false);
      setLiveUserDraft('');
    };

    recognitionRef.current = recognition;
    recognition.start();
  };

  const handleSaveSettings = (next: AppSettings) => {
    setSettings(next);
    saveSettings(next);
    liveSessionRef.current?.setSensitivity(next.bargeInSensitivity);
    setConnectionError(null);
    if (next.localOnlyMode && connectionStatus === 'connected') {
      handleDisconnectLive();
    }
    if (modalMode === 'init' && !hasCompletedFaceOnboarding()) {
      setShowFaceOnboarding(true);
    }
  };

  const handleToggleLocalOnly = () => {
    setSettings((prev) => {
      const next = { ...prev, localOnlyMode: !prev.localOnlyMode };
      saveSettings(next);
      if (next.localOnlyMode && connectionStatus === 'connected') {
        handleDisconnectLive();
      }
      return next;
    });
  };

  const handleBossMoodDetected = useCallback((nextMood: BossMood) => {
    setBossMood((prev) => {
      if (prev === nextMood) return prev;
      if (nextMood === 'tired' || nextMood === 'sleepy') setMood('Affectionate');
      else if (nextMood === 'stressed' || nextMood === 'angry') setMood('Pouting');
      else if (nextMood === 'happy') setMood('Playful');
      else if (nextMood === 'distracted') setMood('Jealous');
      return nextMood;
    });
  }, []);

  const handleVideoFrame = useCallback((base64Jpeg: string) => {
    liveSessionRef.current?.sendVideoFrame(base64Jpeg);
  }, []);

  const handleDeleteFaceData = useCallback(() => {
    void deleteFaceAngles();
    setFaceCaptures([]);
    setVoiceSample(null);
    appendMessage({
      speaker: 'system',
      speakerName: 'Memory Sync',
      text: 'Boss, IndexedDB থেকে সব ফেস ডেটা মুছে ফেলা হয়েছে। চাইলে Settings বা Memory থেকে আবার ১০টি ছবি তুলতে পারবে।',
      language: activeLanguage,
    });
  }, [activeLanguage, appendMessage]);

  const handleFaceOnboardingComplete = (
    captures: FaceAngleCapture[],
    sample: VoiceSampleRecord | null,
    syncMessage: string
  ) => {
    setFaceCaptures(captures);
    setVoiceSample(sample);
    markFaceOnboardingDone();
    setShowFaceOnboarding(false);
    void saveFaceAngles(captures, sample);
    appendMessage({
      speaker: 'system',
      speakerName: 'Memory Sync',
      text: `${captures.length}/10 angles saved. ${syncMessage}`,
      language: activeLanguage,
    });
  };

  const handleAddNote = (title: string, content: string) => {
    const item: MemoryNote = {
      id: createId('note'),
      title,
      content,
      updatedAt: new Date().toISOString(),
      dhakaDate: getDhakaDateKey(),
    };
    setNotes((prev) => {
      const next = [item, ...prev];
      void saveMemoryNotes(next);
      return next;
    });
  };

  const handleDeleteNote = (id: string) => {
    setNotes((prev) => {
      const next = prev.filter((n) => n.id !== id);
      void saveMemoryNotes(next);
      return next;
    });
  };

  const handleAddProject = (name: string, summary: string) => {
    const item: MemoryProject = {
      id: createId('proj'),
      name,
      summary,
      status: 'Active',
      updatedAt: new Date().toISOString(),
      dhakaDate: getDhakaDateKey(),
    };
    setProjects((prev) => {
      const next = [item, ...prev];
      void saveMemoryProjects(next);
      return next;
    });
  };

  const handleDeleteProject = (id: string) => {
    setProjects((prev) => {
      const next = prev.filter((p) => p.id !== id);
      void saveMemoryProjects(next);
      return next;
    });
  };

  const handleUpdateVoiceTuning = (
    agentId: string,
    patch: Partial<{ pitch: number; rate: number; preferredVoiceURI: string }>
  ) => {
    setVoiceTuning((prev) => {
      const target = agents.find((a) => a.id === agentId);
      const current = prev[agentId] ?? {
        pitch: target?.voiceProfile.pitch ?? 1,
        rate: target?.voiceProfile.rate ?? 1,
        preferredVoiceURI: target?.voiceProfile.preferredVoiceURI,
      };
      const next: VoiceTuningMap = {
        ...prev,
        [agentId]: {
          ...current,
          ...patch,
        },
      };
      void saveVoiceTuning(next);
      return next;
    });
  };

  const handleResetVoiceTuning = (agentId: string) => {
    setVoiceTuning((prev) => {
      const next = { ...prev };
      delete next[agentId];
      void saveVoiceTuning(next);
      return next;
    });
  };

  const handleTestVoice = useCallback((agent: AgentConfig) => {
    cancelAllSpeech();
    setActiveSpeakingAgentId(agent.id);
    const vp = getEffectiveVoiceProfile(agent, voiceTuning);
    const rawSample =
      activeLanguage === 'bn'
        ? agent.readyLine.bn
        : activeLanguage === 'hi'
          ? agent.readyLine.hiMix
          : agent.readyLine.enMix;
    const sample = enforceAgentBossRule(rawSample, true);
    void speakText({
      text: sample,
      lang: activeLanguage,
      pitch: vp.pitch,
      rate: vp.rate,
      voiceHints: vp.voiceHints,
      preferredVoiceURI: vp.preferredVoiceURI,
      onStart: () => setIsSpeaking(true),
      onEnd: () => {
        setIsSpeaking(false);
        setActiveSpeakingAgentId((prev) => (prev === agent.id ? null : prev));
      },
    });
  }, [activeLanguage, voiceTuning]);

  const handlePrevAgent = useCallback(() => {
    if (!agents.length) return;
    const idx = activeSpeakingAgentId
      ? agents.findIndex((a) => a.id === activeSpeakingAgentId)
      : 0;
    const prevIdx = (idx - 1 + agents.length) % agents.length;
    setActiveSpeakingAgentId(agents[prevIdx].id);
  }, [activeSpeakingAgentId, agents]);

  const handleNextAgent = useCallback(() => {
    if (!agents.length) return;
    const idx = activeSpeakingAgentId
      ? agents.findIndex((a) => a.id === activeSpeakingAgentId)
      : -1;
    const nextIdx = (idx + 1) % agents.length;
    setActiveSpeakingAgentId(agents[nextIdx].id);
  }, [activeSpeakingAgentId, agents]);

  // Global SPACE push-to-talk + instant barge-in interruption
  useEffect(() => {
    const isEditable = (el: EventTarget | null) => {
      if (!(el instanceof HTMLElement)) return false;
      const tag = el.tagName.toLowerCase();
      return tag === 'input' || tag === 'textarea' || tag === 'select' || el.isContentEditable;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.repeat || modalMode || showFaceOnboarding || searchOpen) return;
      if (isEditable(e.target)) return;
      e.preventDefault();
      handleInterrupt();
      setPushToTalkActive(true);
      if (stateRef.current.connectionStatus === 'connected') {
        setIsMuted(false);
        liveSessionRef.current?.setMuted(false);
      } else if (!recognitionRef.current) {
        pttStartedDictationRef.current = true;
        handleToggleDictation();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      setPushToTalkActive(false);
      if (pttStartedDictationRef.current) {
        pttStartedDictationRef.current = false;
        recognitionRef.current?.stop?.();
        setIsDictating(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  });

  const handleQuickDelegate = (agent: AgentConfig, task: string) => {
    setSidebarView('assembly');
    setShowClassicConsole(false);
    setShowClassicAssembly(false);
    void executeDelegation(agent.name, task, { source: 'agents-tab' }, activeLanguage, true);
  };

  const handleToggleStrict = () => {
    setSettings((prev) => {
      const next = { ...prev, bossLockStrict: !prev.bossLockStrict };
      saveSettings(next);
      return next;
    });
  };

  const handleChangeSpeaker = (identity: SpeakerIdentity) => {
    setSpeakerIdentity(identity);
    if (identity === 'Unfamiliar Caller' && settings.bossLockStrict) {
      void triggerSecurityRejection(activeLanguage, 'Unfamiliar Caller');
    } else if (identity === 'KM Rafi Chowdhury') {
      setMood('Affectionate');
    }
  };

  const assemblyReadyCount = agents.filter((a) => agentStatuses[a.id] === 'ready').length;

  const activeTopNav: TopNavId =
    sidebarView === 'dashboard'
      ? 'overview'
      : sidebarView === 'assembly'
        ? 'assembly'
        : sidebarView === 'voice'
          ? 'voice'
          : sidebarView === 'memory'
            ? 'memory'
            : sidebarView === 'tasks' || sidebarView === 'integrations'
              ? 'automation'
              : 'overview';

  const navigateSidebar = (id: SidebarNavId) => {
    setSidebarView(id);
    setShowClassicConsole(false);
    setShowClassicAssembly(false);
    if (id === 'voice') setActiveTab('agents');
    else if (id === 'security' || id === 'logs') setActiveTab('boss');
    else if (id === 'tasks' || id === 'integrations') setActiveTab('delegations');
    else if (id === 'assembly') setActiveTab('assembly');
    else setActiveTab('console');
    setMobileMenuOpen(false);
  };

  const navigateTop = (id: TopNavId) => {
    if (id === 'settings') {
      setModalMode('settings');
      return;
    }
    if (id === 'overview') navigateSidebar('dashboard');
    else if (id === 'assembly') navigateSidebar('assembly');
    else if (id === 'voice') navigateSidebar('voice');
    else if (id === 'memory') navigateSidebar('memory');
    else if (id === 'automation') navigateSidebar('integrations');
  };

  const filteredSearchAgents = agents.filter((a) =>
    `${a.name} ${a.specialty} ${a.cadence}`.toLowerCase().includes(searchQuery.trim().toLowerCase())
  );
  const filteredSearchNotes = notes.filter((n) =>
    `${n.title} ${n.content}`.toLowerCase().includes(searchQuery.trim().toLowerCase())
  );

  return (
    <div className="min-h-screen bg-[#05070D] text-[#EAF2FA] flex flex-col">
      {/* Top Bar matching exact reference image */}
      <header className="sticky top-0 z-30 h-16 px-3 sm:px-5 border-b border-[#00E5FF]/15 bg-[#060911]/95 backdrop-blur-xl flex items-center justify-between gap-3">
        {/* Left: Glowing Hexagon Logo + J.A.R.V.E.S */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open navigation"
            className="lg:hidden p-1.5 rounded-lg text-[#9BB0CB] hover:text-white hover:bg-white/5 cursor-pointer"
          >
            <Menu className="w-5 h-5" />
          </button>

          <div className="relative w-9 h-9 flex items-center justify-center shrink-0">
            <svg viewBox="0 0 40 40" className="w-9 h-9 drop-shadow-[0_0_10px_rgba(0,229,255,0.65)]">
              <defs>
                <linearGradient id="hexLogoGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#00E5FF" />
                  <stop offset="50%" stopColor="#8B5CF6" />
                  <stop offset="100%" stopColor="#00E5FF" />
                </linearGradient>
              </defs>
              <polygon
                points="20,2 36,11 36,29 20,38 4,29 4,11"
                fill="rgba(10,16,32,0.85)"
                stroke="url(#hexLogoGrad)"
                strokeWidth="1.8"
              />
              <polygon
                points="20,8 30,14 30,26 20,32 10,26 10,14"
                fill="rgba(139,92,246,0.18)"
                stroke="#00E5FF"
                strokeWidth="0.9"
                strokeOpacity="0.65"
              />
              <circle cx="20" cy="20" r="3.4" fill="#00E5FF" />
            </svg>
          </div>

          <div className="leading-none">
            <div className="font-display text-sm sm:text-base font-semibold tracking-[0.28em] text-white whitespace-nowrap">
              J.A.R.V.E.S
            </div>
            <div className="hidden sm:block text-[8px] font-mono tracking-[0.16em] text-[#7C8FAC] mt-1 whitespace-nowrap">
              JUST A RATHER VERY INTELLIGENT SYSTEM
            </div>
          </div>
        </div>

        {/* Center Navigation Menu */}
        <nav className="hidden xl:flex items-center gap-1">
          {TOP_NAV_ITEMS.map(({ id, label }) => {
            const isActive = activeTopNav === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => navigateTop(id)}
                className={`relative px-3.5 py-2 rounded-lg text-[11px] font-medium tracking-[0.12em] uppercase transition-all cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'text-[#00E5FF] bg-[#00E5FF]/10 shadow-[0_0_18px_rgba(0,229,255,0.22)]'
                    : 'text-[#9BB0CB] hover:text-white hover:bg-white/[0.04]'
                }`}
              >
                {label}
                {isActive && (
                  <span className="absolute left-3 right-3 bottom-0.5 h-[2px] rounded-full bg-gradient-to-r from-[#00E5FF] to-[#8B5CF6] shadow-[0_0_8px_rgba(0,229,255,0.8)]" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Right Status Pill, 48kHz Voice, Search, Bell, Boss Profile */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <div className="hidden md:flex flex-col items-end leading-tight pr-1">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-mono tracking-[0.14em] text-[#22D39C]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#22D39C] shadow-[0_0_8px_#22D39C]" />
              ALL SYSTEMS ONLINE
            </span>
            <span className="text-[9px] font-mono tracking-[0.12em] text-[#7C8FAC] mt-0.5">
              48kHz • NEURAL VOICE
            </span>
          </div>

          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            title="Search agents, notes, or commands"
            className="w-8 h-8 rounded-full jarvis-glass flex items-center justify-center text-[#9BB0CB] hover:text-[#00E5FF] cursor-pointer"
          >
            <Search className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => navigateSidebar('security')}
            title="Security & Boss Lock Alerts"
            className="relative w-8 h-8 rounded-full jarvis-glass flex items-center justify-center text-[#9BB0CB] hover:text-[#00E5FF] cursor-pointer"
          >
            <Bell className="w-3.5 h-3.5" />
            {securityEvents.length > 0 && (
              <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-[#EF5A6F]" />
            )}
          </button>

          <button
            type="button"
            onClick={() => navigateSidebar('security')}
            className="flex items-center gap-2 pl-1 pr-2 py-1 rounded-full jarvis-glass hover:border-[#00E5FF]/40 cursor-pointer"
          >
            <img
              src={CREST_IMAGE_URL}
              alt="Boss Profile"
              referrerPolicy="no-referrer"
              className="w-7 h-7 rounded-full object-cover border border-[#00E5FF]/50"
            />
            <div className="hidden sm:block text-left leading-tight">
              <div className="text-[10px] font-display font-semibold tracking-wider text-white">
                BOSS
              </div>
              <div className="text-[9px] text-[#7C8FAC]">Primary User</div>
            </div>
          </button>
        </div>
      </header>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/75" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative z-10 w-64 bg-[#080C16] border-r border-[#00E5FF]/20 flex flex-col h-full">
            <div className="px-4 h-16 flex items-center justify-between border-b border-white/10">
              <span className="font-display text-sm font-semibold tracking-[0.22em] text-white">
                J.A.R.V.E.S
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation"
                className="p-1.5 text-[#9BB0CB] hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {SIDEBAR_NAV_ITEMS.map(({ id, label, icon: Icon }) => {
                const isActive = sidebarView === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => navigateSidebar(id)}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-medium cursor-pointer ${
                      isActive
                        ? 'bg-[#00E5FF]/15 text-[#00E5FF] shadow-[0_0_16px_rgba(0,229,255,0.18)]'
                        : 'text-[#9BB0CB] hover:text-white hover:bg-white/[0.04]'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {label}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setShowFaceOnboarding(true);
                }}
                className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-medium text-[#9BB0CB] hover:text-white cursor-pointer"
              >
                <Camera className="w-4 h-4" />
                10-Angle Capture ({faceCaptures.length}/10)
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setModalMode('settings');
                }}
                className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-medium text-[#9BB0CB] hover:text-white cursor-pointer"
              >
                <Settings className="w-4 h-4" />
                Settings
              </button>
            </nav>
          </aside>
        </div>
      )}

      {/* Main App Shell: Left Slim Sidebar + Main View Stage */}
      <div className="flex-1 flex min-h-0">
        {/* Desktop Left Sidebar matching exact requested menu + Core Status + Voice Model */}
        <aside className="hidden lg:flex flex-col justify-between w-56 shrink-0 border-r border-[#00E5FF]/12 bg-[#060912]/90 backdrop-blur-lg px-3 py-4">
          <div className="space-y-1">
            {SIDEBAR_NAV_ITEMS.map(({ id, label, icon: Icon }) => {
              const isActive = sidebarView === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => navigateSidebar(id)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-medium transition-all cursor-pointer ${
                    isActive
                      ? 'bg-gradient-to-r from-[#00E5FF]/20 to-[#8B5CF6]/15 text-[#00E5FF] border border-[#00E5FF]/35 shadow-[0_0_20px_rgba(0,229,255,0.2)]'
                      : 'text-[#9BB0CB] border border-transparent hover:text-white hover:bg-white/[0.04]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{label}</span>
                </button>
              );
            })}

            <div className="pt-3 mt-3 border-t border-white/10 space-y-1.5">
              <button
                type="button"
                onClick={handleToggleLocalOnly}
                className={`w-full flex items-center justify-between px-3 py-1.5 rounded-lg text-[11px] font-medium cursor-pointer border ${
                  settings.localOnlyMode
                    ? 'border-[#22D39C]/40 bg-[#22D39C]/10 text-[#22D39C]'
                    : 'border-white/10 text-[#9BB0CB] hover:text-white'
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  {settings.localOnlyMode ? 'Local-Only' : 'Hybrid Live'}
                </span>
                <span className="text-[9px] font-mono">UTC+6</span>
              </button>
              <button
                type="button"
                onClick={() => setShowFaceOnboarding(true)}
                className="w-full flex items-center justify-between px-3 py-1.5 rounded-lg text-[11px] text-[#9BB0CB] hover:text-[#00E5FF] border border-white/10 cursor-pointer"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Camera className="w-3.5 h-3.5" />
                  Face ID Angles
                </span>
                <span className="font-mono-tab text-[#00E5FF]">{faceCaptures.length}/10</span>
              </button>
            </div>
          </div>

          <div className="space-y-3 pt-4">
            {/* CORE STATUS panel */}
            <div className="jarvis-glass rounded-xl p-3 space-y-2">
              <div className="flex items-center justify-between text-[10px] font-mono tracking-[0.16em] text-[#7C8FAC]">
                <span>CORE STATUS</span>
                <span className="text-[#22D39C]">●</span>
              </div>
              <div className="space-y-1.5 text-[11px]">
                <div>
                  <div className="flex justify-between text-[#9BB0CB] mb-0.5">
                    <span>CPU</span>
                    <span className="font-mono-tab text-[#00E5FF]">23%</span>
                  </div>
                  <div className="h-1 rounded-full bg-white/10 overflow-hidden">
                    <div className="h-full w-[23%] rounded-full bg-gradient-to-r from-[#00E5FF] to-[#3B82F6]" />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between text-[#9BB0CB] mb-0.5">
                    <span>Memory</span>
                    <span className="font-mono-tab text-[#00E5FF]">41%</span>
                  </div>
                  <div className="h-1 rounded-full bg-white/10 overflow-hidden">
                    <div className="h-full w-[41%] rounded-full bg-gradient-to-r from-[#00E5FF] to-[#8B5CF6]" />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between text-[#9BB0CB] mb-0.5">
                    <span>Neural Net</span>
                    <span className="font-mono-tab text-[#00E5FF]">98%</span>
                  </div>
                  <div className="h-1 rounded-full bg-white/10 overflow-hidden">
                    <div className="h-full w-[98%] rounded-full bg-gradient-to-r from-[#00E5FF] to-[#8B5CF6]" />
                  </div>
                </div>
              </div>
            </div>

            {/* VOICE MODEL panel */}
            <div className="jarvis-glass rounded-xl p-3 space-y-1">
              <div className="text-[10px] font-mono tracking-[0.16em] text-[#7C8FAC]">
                VOICE MODEL
              </div>
              <div className="text-xs font-medium text-white truncate">
                J.A.R.V.E.S · {settings.jarvisLiveVoice}
              </div>
              <div className="flex items-center justify-between text-[10px] font-mono text-[#7C8FAC]">
                <span>Latency 42 ms</span>
                <span className="text-[#A855F7]">{mood}</span>
              </div>
            </div>
          </div>
        </aside>

        {/* Main Workspace Stage */}
        <main className="flex-1 min-w-0 flex flex-col pb-16 lg:pb-0">
          {(sidebarView === 'dashboard' || sidebarView === 'assembly') && !showClassicConsole && !showClassicAssembly && (
            <div className="relative flex-1 flex flex-col">
              <OrbitalStageView
                agents={agents}
                agentStatuses={agentStatuses}
                activeSpeakingAgentId={activeSpeakingAgentId}
                isAssembling={isAssembling}
                isSpeaking={isSpeaking}
                isMuted={isMuted}
                isDictating={isDictating}
                pushToTalkActive={pushToTalkActive}
                bargeInActive={bargeInActive}
                connectionStatus={connectionStatus}
                connectionError={connectionError}
                freeFallbackActive={freeFallbackActive}
                localOnlyMode={settings.localOnlyMode}
                multimodalMoodEnabled={settings.multimodalMoodEnabled}
                inputLevel={inputLevel}
                outputLevel={outputLevel}
                jarvisMood={mood}
                bossMood={bossMood}
                activeLanguage={activeLanguage}
                speakerIdentity={speakerIdentity}
                bossLockStrict={settings.bossLockStrict}
                dhakaClock={dhakaClock}
                messages={messages}
                liveUserDraft={liveUserDraft}
                liveModelDraft={liveModelDraft}
                jarvisVoiceName={settings.jarvisLiveVoice}
                orbImageUrl={ORB_IMAGE_URL}
                onConnect={() => void handleConnectLive()}
                onDisconnect={handleDisconnectLive}
                onToggleMute={handleToggleMute}
                onInterrupt={handleInterrupt}
                onToggleDictation={handleToggleDictation}
                onStartAssembly={() => void runAgentAssembly('manual-button', activeLanguage)}
                onStopAssembly={stopAssembly}
                onSendMessage={(text) => void handleSendMessage(text)}
                onSelectAgentSpeak={handleTestVoice}
                onPrevAgent={handlePrevAgent}
                onNextAgent={handleNextAgent}
                onOpenVoiceLab={() => navigateSidebar('voice')}
                onOpenSettings={() => setModalMode('settings')}
                onToggleLocalOnly={handleToggleLocalOnly}
                onBossMoodDetected={handleBossMoodDetected}
                onVideoFrame={handleVideoFrame}
              />
              {/* Subtle toggle links to classic sequential Assembly log & Brain Console */}
              <div className="flex flex-wrap items-center justify-center gap-3 px-4 py-2 bg-[#05070D]/90 border-t border-white/5 text-[11px] font-mono text-[#7C8FAC]">
                <button
                  type="button"
                  onClick={() => setShowClassicConsole(true)}
                  className="hover:text-[#00E5FF] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Waves className="w-3.5 h-3.5" />
                  Classic Brain Console
                </button>
                <span>·</span>
                <button
                  type="button"
                  onClick={() => setShowClassicAssembly(true)}
                  className="hover:text-[#00E5FF] inline-flex items-center gap-1 cursor-pointer"
                >
                  <ListChecks className="w-3.5 h-3.5" />
                  Sequential Assembly Log ({assemblyReadyCount}/11)
                </button>
                <span>·</span>
                <button
                  type="button"
                  onClick={() => navigateSidebar('memory')}
                  className="hover:text-[#00E5FF] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Users className="w-3.5 h-3.5" />
                  Memory & Hands Workspace
                </button>
              </div>
            </div>
          )}

          {(sidebarView === 'dashboard' || sidebarView === 'assembly') && showClassicConsole && (
            <div className="p-3 sm:p-5 max-w-[1440px] w-full mx-auto space-y-3">
              <button
                type="button"
                onClick={() => setShowClassicConsole(false)}
                className="inline-flex items-center gap-1.5 text-xs text-[#00E5FF] hover:underline cursor-pointer"
              >
                ← Back to Orbital Agent Assembly
              </button>
              <ConsoleView
                connectionStatus={connectionStatus}
                connectionError={connectionError}
                freeFallbackActive={freeFallbackActive}
                localOnlyMode={settings.localOnlyMode}
                multimodalMoodEnabled={settings.multimodalMoodEnabled}
                isMuted={isMuted}
                isSpeaking={isSpeaking}
                isAssembling={isAssembling}
                assemblySpeakerName={currentSpeakerName}
                assemblyReadyCount={assemblyReadyCount}
                bargeInActive={bargeInActive}
                isDictating={isDictating}
                inputLevel={inputLevel}
                outputLevel={outputLevel}
                mood={mood}
                bossMood={bossMood}
                activeLanguage={activeLanguage}
                speakerIdentity={speakerIdentity}
                bossLockStrict={settings.bossLockStrict}
                dhakaClock={dhakaClock}
                messages={messages}
                liveUserDraft={liveUserDraft}
                liveModelDraft={liveModelDraft}
                orbImageUrl={ORB_IMAGE_URL}
                onConnect={() => void handleConnectLive()}
                onDisconnect={handleDisconnectLive}
                onToggleMute={handleToggleMute}
                onInterrupt={handleInterrupt}
                onStartAssembly={() => void runAgentAssembly('manual-button', activeLanguage)}
                onStopAssembly={stopAssembly}
                onSendMessage={(text) => void handleSendMessage(text)}
                onToggleDictation={handleToggleDictation}
                onChangeSpeaker={handleChangeSpeaker}
                onToggleLocalOnly={handleToggleLocalOnly}
                onBossMoodDetected={handleBossMoodDetected}
                onVideoFrame={handleVideoFrame}
              />
            </div>
          )}

          {(sidebarView === 'dashboard' || sidebarView === 'assembly') && showClassicAssembly && (
            <div className="p-3 sm:p-5 max-w-[1360px] w-full mx-auto space-y-3">
              <button
                type="button"
                onClick={() => setShowClassicAssembly(false)}
                className="inline-flex items-center gap-1.5 text-xs text-[#00E5FF] hover:underline cursor-pointer"
              >
                ← Back to Orbital Agent Assembly
              </button>
              <AssemblyView
                agents={agents}
                agentStatuses={agentStatuses}
                isAssembling={isAssembling}
                currentSpeakerName={currentSpeakerName}
                lastAssemblyDate={lastAssemblyDate}
                assemblyHistory={assemblyHistory}
                activeLanguage={activeLanguage}
                introLine={getAssemblyIntroLine(activeLanguage)}
                onStartAssembly={() => void runAgentAssembly('manual-button', activeLanguage)}
                onStopAssembly={stopAssembly}
              />
            </div>
          )}

          {sidebarView === 'voice' && (
            <div className="p-3 sm:p-5 max-w-[1360px] w-full mx-auto">
              <AgentsView
                agents={agents}
                agentStatuses={agentStatuses}
                browserVoices={browserVoices}
                voiceTuning={voiceTuning}
                activeLanguage={activeLanguage}
                onUpdateVoiceTuning={handleUpdateVoiceTuning}
                onResetVoiceTuning={handleResetVoiceTuning}
                onTestVoice={handleTestVoice}
                onQuickDelegate={handleQuickDelegate}
              />
            </div>
          )}

          {sidebarView === 'memory' && (
            <div className="p-3 sm:p-5 max-w-[1360px] w-full mx-auto">
              <MemoryLeftSidebar
                bossConfig={bossConfig}
                faceCaptures={faceCaptures}
                voiceSample={voiceSample}
                agents={agents}
                agentStatuses={agentStatuses}
                notes={notes}
                projects={projects}
                isAssembling={isAssembling}
                onOpenFaceOnboarding={() => setShowFaceOnboarding(true)}
                onStartAssembly={() => void runAgentAssembly('manual-button', activeLanguage)}
                onTestVoice={handleTestVoice}
                onAddNote={handleAddNote}
                onDeleteNote={handleDeleteNote}
                onAddProject={handleAddProject}
                onDeleteProject={handleDeleteProject}
                onInspectAgentsTab={() => navigateSidebar('voice')}
              />
            </div>
          )}

          {(sidebarView === 'tasks' || sidebarView === 'integrations') && (
            <div className="p-3 sm:p-5 max-w-[1440px] w-full mx-auto grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_360px] gap-4 items-start">
              <DelegationsView
                agents={agents}
                delegations={delegations}
                localBridgeUrl={settings.localBridgeUrl}
                onManualDelegate={(agent, task) =>
                  void executeDelegation(agent.name, task, { source: 'delegations-tab' }, detectLanguage(task), true)
                }
              />
              <HandsRightSidebar
                agents={agents}
                executions={handExecutions}
                localBridgeUrl={settings.localBridgeUrl}
                onExecuteHand={(category, commandOrDraft, platform) =>
                  void handleExecuteHand(category, commandOrDraft, platform)
                }
                onConfirmExecution={(id) => void handleConfirmHandExecution(id)}
                onCancelExecution={handleCancelHandExecution}
              />
            </div>
          )}

          {(sidebarView === 'security' || sidebarView === 'logs') && (
            <div className="p-3 sm:p-5 max-w-[1360px] w-full mx-auto">
              <BossLockView
                bossConfig={bossConfig}
                mirroredAt={mirroredAt}
                bossLockStrict={settings.bossLockStrict}
                speakerIdentity={speakerIdentity}
                securityEvents={securityEvents}
                crestImageUrl={CREST_IMAGE_URL}
                onToggleStrict={handleToggleStrict}
                onChangeSpeaker={handleChangeSpeaker}
                onSimulateIntruder={() => void triggerSecurityRejection(activeLanguage, 'Unfamiliar Voice / Face')}
              />
            </div>
          )}
        </main>
      </div>

      {/* Mobile Bottom Tab Navigation */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-15 bg-[#060912]/95 backdrop-blur-xl border-t border-[#00E5FF]/15 flex items-center justify-around px-2">
        {MOBILE_BOTTOM_TABS.map(({ id, label, icon: Icon }) => {
          const isActive = sidebarView === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => navigateSidebar(id)}
              className={`flex flex-col items-center gap-0.5 px-2.5 py-1.5 rounded-lg text-[10px] font-medium cursor-pointer ${
                isActive ? 'text-[#00E5FF]' : 'text-[#7C8FAC]'
              }`}
            >
              <Icon className="w-4 h-4" />
              {label}
            </button>
          );
        })}
      </nav>

      {/* Quick Search Modal */}
      {searchOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center pt-20 px-4 bg-black/75 backdrop-blur-sm">
          <div className="w-full max-w-lg jarvis-glass-glow rounded-2xl overflow-hidden">
            <div className="flex items-center gap-2.5 px-4 py-3 border-b border-white/10">
              <Search className="w-4 h-4 text-[#00E5FF]" />
              <input
                autoFocus
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search 11 agents, memory notes, or type a command..."
                className="flex-1 bg-transparent text-sm text-white placeholder:text-[#7C8FAC] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                className="p-1 text-[#7C8FAC] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-72 overflow-y-auto p-3 space-y-3">
              <div>
                <div className="text-[10px] font-mono tracking-widest text-[#7C8FAC] px-2 mb-1">
                  AGENTS ({filteredSearchAgents.length})
                </div>
                <div className="space-y-1">
                  {filteredSearchAgents.slice(0, 6).map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => {
                        setSearchOpen(false);
                        navigateSidebar('assembly');
                        handleTestVoice(a);
                      }}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-white/[0.06] text-left cursor-pointer"
                    >
                      <span className="text-xs font-medium text-white">{a.name}</span>
                      <span className="text-[11px] text-[#7C8FAC]">{a.specialty}</span>
                    </button>
                  ))}
                </div>
              </div>
              {filteredSearchNotes.length > 0 && (
                <div>
                  <div className="text-[10px] font-mono tracking-widest text-[#7C8FAC] px-2 mb-1">
                    MEMORY NOTES ({filteredSearchNotes.length})
                  </div>
                  <div className="space-y-1">
                    {filteredSearchNotes.slice(0, 4).map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => {
                          setSearchOpen(false);
                          navigateSidebar('memory');
                        }}
                        className="w-full px-3 py-2 rounded-lg hover:bg-white/[0.06] text-left cursor-pointer"
                      >
                        <div className="text-xs font-medium text-white">{n.title}</div>
                        <div className="text-[11px] text-[#7C8FAC] truncate">{n.content}</div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {modalMode && (
        <ApiKeyModal
          mode={modalMode}
          settings={settings}
          orbImageUrl={ORB_IMAGE_URL}
          faceCaptureCount={faceCaptures.length}
          onOpenFaceOnboarding={() => setShowFaceOnboarding(true)}
          onDeleteFaceData={handleDeleteFaceData}
          onSave={handleSaveSettings}
          onClose={() => {
            saveSettings(settings);
            setModalMode(null);
            if (modalMode === 'init' && !hasCompletedFaceOnboarding()) {
              setShowFaceOnboarding(true);
            }
          }}
        />
      )}

      {showFaceOnboarding && !modalMode && (
        <FaceOnboardingModal
          existingCaptures={faceCaptures}
          existingVoiceSample={voiceSample}
          localBridgeUrl={settings.localBridgeUrl}
          localOnlyMode={settings.localOnlyMode}
          onComplete={handleFaceOnboardingComplete}
          onSkip={() => {
            markFaceOnboardingDone();
            setShowFaceOnboarding(false);
          }}
        />
      )}
    </div>
  );
}
