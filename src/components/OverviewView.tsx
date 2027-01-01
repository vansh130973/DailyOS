import { useState, type FormEvent } from 'react';
import { ArrowRight, Check, Plus } from 'lucide-react';
import type { NavTab, Priority, TaskStatus, WorkspaceSnapshot } from '../types';
import {
  calculateHabitStreak,
  formatShortDate,
  summarizeDayMetrics,
} from '../utils/dailyos';

interface OverviewViewProps {
  workspace: WorkspaceSnapshot;
  today: string;
  onNavigate: (tab: NavTab) => void;
  onUpdateTask: (id: number, patch: { status?: TaskStatus }) => Promise<void>;
  onCreateTask: (input: {
    title: string;
    priority: Priority;
    dueDate: string;
    startTime: string | null;
    durationMinutes: number;
    category: string;
  }) => Promise<boolean>;
  onToggleHabit: (habitId: number, date: string, completed: boolean) => Promise<void>;
}

export function OverviewView({
  workspace,
  today,
  onNavigate,
  onUpdateTask,
  onCreateTask,
  onToggleHabit,
}: OverviewViewProps) {
  const [quickTask, setQuickTask] = useState('');

  const metrics = summarizeDayMetrics(workspace.tasks, workspace.habits, workspace.habitEntries, today);

  const todaySchedule = workspace.tasks
    .filter((t) => t.dueDate === today && t.startTime && t.status !== 'cancelled' && t.status !== 'archived')
    .sort((a, b) => (a.startTime ?? '').localeCompare(b.startTime ?? ''));

  const pendingReminders = workspace.reminders.filter((r) => r.status === 'pending' && r.remindDate === today);

  const doneTodaySet = new Set(
    workspace.habitEntries.filter((e) => e.entryDate === today && e.completed).map((e) => e.habitId),
  );

  const handleQuickTask = async (e: FormEvent) => {
    e.preventDefault();
    const title = quickTask.trim();
    if (!title) return;
    const ok = await onCreateTask({
      title,
      priority: 'medium',
      dueDate: today,
      startTime: null,
      durationMinutes: 30,
      category: 'Personal',
    });
    if (ok) setQuickTask('');
  };

  const scheduledHours = Math.floor(metrics.scheduledMinutes / 60);
  const scheduledMins = metrics.scheduledMinutes % 60;

  return (
    <div className="space-y-8">
      {/* Greeting */}
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-[#18181B]">
          Good day, {workspace.profile.displayName.split(' ')[0]}
        </h1>
        <p className="mt-1 text-sm text-[#52525B] tabular-nums">
          {formatShortDate(today)} · {workspace.profile.timezone}
          {metrics.overdueCount > 0 && (
            <>
              <span className="mx-1.5" aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => onNavigate('my-day')}
                className="text-[#B91C1C] font-medium hover:underline cursor-pointer"
              >
                {metrics.overdueCount} overdue
              </button>
            </>
          )}
        </p>
      </div>

      {/* 3-column unboxed hairline KPI strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
        <div className="p-5 border-b sm:border-b-0 sm:border-r border-[#E5E7EB]">
          <div className="text-xs text-[#71717A]">Tasks today</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[#18181B]">
            {metrics.todayCompleted}/{metrics.todayTotal}
          </div>
          <div className="mt-1 text-xs text-[#52525B] tabular-nums">
            {metrics.todayTotal - metrics.todayCompleted} remaining
          </div>
        </div>
        <div className="p-5 border-b sm:border-b-0 sm:border-r border-[#E5E7EB]">
          <div className="text-xs text-[#71717A]">Habits completed</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[#18181B]">
            {metrics.habitsDoneToday}/{metrics.habitsTotal}
          </div>
          <div className="mt-1 text-xs text-[#52525B] tabular-nums">
            {metrics.habitsTotal > 0 ? Math.round((metrics.habitsDoneToday / metrics.habitsTotal) * 100) : 0}% of daily goal
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs text-[#71717A]">Scheduled remaining</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[#18181B]">
            {scheduledHours}h {scheduledMins}m
          </div>
          <div className="mt-1 text-xs text-[#52525B] tabular-nums">
            {pendingReminders.length} reminders today
          </div>
        </div>
      </div>

      {/* Main 2-column executive workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Today's Priorities */}
        <section className="lg:col-span-7 bg-white border border-[#E5E7EB] rounded-xl">
          <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E7EB]">
            <h2 className="font-display text-sm font-semibold text-[#18181B]">Today&apos;s priorities</h2>
            <button
              type="button"
              onClick={() => onNavigate('my-day')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#0F766E] hover:text-[#115E59] whitespace-nowrap cursor-pointer"
            >
              Open My Day
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <form onSubmit={handleQuickTask} className="px-5 py-3 border-b border-[#E5E7EB] flex items-center gap-2">
            <Plus className="w-4 h-4 text-[#71717A] shrink-0" />
            <label htmlFor="overview-quick-task" className="sr-only">
              Add a task for today
            </label>
            <input
              id="overview-quick-task"
              type="text"
              value={quickTask}
              onChange={(e) => setQuickTask(e.target.value)}
              placeholder="Add a task for today and press Enter…"
              className="flex-1 text-sm bg-transparent focus:outline-none text-[#18181B] placeholder:text-[#71717A]"
            />
            {quickTask.trim() && (
              <button
                type="submit"
                className="px-3 py-1 text-xs font-medium text-white bg-[#0F766E] rounded-md cursor-pointer"
              >
                Add
              </button>
            )}
          </form>

          <ul className="divide-y divide-[#E5E7EB]">
            {workspace.tasks
              .filter((t) => t.dueDate === today && t.status !== 'archived' && t.status !== 'cancelled')
              .sort((a, b) => (a.status === 'completed' ? 1 : 0) - (b.status === 'completed' ? 1 : 0))
              .slice(0, 6)
              .map((task) => {
                const done = task.status === 'completed';
                return (
                  <li key={task.id} className="px-5 py-3.5 flex items-start gap-3 hover:bg-[#F9FAFB] transition-colors">
                    <button
                      type="button"
                      onClick={() => void onUpdateTask(task.id, { status: done ? 'todo' : 'completed' })}
                      aria-label={done ? `Mark "${task.title}" incomplete` : `Complete "${task.title}"`}
                      className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                        done
                          ? 'bg-[#0F766E] border-[#0F766E] text-white'
                          : 'border-[#D4D4D8] hover:border-[#0F766E]'
                      }`}
                    >
                      {done && <Check className="w-3 h-3" />}
                    </button>
                    <div className="min-w-0 flex-1">
                      <div className={`text-sm font-medium ${done ? 'line-through text-[#71717A]' : 'text-[#18181B]'}`}>
                        {task.title}
                      </div>
                      <div className="mt-0.5 text-xs text-[#71717A] tabular-nums flex flex-wrap items-center gap-1.5">
                        <span>{task.category}</span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            task.priority === 'high' && !done
                              ? 'text-[#B91C1C] font-medium'
                              : task.priority === 'medium'
                                ? 'text-[#B45309]'
                                : ''
                          }
                        >
                          {task.priority} priority
                        </span>
                        {task.startTime && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono">{task.startTime}</span>
                            <span aria-hidden="true">·</span>
                            <span>{task.durationMinutes}m</span>
                          </>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            {workspace.tasks.filter((t) => t.dueDate === today).length === 0 && (
              <li className="px-5 py-8 text-center text-sm text-[#71717A]">
                No tasks scheduled for today yet. Add one above or use Quick Capture.
              </li>
            )}
          </ul>
        </section>

        {/* Right: Habits and Timeline */}
        <div className="lg:col-span-5 space-y-6">
          {/* Habits */}
          <section className="bg-white border border-[#E5E7EB] rounded-xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E7EB]">
              <h2 className="font-display text-sm font-semibold text-[#18181B]">Daily habits</h2>
              <button
                type="button"
                onClick={() => onNavigate('habits')}
                className="text-xs font-medium text-[#0F766E] hover:text-[#115E59] cursor-pointer"
              >
                View grid
              </button>
            </div>
            <ul className="divide-y divide-[#E5E7EB]">
              {workspace.habits.slice(0, 5).map((habit) => {
                const done = doneTodaySet.has(habit.id);
                const stats = calculateHabitStreak(habit.id, workspace.habitEntries, today);
                return (
                  <li key={habit.id} className="px-5 py-3 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => void onToggleHabit(habit.id, today, !done)}
                      aria-label={done ? `Undo habit "${habit.title}"` : `Check off habit "${habit.title}"`}
                      className="flex items-center gap-3 text-left min-w-0 flex-1 cursor-pointer"
                    >
                      <span
                        className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                          done
                            ? 'bg-[#16A34A] border-[#16A34A] text-white'
                            : 'border-[#D4D4D8] hover:border-[#0F766E]'
                        }`}
                      >
                        {done && <Check className="w-3 h-3" />}
                      </span>
                      <span className={`text-sm truncate ${done ? 'text-[#71717A] line-through' : 'text-[#18181B]'}`}>
                        {habit.title}
                      </span>
                    </button>
                    <span className="font-mono text-xs text-[#71717A] tabular-nums shrink-0">
                      {stats.streak}d
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>

          {/* Compact schedule preview */}
          <section className="bg-white border border-[#E5E7EB] rounded-xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E7EB]">
              <h2 className="font-display text-sm font-semibold text-[#18181B]">Schedule</h2>
              <button
                type="button"
                onClick={() => onNavigate('schedule')}
                className="text-xs font-medium text-[#0F766E] hover:text-[#115E59] cursor-pointer"
              >
                Full timeline
              </button>
            </div>
            <ul className="divide-y divide-[#E5E7EB]">
              {todaySchedule.slice(0, 4).map((item) => (
                <li key={item.id} className="px-5 py-3 flex items-center gap-4 text-sm">
                  <span className="font-mono text-xs text-[#52525B] tabular-nums w-12 shrink-0">
                    {item.startTime}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className={`truncate ${item.status === 'completed' ? 'line-through text-[#71717A]' : 'text-[#18181B]'}`}>
                      {item.title}
                    </div>
                  </div>
                  <span className="font-mono text-xs text-[#71717A] tabular-nums shrink-0">
                    {item.durationMinutes}m
                  </span>
                </li>
              ))}
              {todaySchedule.length === 0 && (
                <li className="px-5 py-6 text-sm text-[#71717A]">
                  No time-blocked events today.
                </li>
              )}
            </ul>
          </section>

        </div>
      </div>
    </div>
  );
}
