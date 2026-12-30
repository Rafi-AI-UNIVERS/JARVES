import { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, RotateCcw, Search, Send, Volume2 } from 'lucide-react';
import type { AgentConfig, AgentStatus, LanguageCode, VoiceTuningMap } from '../types/jarvis';
import { PIP_EXCUSES } from '../services/memoryDb';
import { getEffectiveVoiceProfile } from '../services/voiceEngine';

interface AgentsViewProps {
  agents: AgentConfig[];
  agentStatuses: Record<string, AgentStatus>;
  browserVoices: SpeechSynthesisVoice[];
  voiceTuning: VoiceTuningMap;
  activeLanguage: LanguageCode;
  onUpdateVoiceTuning: (agentId: string, patch: Partial<{ pitch: number; rate: number; preferredVoiceURI: string }>) => void;
  onResetVoiceTuning: (agentId: string) => void;
  onTestVoice: (agent: AgentConfig) => void;
  onQuickDelegate: (agent: AgentConfig, task: string) => void;
}

export function AgentsView({
  agents,
  agentStatuses,
  browserVoices,
  voiceTuning,
  activeLanguage,
  onUpdateVoiceTuning,
  onResetVoiceTuning,
  onTestVoice,
  onQuickDelegate,
}: AgentsViewProps) {
  const [search, setSearch] = useState('');
  const [genderFilter, setGenderFilter] = useState<'all' | 'Female' | 'Male'>('all');
  const [expandedTuningId, setExpandedTuningId] = useState<string | null>(agents[0]?.id ?? null);
  const [showExcuses, setShowExcuses] = useState(false);

  const filteredAgents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return agents.filter((agent) => {
      if (genderFilter !== 'all' && agent.gender !== genderFilter) return false;
      if (!q) return true;
      return (
        agent.name.toLowerCase().includes(q) ||
        agent.specialty.toLowerCase().includes(q) ||
        agent.domains.some((d) => d.toLowerCase().includes(q))
      );
    });
  }, [agents, search, genderFilter]);

  const statusLabel = (s: AgentStatus) => {
    if (s === 'reporting') return 'Reporting';
    if (s === 'ready') return 'Ready';
    if (s === 'executing') return 'Handling task';
    return 'Standing by';
  };

  return (
    <div className="space-y-6 animate-fade-up">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-400/10 pb-5">
        <div>
          <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
            11-Agent Roster & Voice Tuning
          </h2>
          <p className="text-sm text-[#98A4B8] mt-1">
            Loaded from <span className="font-mono text-[#E8ECF2]">memory/skills/agents.json</span>. All 11 agents address you strictly as <span className="text-[#00E5FF] font-medium">&ldquo;Boss&rdquo;</span> with distinct pitch, rate, and voice profiles.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#647287] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search agent or skill..."
              className="rounded-lg border border-slate-400/15 bg-[#0E1219] pl-8 pr-3 py-1.5 text-xs text-[#E8ECF2] placeholder:text-[#647287] focus:outline-none focus:border-[#F5A623]/50 w-48"
            />
          </div>

          <div className="flex items-center p-0.5 rounded-lg border border-slate-400/15 bg-[#0E1219]">
            {(['all', 'Female', 'Male'] as const).map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setGenderFilter(option)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  genderFilter === option
                    ? 'bg-[#F5A623] text-[#07090D]'
                    : 'text-[#98A4B8] hover:text-white'
                }`}
              >
                {option === 'all' ? 'All (11)' : option}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filteredAgents.map((agent, index) => {
          const state = agentStatuses[agent.id] ?? 'idle';
          const effective = getEffectiveVoiceProfile(agent, voiceTuning);
          const isOpen = expandedTuningId === agent.id;
          const hasCustom = Boolean(voiceTuning[agent.id]);
          const orderNum = String(agents.findIndex((a) => a.id === agent.id) + 1).padStart(2, '0');

          return (
            <article
              key={agent.id}
              className="rounded-xl border border-slate-400/15 bg-[#0E1219] p-5 flex flex-col justify-between gap-4 transition-colors hover:border-slate-400/25"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs text-[#98A4B8] font-mono-tab">
                      <span>{orderNum}</span>
                      <span aria-hidden="true">·</span>
                      <span>{agent.age}, {agent.gender}</span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          state === 'ready'
                            ? 'text-[#44B78B]'
                            : state === 'reporting' || state === 'executing'
                              ? 'text-[#F5A623]'
                              : 'text-[#98A4B8]'
                        }
                      >
                        {statusLabel(state)}
                      </span>
                    </div>
                    <h3 className="font-display text-lg font-semibold text-white mt-1 flex items-center gap-2">
                      <span
                        className="inline-block w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: agent.accent }}
                        aria-hidden="true"
                      />
                      {agent.name}
                    </h3>
                    <p className="text-sm text-[#E8ECF2] mt-0.5">{agent.specialty}</p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onTestVoice(agent)}
                    title={`Test ${agent.name}'s voice`}
                    className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-400/20 text-xs font-medium text-[#E8ECF2] hover:border-[#F5A623]/50 hover:text-[#F5A623] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    Test
                  </button>
                </div>

                <p className="text-xs text-[#98A4B8] mt-3 leading-relaxed">
                  {agent.domains.join(' · ')}
                </p>

                <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#647287]">
                  <span>Cadence: {agent.cadence}</span>
                  <span aria-hidden="true">·</span>
                  <span>Live voice: <span className="font-mono text-[#98A4B8]">{agent.liveVoice}</span></span>
                </div>

                <p className="mt-3 text-xs text-[#C7D0DE] italic leading-relaxed border-t border-slate-400/10 pt-3">
                  &ldquo;
                  {activeLanguage === 'bn'
                    ? agent.readyLine.bn
                    : activeLanguage === 'hi'
                      ? agent.readyLine.hiMix
                      : agent.readyLine.enMix}
                  &rdquo;
                </p>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-400/10">
                  <button
                    type="button"
                    onClick={() => setExpandedTuningId(isOpen ? null : agent.id)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#98A4B8] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {isOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    Voice tuning ({effective.pitch.toFixed(2)} / {effective.rate.toFixed(2)}x)
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      onQuickDelegate(
                        agent,
                        `Check status and assist with ${agent.domains[0] ?? agent.specialty}`
                      )
                    }
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#F5A623] hover:text-[#FFC25C] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Send className="w-3 h-3" />
                    Delegate
                  </button>
                </div>

                {isOpen && (
                  <div className="space-y-3 pt-2 border-t border-slate-400/10 animate-fade-up">
                    <div>
                      <label htmlFor={`voice-${agent.id}`} className="block text-xs text-[#98A4B8] mb-1">
                        Preferred Browser Voice
                      </label>
                      <select
                        id={`voice-${agent.id}`}
                        value={effective.preferredVoiceURI ?? ''}
                        onChange={(e) => onUpdateVoiceTuning(agent.id, { preferredVoiceURI: e.target.value })}
                        className="w-full rounded-lg border border-slate-400/15 bg-[#07090D] px-2.5 py-1.5 text-xs text-[#E8ECF2] focus:outline-none focus:border-[#F5A623]/50"
                      >
                        <option value="">Auto-match ({agent.voiceProfile.preferredVoiceHints[0] ?? 'default'})</option>
                        {browserVoices.map((voice) => (
                          <option key={`${voice.voiceURI}-${index}`} value={voice.voiceURI}>
                            {voice.name} ({voice.lang})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <div className="flex items-center justify-between text-xs mb-1">
                          <span className="text-[#98A4B8]">Pitch</span>
                          <span className="font-mono-tab text-[#E8ECF2]">{effective.pitch.toFixed(2)}</span>
                        </div>
                        <input
                          type="range"
                          min="0.5"
                          max="1.8"
                          step="0.02"
                          value={effective.pitch}
                          onChange={(e) => onUpdateVoiceTuning(agent.id, { pitch: Number(e.target.value) })}
                          className="w-full accent-[#F5A623]"
                        />
                      </div>
                      <div>
                        <div className="flex items-center justify-between text-xs mb-1">
                          <span className="text-[#98A4B8]">Rate</span>
                          <span className="font-mono-tab text-[#E8ECF2]">{effective.rate.toFixed(2)}x</span>
                        </div>
                        <input
                          type="range"
                          min="0.7"
                          max="1.5"
                          step="0.02"
                          value={effective.rate}
                          onChange={(e) => onUpdateVoiceTuning(agent.id, { rate: Number(e.target.value) })}
                          className="w-full accent-[#F5A623]"
                        />
                      </div>
                    </div>

                    {hasCustom && (
                      <button
                        type="button"
                        onClick={() => onResetVoiceTuning(agent.id)}
                        className="inline-flex items-center gap-1 text-xs text-[#98A4B8] hover:text-white transition-colors cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Reset to default profile
                      </button>
                    )}
                  </div>
                )}

                {agent.id === 'pip' && (
                  <div className="pt-2 border-t border-slate-400/10">
                    <button
                      type="button"
                      onClick={() => setShowExcuses((prev) => !prev)}
                      className="text-xs font-medium text-[#E8B968] hover:text-[#FFD285] transition-colors cursor-pointer"
                    >
                      {showExcuses ? 'Hide' : 'Inspect'} Pip&apos;s 30-Excuse Fallback Router
                    </button>
                    {showExcuses && (
                      <ol className="mt-2.5 max-h-48 overflow-y-auto space-y-1.5 pr-1 text-xs text-[#98A4B8]">
                        {PIP_EXCUSES.map((excuse, idx) => (
                          <li key={idx} className="flex gap-2">
                            <span className="font-mono-tab text-[#647287] shrink-0">
                              {String(idx + 1).padStart(2, '0')}.
                            </span>
                            <span>{excuse}</span>
                          </li>
                        ))}
                      </ol>
                    )}
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
