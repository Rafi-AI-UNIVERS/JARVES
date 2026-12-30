import { useState } from 'react';
import {
  Calendar,
  Check,
  FileCode2,
  Globe,
  Mail,
  MessageSquare,
  Send,
  Share2,
  Terminal,
  X,
} from 'lucide-react';
import type { AgentConfig, HandCategory, HandExecution, SocialPlatform } from '../types/jarvis';

interface HandsRightSidebarProps {
  agents: AgentConfig[];
  executions: HandExecution[];
  localBridgeUrl: string;
  onExecuteHand: (
    category: HandCategory,
    commandOrDraft: string,
    platform?: SocialPlatform | string
  ) => void;
  onConfirmExecution: (id: string) => void;
  onCancelExecution: (id: string) => void;
}

const HAND_TABS: Array<{
  category: HandCategory;
  icon: typeof Globe;
  agent: string;
  placeholder: string;
  needsConfirm: boolean;
}> = [
  { category: 'Chrome', icon: Globe, agent: 'Friday', placeholder: 'Open URL or search query...', needsConfirm: false },
  { category: 'Terminal', icon: Terminal, agent: 'Spaido', placeholder: 'VS Code / Python / CMD / PowerShell...', needsConfirm: false },
  { category: 'File', icon: FileCode2, agent: 'Spaido', placeholder: 'File path or folder action...', needsConfirm: false },
  { category: 'Calendar', icon: Calendar, agent: 'Orion', placeholder: 'Schedule item (Asia/Dhaka UTC+6)...', needsConfirm: false },
  { category: 'Message', icon: MessageSquare, agent: 'Vesper', placeholder: 'Draft message (Boss confirms first)...', needsConfirm: true },
  { category: 'Mail', icon: Mail, agent: 'Vesper', placeholder: 'Draft email subject / body...', needsConfirm: true },
  { category: 'Social/Chat', icon: Share2, agent: 'Echo', placeholder: 'Post/reply draft (Boss confirms first)...', needsConfirm: true },
];

const SOCIAL_PLATFORMS: SocialPlatform[] = ['WhatsApp', 'Messenger', 'Facebook', 'Instagram', 'YouTube'];

export function HandsRightSidebar({
  agents,
  executions,
  localBridgeUrl,
  onExecuteHand,
  onConfirmExecution,
  onCancelExecution,
}: HandsRightSidebarProps) {
  const [activeCategory, setActiveCategory] = useState<HandCategory>('Chrome');
  const [platform, setPlatform] = useState<SocialPlatform>('WhatsApp');
  const [inputText, setInputText] = useState('');

  const meta = HAND_TABS.find((t) => t.category === activeCategory) ?? HAND_TABS[0];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputText.trim();
    if (!trimmed) return;
    onExecuteHand(
      activeCategory,
      trimmed,
      activeCategory === 'Social/Chat' ? platform : undefined
    );
    setInputText('');
  };

  return (
    <aside className="flex flex-col rounded-2xl border border-[#00E5FF]/15 bg-[#0E1422] overflow-hidden min-h-[540px] xl:max-h-[calc(100vh-7.5rem)]">
      <div className="px-4 pt-3.5 pb-2.5 border-b border-slate-400/10 space-y-1">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-xs font-semibold text-white tracking-wide uppercase">
            Hands via Agents
          </h2>
          <span className="text-[10px] font-mono text-[#647792] truncate max-w-[130px]">
            {localBridgeUrl.replace(/^https?:\/\//, '')}/execute
          </span>
        </div>
        <p className="text-[11px] text-[#647792]">
          Simulated preview runs safely if the local bridge is offline.
        </p>
      </div>

      {/* Category Switcher */}
      <div className="p-3 border-b border-slate-400/10 space-y-2.5">
        <div className="flex flex-wrap gap-1">
          {HAND_TABS.map(({ category, icon: Icon }) => {
            const active = category === activeCategory;
            return (
              <button
                key={category}
                type="button"
                onClick={() => setActiveCategory(category)}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'border-[#00E5FF]/45 bg-[#00E5FF]/12 text-[#00E5FF]'
                    : 'border-slate-400/10 bg-[#090D16] text-[#98ABC4] hover:text-white'
                }`}
              >
                <Icon className="w-3 h-3" />
                {category}
              </button>
            );
          })}
        </div>

        {activeCategory === 'Social/Chat' && (
          <div className="flex flex-wrap gap-1">
            {SOCIAL_PLATFORMS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPlatform(p)}
                className={`px-2 py-0.5 rounded text-[10px] font-medium cursor-pointer transition-colors ${
                  platform === p
                    ? 'bg-[#F5A623]/20 text-[#F5A623]'
                    : 'text-[#647792] hover:text-[#EAF2FA]'
                }`}
              >
                {p}
              </button>
            ))}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-1.5">
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder={meta.placeholder}
            className="w-full rounded-lg border border-slate-400/15 bg-[#090D16] px-3 py-2 text-xs text-[#EAF2FA] placeholder:text-[#647792] focus:outline-none focus:border-[#00E5FF]/50"
          />
          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg bg-[#00E5FF]/15 border border-[#00E5FF]/35 text-xs font-medium text-[#00E5FF] hover:bg-[#00E5FF]/25 transition-colors cursor-pointer"
          >
            <Send className="w-3 h-3" />
            {meta.needsConfirm
              ? `Draft via ${meta.agent} (Confirm First)`
              : `Route via ${meta.agent}`}
          </button>
        </form>
      </div>

      {/* Execution Logs */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
        {executions.length === 0 ? (
          <div className="py-10 px-4 text-center space-y-1">
            <p className="text-xs text-[#98ABC4]">No hand executions yet.</p>
            <p className="text-[11px] text-[#647792]">
              Pick Chrome, Terminal, File, Calendar, Message, Mail, or Social/Chat above to route through the 11 agents.
            </p>
          </div>
        ) : (
          executions.map((item) => {
            const agent = agents.find((a) => a.id === item.agentId);
            const isPending = item.status === 'awaiting-confirmation';

            return (
              <div
                key={item.id}
                className={`rounded-xl border p-3 space-y-2 ${
                  isPending
                    ? 'border-[#F5A623]/45 bg-[#F5A623]/[0.05]'
                    : item.status === 'executed-live'
                      ? 'border-[#44B78B]/30 bg-[#090D16]'
                      : item.status === 'cancelled'
                        ? 'border-slate-400/10 bg-[#090D16]/60 opacity-70'
                        : 'border-slate-400/15 bg-[#090D16]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: agent?.accent ?? '#00E5FF' }}
                      aria-hidden="true"
                    />
                    <span className="font-medium text-white truncate">
                      {item.category}
                      {item.platform ? ` · ${item.platform}` : ''}
                    </span>
                  </div>
                  <span
                    className={`font-mono text-[10px] shrink-0 ${
                      isPending
                        ? 'text-[#F5A623]'
                        : item.status === 'executed-live'
                          ? 'text-[#44B78B]'
                          : item.status === 'cancelled'
                            ? 'text-[#647792]'
                            : 'text-[#00E5FF]'
                    }`}
                  >
                    {isPending
                      ? 'CONFIRM'
                      : item.status === 'executed-live'
                        ? 'LIVE'
                        : item.status === 'cancelled'
                          ? 'CANCELLED'
                          : 'PREVIEW'}
                  </span>
                </div>

                <div className="text-xs text-[#EAF2FA] break-words">
                  {item.commandOrDraft}
                </div>

                <div className="text-[11px] text-[#98ABC4] leading-snug">
                  {item.agentName}: {item.resultSummary}
                </div>

                <div className="text-[10px] font-mono-tab text-[#647792]">
                  {item.dhakaTimestamp}
                </div>

                {isPending && (
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onConfirmExecution(item.id)}
                      className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-md bg-[#44B78B] text-[#090D16] text-[11px] font-semibold hover:bg-[#58CE9F] cursor-pointer"
                    >
                      <Check className="w-3 h-3" />
                      Confirm Boss Send
                    </button>
                    <button
                      type="button"
                      onClick={() => onCancelExecution(item.id)}
                      className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-400/20 text-[11px] text-[#98ABC4] hover:text-white cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}
