import { useState, type FormEvent } from 'react';
import { Send, Trash2 } from 'lucide-react';
import type { WorkspaceSnapshot } from '../types';
import type { AuthMode } from '../hooks/useDailyOS';

interface AssistantViewProps {
  workspace: WorkspaceSnapshot;
  mode: AuthMode;
  loading: boolean;
  onSend: (prompt: string) => Promise<void>;
  onClearHistory: () => Promise<void>;
}

const SUGGESTIONS = [
  'Summarize my priorities for today',
  'Remind me tomorrow at 9 AM to review the FleetRent API',
  'I spent 250 rupees on lunch',
  'Study PostgreSQL indexing for 45 minutes',
];

export function AssistantView({ workspace, mode, loading, onSend, onClearHistory }: AssistantViewProps) {
  const [prompt, setPrompt] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || loading) return;
    const text = prompt.trim();
    setPrompt('');
    await onSend(text);
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#18181B]">Assistant</h1>
          <p className="mt-1 text-sm text-[#52525B]">
            Natural-language capture and grounded daily summaries backed by allow-listed tools.
            {mode === 'demo' && ' Currently using local command parsing in demo preview.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void onClearHistory()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#52525B] hover:text-[#B91C1C] bg-white border border-[#E5E7EB] rounded-lg cursor-pointer self-start sm:self-auto"
        >
          <Trash2 className="w-3.5 h-3.5" />
          Clear history
        </button>
      </div>

      <div className="bg-white border border-[#E5E7EB] rounded-xl flex flex-col min-h-[480px]">
        <div className="flex-1 p-5 space-y-5 overflow-y-auto max-h-[60vh]">
          {workspace.assistantMessages.length === 0 && (
            <div className="py-12 text-center text-sm text-[#71717A]">
              Ask a question or enter a command below to create tasks, log expenses, or summarize your day.
            </div>
          )}
          {workspace.assistantMessages.map((msg) => (
            <div key={msg.id} className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
              <div className="text-[11px] text-[#71717A] mb-1">
                {msg.role === 'user' ? 'You' : 'DailyOS Assistant'}
                {msg.toolName ? ` · Tool: ${msg.toolName}` : ''}
              </div>
              <div
                className={`max-w-[85%] px-4 py-3 rounded-xl text-sm leading-relaxed ${
                  msg.role === 'user'
                    ? 'bg-[#18181B] text-white'
                    : 'bg-[#F6F7F9] text-[#18181B] border border-[#E5E7EB]'
                }`}
              >
                {msg.content}
              </div>
              {msg.toolArgsJson && (
                <details className="mt-1.5 text-xs text-[#71717A] max-w-[85%]">
                  <summary className="cursor-pointer hover:text-[#18181B]">View validated tool payload</summary>
                  <pre className="mt-1 p-2.5 bg-[#F6F7F9] border border-[#E5E7EB] rounded-lg font-mono text-[11px] overflow-x-auto">
                    {msg.toolArgsJson}
                  </pre>
                </details>
              )}
            </div>
          ))}
          {loading && (
            <div className="text-xs text-[#71717A]">Running validated tool call and preparing response…</div>
          )}
        </div>

        <div className="px-5 py-3 border-t border-[#E5E7EB] flex flex-wrap gap-2">
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setPrompt(s)}
              className="text-xs px-2.5 py-1.5 bg-[#F6F7F9] hover:bg-[#E5E7EB]/60 text-[#52525B] rounded-md transition-colors cursor-pointer"
            >
              {s}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="p-4 border-t border-[#E5E7EB] flex items-center gap-2">
          <label htmlFor="assistant-chat-input" className="sr-only">
            Message DailyOS assistant
          </label>
          <input
            id="assistant-chat-input"
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Type a command, e.g. Remind me tomorrow at 9 AM to review the API"
            className="flex-1 px-3.5 py-2.5 text-sm bg-[#F6F7F9] border border-[#E5E7EB] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]"
          />
          <button
            type="submit"
            disabled={loading || !prompt.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg disabled:opacity-50 cursor-pointer shrink-0"
          >
            <Send className="w-4 h-4" />
            Send
          </button>
        </form>
      </div>
    </div>
  );
}
