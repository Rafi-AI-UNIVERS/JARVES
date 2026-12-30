import { Play, Square, Users } from 'lucide-react';
import type { AgentConfig, AgentStatus, AssemblyHistoryEntry, LanguageCode } from '../types/jarvis';
import { getDhakaDateKey } from '../services/dhakaTime';

interface AssemblyViewProps {
  agents: AgentConfig[];
  agentStatuses: Record<string, AgentStatus>;
  isAssembling: boolean;
  currentSpeakerName: string | null;
  lastAssemblyDate: string | null;
  assemblyHistory: AssemblyHistoryEntry[];
  activeLanguage: LanguageCode;
  introLine: string;
  onStartAssembly: () => void;
  onStopAssembly: () => void;
}

export function AssemblyView({
  agents,
  agentStatuses,
  isAssembling,
  currentSpeakerName,
  lastAssemblyDate,
  assemblyHistory,
  activeLanguage,
  introLine,
  onStartAssembly,
  onStopAssembly,
}: AssemblyViewProps) {
  const todayKey = getDhakaDateKey();
  const readyCount = agents.filter((a) => agentStatuses[a.id] === 'ready').length;
  const progressPct = Math.round((readyCount / Math.max(1, agents.length)) * 100);
  const completedToday = lastAssemblyDate === todayKey;

  return (
    <div className="space-y-6 animate-fade-up">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-400/10 pb-5">
        <div>
          <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
            Daily & On-Demand Agent Assembly
          </h2>
          <p className="text-sm text-[#98A4B8] mt-1">
            Runs once daily per <span className="font-mono text-[#E8ECF2]">Asia/Dhaka</span> date (<span className="font-mono-tab text-[#E8ECF2]">{todayKey}</span>), tracked by <span className="font-mono text-[#E8ECF2]">jarvis_last_assembly_date</span>. Every agent starts with <span className="text-[#00E5FF] font-medium">&ldquo;Boss,&rdquo;</span>.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {isAssembling ? (
            <button
              type="button"
              onClick={onStopAssembly}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#E25C5C] text-white text-xs font-semibold hover:bg-[#EB7373] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              Stop Assembly
            </button>
          ) : (
            <button
              type="button"
              onClick={onStartAssembly}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#F5A623] text-[#07090D] text-xs font-semibold hover:bg-[#FFB84D] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              Assemble Agents
            </button>
          )}
        </div>
      </div>

      {/* Assembly Overview Strip */}
      <div className="rounded-xl border border-slate-400/15 bg-[#0E1219] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#98A4B8]">
              <span>Last run: <span className="font-mono-tab text-[#E8ECF2]">{lastAssemblyDate ?? 'Never'}</span></span>
              <span aria-hidden="true">·</span>
              <span className={completedToday ? 'text-[#44B78B]' : 'text-[#F5A623]'}>
                {completedToday ? 'Daily check-in complete' : 'Pending today'}
              </span>
              {currentSpeakerName && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#F5A623]">Speaking: {currentSpeakerName}</span>
                </>
              )}
            </div>
            <p className="text-sm text-[#E8ECF2] leading-relaxed">
              &ldquo;{introLine}&rdquo;
            </p>
          </div>
          <div className="text-right font-mono-tab shrink-0">
            <div className="text-2xl font-semibold text-white">
              {readyCount} / {agents.length}
            </div>
            <div className="text-xs text-[#98A4B8]">Agents ready</div>
          </div>
        </div>

        <div className="h-1.5 w-full rounded-full bg-slate-400/10 overflow-hidden">
          <div
            className="h-full bg-[#F5A623] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#647287]">
          <span>Voice triggers:</span>
          <span className="text-[#98A4B8]">&ldquo;J.A.R.V.E.S, এজেন্ট অ্যাসেম্বলি শুরু করো&rdquo;</span>
          <span aria-hidden="true">·</span>
          <span className="text-[#98A4B8]">&ldquo;Assemble Agents&rdquo;</span>
          <span aria-hidden="true">·</span>
          <span className="text-[#98A4B8]">&ldquo;agent assembly shuru karo&rdquo;</span>
        </div>
      </div>

      {/* 11 Sequential Agent Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {agents.map((agent, idx) => {
          const status = agentStatuses[agent.id] ?? 'idle';
          const isReporting = status === 'reporting';
          const isReady = status === 'ready';

          return (
            <div
              key={agent.id}
              className={`rounded-xl border p-4 transition-colors ${
                isReporting
                  ? 'border-[#F5A623]/70 bg-[#171C26]'
                  : isReady
                    ? 'border-[#44B78B]/30 bg-[#0E1219]'
                    : 'border-slate-400/15 bg-[#0E1219]'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-xs font-mono-tab">
                <span className="text-[#647287]">
                  {String(idx + 1).padStart(2, '0')} · {agent.age}, {agent.gender}
                </span>
                <span
                  className={
                    isReporting
                      ? 'text-[#F5A623] font-medium'
                      : isReady
                        ? 'text-[#44B78B]'
                        : 'text-[#647287]'
                  }
                >
                  {isReporting ? 'Reporting...' : isReady ? 'Ready' : 'Standing by'}
                </span>
              </div>

              <div className="mt-2 flex items-center gap-2">
                <span
                  className="inline-block w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: agent.accent }}
                  aria-hidden="true"
                />
                <h3 className="font-display text-base font-semibold text-white">{agent.name}</h3>
                <span className="text-xs text-[#647287] truncate">{agent.specialty}</span>
              </div>

              <p className="mt-2 text-xs text-[#98A4B8] leading-relaxed">
                {activeLanguage === 'bn'
                  ? agent.readyLine.bn
                  : activeLanguage === 'hi'
                    ? agent.readyLine.hiMix
                    : agent.readyLine.enMix}
              </p>
            </div>
          );
        })}
      </div>

      {/* Assembly History */}
      <div className="rounded-xl border border-slate-400/15 bg-[#0E1219] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-400/10 flex items-center gap-2">
          <Users className="w-4 h-4 text-[#98A4B8]" />
          <h3 className="font-display text-sm font-semibold text-white">Assembly Log</h3>
        </div>
        {assemblyHistory.length === 0 ? (
          <p className="px-5 py-6 text-xs text-[#647287]">
            No completed assemblies logged yet. Click &ldquo;Assemble Agents&rdquo; above or trigger via voice.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-400/10 text-[#647287]">
                  <th className="px-5 py-2.5 font-medium">Dhaka Date Key</th>
                  <th className="px-5 py-2.5 font-medium">Trigger</th>
                  <th className="px-5 py-2.5 font-medium">Language</th>
                  <th className="px-5 py-2.5 font-medium text-right">Agents</th>
                  <th className="px-5 py-2.5 font-medium text-right">Timestamp (UTC+6)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-400/10 text-[#E8ECF2]">
                {assemblyHistory.map((entry) => (
                  <tr key={entry.id} className="hover:bg-white/[0.02]">
                    <td className="px-5 py-2.5 font-mono-tab">{entry.dateKey}</td>
                    <td className="px-5 py-2.5 text-[#98A4B8]">
                      {entry.trigger === 'auto-daily'
                        ? 'Auto daily'
                        : entry.trigger === 'manual-voice'
                          ? 'Voice trigger'
                          : 'Manual button'}
                    </td>
                    <td className="px-5 py-2.5 uppercase font-mono text-[#98A4B8]">{entry.language}</td>
                    <td className="px-5 py-2.5 text-right font-mono-tab">{entry.completedAgents} / 11</td>
                    <td className="px-5 py-2.5 text-right font-mono-tab text-[#98A4B8]">{entry.dhakaTimestamp}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
