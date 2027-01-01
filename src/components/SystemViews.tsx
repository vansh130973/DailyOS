import { useState, type FormEvent } from 'react';
import { Play } from 'lucide-react';
import type { UserProfile, WorkspaceSnapshot } from '../types';
import { formatShortDate } from '../utils/dailyos';

/* ===================== AUTOMATIONS ===================== */
interface AutomationsProps {
  workspace: WorkspaceSnapshot;
  onToggle: (id: number, enabled: boolean) => Promise<void>;
  onTestRun: (id: number) => Promise<void>;
  onUpdateSchedule: (id: number, triggerSchedule: string) => Promise<boolean>;
}

function parseDailySchedule(value: string): { time: string; timezone: string } | null {
  const match = /^Daily at (\d{2}:\d{2})(?:\s+(.+))?$/i.exec(value);
  if (!match) return null;
  return { time: match[1], timezone: match[2] ?? '' };
}

export function AutomationsView({ workspace, onToggle, onTestRun, onUpdateSchedule }: AutomationsProps) {
  const [draftTimes, setDraftTimes] = useState<Record<number, string>>({});
  const [savingScheduleId, setSavingScheduleId] = useState<number | null>(null);
  const visibleAutomations = workspace.automations.filter((automation) => automation.name !== 'Pending approval notification');
  const visibleAutomationRuns = workspace.automationRuns.filter((run) => run.status !== 'waiting_approval');

  const handleSaveSchedule = async (id: number, currentSchedule: string) => {
    const parsed = parseDailySchedule(currentSchedule);
    const time = draftTimes[id] ?? parsed?.time;
    if (!parsed || !time) return;

    setSavingScheduleId(id);
    try {
      const schedule = `Daily at ${time}${parsed.timezone ? ` ${parsed.timezone}` : ''}`;
      const saved = await onUpdateSchedule(id, schedule);
      if (saved) {
        setDraftTimes((previous) => {
          const next = { ...previous };
          delete next[id];
          return next;
        });
      }
    } finally {
      setSavingScheduleId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-[#18181B]">Automations</h1>
        <p className="mt-1 text-sm text-[#52525B]">
          Rule definitions, editable daily run times, and preview history. Scheduled workers are not connected in this build.
        </p>
      </div>

      <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-xl px-4 py-3 text-xs text-[#92400E]">
        Daily times and enabled state save as configuration. No scheduled worker runs them yet, and Preview run does not execute the automation.
      </div>

      <div className="bg-white border border-[#E5E7EB] rounded-xl divide-y divide-[#E5E7EB]">
        {visibleAutomations.length === 0 ? (
          <div className="px-5 py-8 text-center text-sm text-[#71717A]">No automation definitions yet. Built-in templates and the scheduler are planned next.</div>
        ) : visibleAutomations.map((auto) => {
          const dailySchedule = parseDailySchedule(auto.triggerSchedule);
          const time = draftTimes[auto.id] ?? dailySchedule?.time ?? '';
          return (
            <div key={auto.id} className="px-5 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-[#18181B]">{auto.name}</div>
                <div className="text-xs text-[#71717A] mt-0.5">
                  {auto.triggerSchedule} · {auto.destination}
                  {' · '}
                  <span className={auto.enabled ? 'text-[#15803D]' : 'text-[#71717A]'}>{auto.lastStatus}</span>
                </div>
                <p className="mt-1 text-xs text-[#52525B]">{auto.actionSummary}</p>
                {dailySchedule && (
                  <div className="mt-3 flex flex-wrap items-end gap-2">
                    <div>
                      <label htmlFor={`automation-time-${auto.id}`} className="block text-[11px] text-[#71717A] mb-1">
                        Daily time{dailySchedule.timezone ? ` (${dailySchedule.timezone})` : ''}
                      </label>
                      <input
                        id={`automation-time-${auto.id}`}
                        type="time"
                        value={time}
                        onChange={(event) => setDraftTimes((previous) => ({ ...previous, [auto.id]: event.target.value }))}
                        className="px-2.5 py-1.5 text-xs font-mono bg-[#F6F7F9] border border-[#E5E7EB] rounded-md"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleSaveSchedule(auto.id, auto.triggerSchedule)}
                      disabled={savingScheduleId === auto.id || time === dailySchedule.time}
                      className="px-3 py-1.5 text-xs font-medium text-[#18181B] bg-white border border-[#E5E7EB] hover:bg-[#F4F4F5] disabled:opacity-50 rounded-md cursor-pointer"
                    >
                      {savingScheduleId === auto.id ? 'Saving…' : 'Save time'}
                    </button>
                  </div>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void onTestRun(auto.id)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#18181B] bg-[#F6F7F9] hover:bg-[#E5E7EB] border border-[#E5E7EB] rounded-md cursor-pointer"
                >
                  <Play className="w-3 h-3" />
                  Preview run
                </button>
                <button
                  type="button"
                  onClick={() => void onToggle(auto.id, !auto.enabled)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                    auto.enabled
                      ? 'bg-[#0F766E] text-white hover:bg-[#115E59]'
                      : 'bg-white border border-[#E5E7EB] text-[#52525B] hover:text-[#18181B]'
                  }`}
                >
                  {auto.enabled ? 'Enabled' : 'Paused'}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <section className="bg-white border border-[#E5E7EB] rounded-xl">
        <div className="px-5 py-4 border-b border-[#E5E7EB] font-display text-sm font-semibold text-[#18181B]">
          Recent execution history
        </div>
        <ul className="divide-y divide-[#E5E7EB]">
          {visibleAutomationRuns.length === 0 ? (
            <li className="px-5 py-8 text-center text-sm text-[#71717A]">No automation previews or execution records yet.</li>
          ) : visibleAutomationRuns.map((run) => (
            <li key={run.id} className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div>
                <span className="font-medium text-[#18181B]">{run.summary}</span>
                <span className="ml-2 font-mono text-[#71717A]">{run.runKey}</span>
              </div>
              <div className={`font-medium shrink-0 ${run.status === 'completed' ? 'text-[#15803D]' : run.status === 'skipped' ? 'text-[#71717A]' : 'text-[#B91C1C]'}`}>
                {run.status.replace('_', ' ')} · {formatShortDate(run.executedAt.slice(0, 10))}
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

/* ===================== SETTINGS ===================== */
interface SettingsProps {
  workspace: WorkspaceSnapshot;
  onUpdateProfile: (patch: Partial<UserProfile>) => Promise<boolean>;
}

export function SettingsView({ workspace, onUpdateProfile }: SettingsProps) {
  const [displayName, setDisplayName] = useState(workspace.profile.displayName);
  const [timezone, setTimezone] = useState(workspace.profile.timezone);
  const [currency, setCurrency] = useState(workspace.profile.currency);
  const [budget, setBudget] = useState(workspace.profile.monthlyBudgetNumeric);
  const [morningBriefTime, setMorningBriefTime] = useState(workspace.profile.morningBriefTime);
  const [eveningReviewTime, setEveningReviewTime] = useState(workspace.profile.eveningReviewTime);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    await onUpdateProfile({
      displayName: displayName.trim() || workspace.profile.displayName,
      timezone,
      currency,
      monthlyBudgetNumeric: budget,
      morningBriefTime,
      eveningReviewTime,
    });
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(workspace, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dailyos-export.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-[#18181B]">Settings</h1>
        <p className="mt-1 text-sm text-[#52525B]">Locale, currency, briefing schedule, and privacy exports.</p>
      </div>

      <form onSubmit={handleSave} className="bg-white border border-[#E5E7EB] rounded-xl p-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="set-name" className="block text-xs text-[#52525B] mb-1">Display name</label>
            <input id="set-name" type="text" value={displayName} onChange={(e) => setDisplayName(e.target.value)} className="w-full px-3 py-2 text-sm bg-[#F6F7F9] border border-[#E5E7EB] rounded-lg" />
          </div>
          <div>
            <label htmlFor="set-tz" className="block text-xs text-[#52525B] mb-1">Timezone</label>
            <select id="set-tz" value={timezone} onChange={(e) => setTimezone(e.target.value)} className="w-full px-3 py-2 text-sm bg-[#F6F7F9] border border-[#E5E7EB] rounded-lg">
              <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
              <option value="UTC">UTC</option>
              <option value="America/Los_Angeles">America/Los_Angeles</option>
              <option value="America/New_York">America/New_York</option>
              <option value="Europe/London">Europe/London</option>
            </select>
          </div>
          <div>
            <label htmlFor="set-currency" className="block text-xs text-[#52525B] mb-1">Currency</label>
            <select id="set-currency" value={currency} onChange={(e) => setCurrency(e.target.value)} className="w-full px-3 py-2 text-sm bg-[#F6F7F9] border border-[#E5E7EB] rounded-lg">
              <option value="INR">INR (₹)</option>
              <option value="USD">USD ($)</option>
              <option value="EUR">EUR (€)</option>
              <option value="GBP">GBP (£)</option>
            </select>
          </div>
          <div>
            <label htmlFor="set-budget" className="block text-xs text-[#52525B] mb-1">Monthly budget</label>
            <input id="set-budget" type="text" value={budget} onChange={(e) => setBudget(e.target.value)} className="w-full px-3 py-2 text-sm font-mono bg-[#F6F7F9] border border-[#E5E7EB] rounded-lg" />
          </div>
          <div>
            <label htmlFor="set-morning" className="block text-xs text-[#52525B] mb-1">Morning briefing</label>
            <input id="set-morning" type="time" value={morningBriefTime} onChange={(e) => setMorningBriefTime(e.target.value)} className="w-full px-3 py-2 text-sm font-mono bg-[#F6F7F9] border border-[#E5E7EB] rounded-lg" />
          </div>
          <div>
            <label htmlFor="set-evening" className="block text-xs text-[#52525B] mb-1">Evening review</label>
            <input id="set-evening" type="time" value={eveningReviewTime} onChange={(e) => setEveningReviewTime(e.target.value)} className="w-full px-3 py-2 text-sm font-mono bg-[#F6F7F9] border border-[#E5E7EB] rounded-lg" />
          </div>
        </div>
        <div className="pt-3 border-t border-[#E5E7EB] flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleExportJson}
            className="px-3.5 py-2 text-xs font-medium text-[#52525B] hover:text-[#18181B] border border-[#E5E7EB] rounded-lg cursor-pointer"
          >
            Export workspace JSON
          </button>
          <button
            type="submit"
            className="px-4 py-2 text-sm font-medium text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg cursor-pointer"
          >
            Save preferences
          </button>
        </div>
      </form>

      <section className="bg-white border border-[#E5E7EB] rounded-xl">
        <div className="px-5 py-4 border-b border-[#E5E7EB] font-display text-sm font-semibold">Recent activity log</div>
        <ul className="divide-y divide-[#E5E7EB] max-h-64 overflow-y-auto">
          {workspace.auditLogs.map((log) => (
            <li key={log.id} className="px-5 py-2.5 flex items-center justify-between gap-4 text-xs">
              <span className="text-[#18181B]">{log.summary}</span>
              <span className="font-mono text-[#71717A] shrink-0">{log.action}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
