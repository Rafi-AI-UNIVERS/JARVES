import { useState } from 'react';
import {
  Camera,
  FolderGit2,
  NotebookPen,
  Play,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
  Volume2,
} from 'lucide-react';
import type {
  AgentConfig,
  AgentStatus,
  BossConfig,
  FaceAngleCapture,
  MemoryNote,
  MemoryProject,
  VoiceSampleRecord,
} from '../types/jarvis';

interface MemoryLeftSidebarProps {
  bossConfig: BossConfig;
  faceCaptures: FaceAngleCapture[];
  voiceSample: VoiceSampleRecord | null;
  agents: AgentConfig[];
  agentStatuses: Record<string, AgentStatus>;
  notes: MemoryNote[];
  projects: MemoryProject[];
  isAssembling: boolean;
  onOpenFaceOnboarding: () => void;
  onStartAssembly: () => void;
  onTestVoice: (agent: AgentConfig) => void;
  onAddNote: (title: string, content: string) => void;
  onDeleteNote: (id: string) => void;
  onAddProject: (name: string, summary: string) => void;
  onDeleteProject: (id: string) => void;
  onInspectAgentsTab: () => void;
}

type MemorySubTab = 'context' | 'projects' | 'notes' | 'skills';

export function MemoryLeftSidebar({
  bossConfig,
  faceCaptures,
  voiceSample,
  agents,
  agentStatuses,
  notes,
  projects,
  isAssembling,
  onOpenFaceOnboarding,
  onStartAssembly,
  onTestVoice,
  onAddNote,
  onDeleteNote,
  onAddProject,
  onDeleteProject,
  onInspectAgentsTab,
}: MemoryLeftSidebarProps) {
  const [subTab, setSubTab] = useState<MemorySubTab>('context');
  const [noteTitle, setNoteTitle] = useState('');
  const [noteBody, setNoteBody] = useState('');
  const [projName, setProjName] = useState('');
  const [projSummary, setProjSummary] = useState('');

  const handleSaveNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteTitle.trim() && !noteBody.trim()) return;
    onAddNote(noteTitle.trim() || 'Untitled Note', noteBody.trim());
    setNoteTitle('');
    setNoteBody('');
  };

  const handleSaveProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!projName.trim()) return;
    onAddProject(projName.trim(), projSummary.trim() || 'Active workspace project');
    setProjName('');
    setProjSummary('');
  };

  return (
    <aside className="flex flex-col rounded-2xl border border-[#00E5FF]/15 bg-[#0E1422] overflow-hidden min-h-[540px] xl:max-h-[calc(100vh-7.5rem)]">
      {/* Memory Explorer Header */}
      <div className="px-4 pt-3.5 pb-2.5 border-b border-slate-400/10 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-xs font-semibold text-white tracking-wide uppercase">
            Memory & 11 Agents
          </h2>
          <span className="text-[10px] font-mono-tab text-[#00E5FF]">
            {faceCaptures.length}/10 angles
          </span>
        </div>

        <div className="grid grid-cols-4 gap-1 p-0.5 rounded-lg bg-[#090D16] border border-slate-400/10">
          {([
            { id: 'context', label: 'Context' },
            { id: 'projects', label: 'Projects' },
            { id: 'notes', label: 'Notes' },
            { id: 'skills', label: 'Skills' },
          ] as const).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`py-1 rounded text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                subTab === tab.id
                  ? 'bg-[#00E5FF]/18 text-[#00E5FF]'
                  : 'text-[#647792] hover:text-[#EAF2FA]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Memory Folder Content */}
      <div className="p-3.5 border-b border-slate-400/10 max-h-[265px] overflow-y-auto space-y-3">
        {subTab === 'context' && (
          <div className="space-y-2.5">
            <div className="text-[11px] font-mono text-[#647792] flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#44B78B]" />
              memory/context/boss.json
            </div>
            <div className="rounded-lg bg-[#090D16] border border-slate-400/10 px-3 py-2 text-xs space-y-0.5">
              <div className="text-white font-medium">{bossConfig.soleBoss}</div>
              <div className="text-[11px] text-[#647792] font-mono-tab">
                {bossConfig.timezone} · Immutable Lock
              </div>
              {voiceSample && (
                <div className="text-[11px] text-[#44B78B]">
                  Voice sample stored ({voiceSample.durationSec}s)
                </div>
              )}
            </div>

            <div className="flex items-center justify-between text-[11px]">
              <span className="font-mono text-[#647792]">memory/context/face_angles/</span>
              <button
                type="button"
                onClick={onOpenFaceOnboarding}
                className="inline-flex items-center gap-1 text-[#00E5FF] hover:text-[#7BF3FF] cursor-pointer whitespace-nowrap"
              >
                <Camera className="w-3 h-3" />
                {faceCaptures.length >= 10 ? 'Recapture' : 'Capture'}
              </button>
            </div>

            {faceCaptures.length === 0 ? (
              <p className="text-[11px] text-[#647792] bg-[#090D16] rounded-lg border border-dashed border-slate-400/15 p-2.5 text-center">
                No face angles saved yet. Capture 10 angles to lock visual recognition.
              </p>
            ) : (
              <div className="grid grid-cols-5 gap-1.5">
                {faceCaptures.slice(0, 10).map((shot) => (
                  <div
                    key={shot.key}
                    title={`${shot.index}. ${shot.label}`}
                    className="aspect-square rounded overflow-hidden border border-[#00E5FF]/20 bg-[#090D16]"
                  >
                    <img
                      src={shot.dataUrl}
                      alt={shot.label}
                      className="w-full h-full object-cover scale-x-[-1]"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {subTab === 'projects' && (
          <div className="space-y-2.5">
            <div className="text-[11px] font-mono text-[#647792] flex items-center gap-1.5">
              <FolderGit2 className="w-3.5 h-3.5 text-[#00E5FF]" />
              memory/projects/
            </div>
            <form onSubmit={handleSaveProject} className="space-y-1.5">
              <input
                type="text"
                value={projName}
                onChange={(e) => setProjName(e.target.value)}
                placeholder="New project name..."
                className="w-full rounded-md border border-slate-400/15 bg-[#090D16] px-2.5 py-1.5 text-xs text-[#EAF2FA] placeholder:text-[#647792] focus:outline-none focus:border-[#00E5FF]/50"
              />
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={projSummary}
                  onChange={(e) => setProjSummary(e.target.value)}
                  placeholder="Brief focus..."
                  className="flex-1 rounded-md border border-slate-400/15 bg-[#090D16] px-2.5 py-1.5 text-xs text-[#EAF2FA] placeholder:text-[#647792] focus:outline-none focus:border-[#00E5FF]/50"
                />
                <button
                  type="submit"
                  className="px-2.5 py-1.5 rounded-md bg-[#00E5FF]/15 text-[#00E5FF] hover:bg-[#00E5FF]/25 cursor-pointer"
                  aria-label="Add project"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </form>

            {projects.length === 0 ? (
              <p className="text-[11px] text-[#647792]">No projects stored yet.</p>
            ) : (
              <ul className="space-y-1.5">
                {projects.map((p) => (
                  <li
                    key={p.id}
                    className="rounded-md bg-[#090D16] border border-slate-400/10 px-2.5 py-2 flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-white truncate">{p.name}</div>
                      <div className="text-[11px] text-[#98ABC4] truncate">{p.summary}</div>
                      <div className="text-[10px] font-mono-tab text-[#647792]">{p.dhakaDate}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteProject(p.id)}
                      className="text-[#647792] hover:text-[#E25C5C] cursor-pointer shrink-0"
                      aria-label={`Delete ${p.name}`}
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {subTab === 'notes' && (
          <div className="space-y-2.5">
            <div className="text-[11px] font-mono text-[#647792] flex items-center gap-1.5">
              <NotebookPen className="w-3.5 h-3.5 text-[#F5A623]" />
              memory/notes/
            </div>
            <form onSubmit={handleSaveNote} className="space-y-1.5">
              <input
                type="text"
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                placeholder="Note title..."
                className="w-full rounded-md border border-slate-400/15 bg-[#090D16] px-2.5 py-1.5 text-xs text-[#EAF2FA] placeholder:text-[#647792] focus:outline-none focus:border-[#00E5FF]/50"
              />
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={noteBody}
                  onChange={(e) => setNoteBody(e.target.value)}
                  placeholder="Quick note for Lyra..."
                  className="flex-1 rounded-md border border-slate-400/15 bg-[#090D16] px-2.5 py-1.5 text-xs text-[#EAF2FA] placeholder:text-[#647792] focus:outline-none focus:border-[#00E5FF]/50"
                />
                <button
                  type="submit"
                  className="px-2.5 py-1.5 rounded-md bg-[#00E5FF]/15 text-[#00E5FF] hover:bg-[#00E5FF]/25 cursor-pointer"
                  aria-label="Add note"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </form>

            {notes.length === 0 ? (
              <p className="text-[11px] text-[#647792]">No notes saved yet.</p>
            ) : (
              <ul className="space-y-1.5">
                {notes.map((n) => (
                  <li
                    key={n.id}
                    className="rounded-md bg-[#090D16] border border-slate-400/10 px-2.5 py-2 flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-white truncate">{n.title}</div>
                      <div className="text-[11px] text-[#98ABC4] line-clamp-2">{n.content}</div>
                      <div className="text-[10px] font-mono-tab text-[#647792]">{n.dhakaDate}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteNote(n.id)}
                      className="text-[#647792] hover:text-[#E25C5C] cursor-pointer shrink-0"
                      aria-label={`Delete ${n.title}`}
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {subTab === 'skills' && (
          <div className="space-y-2">
            <div className="text-[11px] font-mono text-[#647792] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#00E5FF]" />
              memory/skills/agents.json
            </div>
            <p className="text-[11px] text-[#98ABC4] leading-relaxed">
              11 distinct specialist profiles + 30 Bengali non-repeating excuses indexed in IndexedDB.
            </p>
            <button
              type="button"
              onClick={onInspectAgentsTab}
              className="w-full py-1.5 rounded-md border border-[#00E5FF]/30 text-xs text-[#00E5FF] hover:bg-[#00E5FF]/10 transition-colors cursor-pointer"
            >
              Open Full Voice Tuning Panel
            </button>
          </div>
        )}
      </div>

      {/* 11-Agent Roster + Assemble Trigger */}
      <div className="flex-1 flex flex-col min-h-0">
        <div className="px-4 py-2.5 flex items-center justify-between gap-2 border-b border-slate-400/10">
          <span className="text-[11px] font-medium text-[#98ABC4] flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5" />
            Roster (11)
          </span>
          <button
            type="button"
            onClick={onStartAssembly}
            disabled={isAssembling}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#00E5FF]/15 text-[#00E5FF] text-[11px] font-medium hover:bg-[#00E5FF]/25 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <Play className="w-2.5 h-2.5 fill-current" />
            {isAssembling ? 'Assembling...' : 'Assemble'}
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-2.5 py-2 space-y-1">
          {agents.map((agent) => {
            const state = agentStatuses[agent.id] ?? 'idle';
            return (
              <div
                key={agent.id}
                className={`group flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg transition-colors ${
                  state === 'reporting' || state === 'executing'
                    ? 'bg-[#00E5FF]/10 border border-[#00E5FF]/30'
                    : 'hover:bg-white/[0.03] border border-transparent'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-1.5 h-1.5 rounded-full shrink-0"
                    style={{ backgroundColor: agent.accent }}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-[#EAF2FA] truncate">
                      {agent.name}{' '}
                      <span className="text-[10px] text-[#647792] font-normal">({agent.age})</span>
                    </div>
                    <div className="text-[10px] text-[#647792] truncate">{agent.specialty}</div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span
                    className={`text-[10px] font-mono ${
                      state === 'ready'
                        ? 'text-[#44B78B]'
                        : state === 'reporting' || state === 'executing'
                          ? 'text-[#00E5FF]'
                          : 'text-[#647792]'
                    }`}
                  >
                    {state === 'ready' ? 'RDY' : state === 'reporting' ? 'SPK' : state === 'executing' ? 'RUN' : 'IDL'}
                  </span>
                  <button
                    type="button"
                    onClick={() => onTestVoice(agent)}
                    aria-label={`Test ${agent.name} voice`}
                    className="p-1 text-[#647792] hover:text-[#00E5FF] cursor-pointer"
                  >
                    <Volume2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </aside>
  );
}
