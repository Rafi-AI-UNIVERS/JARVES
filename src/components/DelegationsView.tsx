import { useState } from 'react';
import { Send } from 'lucide-react';
import type { AgentConfig, DelegationRecord } from '../types/jarvis';

interface DelegationsViewProps {
  agents: AgentConfig[];
  delegations: DelegationRecord[];
  localBridgeUrl: string;
  onManualDelegate: (agent: AgentConfig, task: string) => void;
}

export function DelegationsView({
  agents,
  delegations,
  localBridgeUrl,
  onManualDelegate,
}: DelegationsViewProps) {
  const [selectedAgentId, setSelectedAgentId] = useState(agents[0]?.id ?? 'alexa');
  const [taskInput, setTaskInput] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = taskInput.trim();
    if (!trimmed) return;
    const agent = agents.find((a) => a.id === selectedAgentId) ?? agents[0];
    onManualDelegate(agent, trimmed);
    setTaskInput('');
  };

  return (
    <div className="space-y-6 animate-fade-up">
      <div className="border-b border-slate-400/10 pb-5">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
          Delegation Queue
        </h2>
        <p className="text-sm text-[#98A4B8] mt-1">
          J.A.R.V.E.S has zero direct hands. Every operational request flows through{' '}
          <span className="font-mono text-[#E8ECF2]">delegate_to_agent(agent_name, task, payload)</span>{' '}
          toward <span className="font-mono text-[#E8ECF2]">{localBridgeUrl}</span> or Pip&apos;s fallback router.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-slate-400/15 bg-[#0E1219] p-4 flex flex-col sm:flex-row gap-3"
      >
        <select
          aria-label="Target agent"
          value={selectedAgentId}
          onChange={(e) => setSelectedAgentId(e.target.value)}
          className="rounded-lg border border-slate-400/15 bg-[#07090D] px-3 py-2 text-xs text-[#E8ECF2] focus:outline-none focus:border-[#F5A623]/60 sm:w-44"
        >
          {agents.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name} ({a.specialty})
            </option>
          ))}
        </select>

        <input
          type="text"
          value={taskInput}
          onChange={(e) => setTaskInput(e.target.value)}
          placeholder="Describe a task to delegate (English, Bengali, or Hindi)..."
          className="flex-1 rounded-lg border border-slate-400/15 bg-[#07090D] px-3.5 py-2 text-sm text-[#E8ECF2] placeholder:text-[#647287] focus:outline-none focus:border-[#F5A623]/60"
        />

        <button
          type="submit"
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#F5A623] text-[#07090D] text-xs font-semibold hover:bg-[#FFB84D] transition-colors cursor-pointer whitespace-nowrap"
        >
          <Send className="w-3.5 h-3.5" />
          Dispatch
        </button>
      </form>

      <div className="rounded-xl border border-slate-400/15 bg-[#0E1219] overflow-hidden">
        {delegations.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm text-[#E8ECF2]">No delegations recorded yet.</p>
            <p className="text-xs text-[#647287] mt-1">
              Ask J.A.R.V.E.S to debug code, check DNS, draft an email, or schedule something in Asia/Dhaka.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-400/10">
            {delegations.map((record) => {
              const agent = agents.find((a) => a.id === record.agentId);
              return (
                <div key={record.id} className="p-5 space-y-2.5 hover:bg-white/[0.015]">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span
                        className="inline-block w-2 h-2 rounded-full"
                        style={{ backgroundColor: agent?.accent ?? '#F5A623' }}
                        aria-hidden="true"
                      />
                      <span className="font-display font-semibold text-sm text-white">
                        {record.agentName}
                      </span>
                      <span aria-hidden="true" className="text-[#647287]">·</span>
                      <span className="font-mono text-[#98A4B8]">
                        {record.routeTarget}
                      </span>
                      <span aria-hidden="true" className="text-[#647287]">·</span>
                      <span
                        className={
                          record.status === 'completed'
                            ? 'text-[#44B78B]'
                            : record.status === 'fallback'
                              ? 'text-[#E8B968]'
                              : 'text-[#F5A623]'
                        }
                      >
                        {record.status}
                      </span>
                    </div>
                    <span className="font-mono-tab text-[#647287]">{record.dhakaTimestamp}</span>
                  </div>

                  <p className="text-sm text-[#E8ECF2]">{record.task}</p>
                  <p className="text-xs text-[#98A4B8] leading-relaxed">{record.responseText}</p>

                  <pre className="rounded-lg bg-[#07090D] border border-slate-400/10 px-3 py-2 text-[11px] font-mono text-[#98A4B8] overflow-x-auto">
                    {JSON.stringify(
                      {
                        fn: 'delegate_to_agent',
                        agent_name: record.agentName,
                        language: record.language,
                        payload: record.payload,
                      },
                      null,
                      2
                    )}
                  </pre>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
