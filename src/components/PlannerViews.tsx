import { useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Bell,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import type { Priority, TaskItem, TaskStatus, WorkspaceSnapshot } from '../types';
import {
  addDays,
  calculateHabitStreak,
  detectScheduleConflicts,
  formatDayLabel,
  formatShortDate,
  getLastNDates,
  timeToMinutes,
} from '../utils/dailyos';

interface MyDayProps {
  workspace: WorkspaceSnapshot;
  today: string;
  onCreateTask: (input: {
    title: string;
    notes?: string;
    priority: Priority;
    dueDate: string;
    startTime: string | null;
    durationMinutes: number;
    category: string;
  }) => Promise<boolean>;
  onUpdateTask: (id: number, patch: { status?: TaskStatus; dueDate?: string; startTime?: string | null }) => Promise<void>;
  onDeleteTask: (id: number) => Promise<void>;
  onAddSubtask: (taskId: number, title: string) => Promise<void>;
  onToggleSubtask: (subtaskId: number, completed: boolean) => Promise<void>;
  onCreateReminder: (input: { title: string; remindDate: string; remindTime: string }) => Promise<boolean>;
  onUpdateReminder: (id: number, patch: { status?: 'pending' | 'snoozed' | 'dismissed' | 'completed'; remindTime?: string }) => Promise<void>;
}

export function MyDayView({
  workspace,
  today,
  onCreateTask,
  onUpdateTask,
  onDeleteTask,
  onAddSubtask,
  onToggleSubtask,
  onCreateReminder,
  onUpdateReminder,
}: MyDayProps) {
  const [filter, setFilter] = useState<'today' | 'upcoming' | 'overdue' | 'completed'>('today');
  const [search, setSearch] = useState('');
  const [expandedTaskId, setExpandedTaskId] = useState<number | null>(null);
  const [subtaskDraft, setSubtaskDraft] = useState('');

  // Add task form
  const [title, setTitle] = useState('');
  const [dueDate, setDueDate] = useState(today);
  const [startTime, setStartTime] = useState('');
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [priority, setPriority] = useState<Priority>('medium');
  const [category, setCategory] = useState('Work');
  const [formError, setFormError] = useState<string | null>(null);

  // Add reminder form
  const [remTitle, setRemTitle] = useState('');
  const [remTime, setRemTime] = useState('16:00');

  const filteredTasks = workspace.tasks
    .filter((t) => {
      if (t.status === 'archived' || t.status === 'cancelled') return false;
      if (search.trim() && !t.title.toLowerCase().includes(search.toLowerCase()) && !t.category.toLowerCase().includes(search.toLowerCase())) {
        return false;
      }
      if (filter === 'today') return t.dueDate === today && t.status !== 'completed';
      if (filter === 'upcoming') return t.dueDate > today && t.status !== 'completed';
      if (filter === 'overdue') return t.dueDate < today && t.status !== 'completed';
      return t.status === 'completed';
    })
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || (a.startTime ?? '99:99').localeCompare(b.startTime ?? '99:99'));

  const counts = {
    today: workspace.tasks.filter((t) => t.dueDate === today && t.status !== 'completed' && t.status !== 'archived' && t.status !== 'cancelled').length,
    upcoming: workspace.tasks.filter((t) => t.dueDate > today && t.status !== 'completed' && t.status !== 'archived' && t.status !== 'cancelled').length,
    overdue: workspace.tasks.filter((t) => t.dueDate < today && t.status !== 'completed' && t.status !== 'archived' && t.status !== 'cancelled').length,
    completed: workspace.tasks.filter((t) => t.status === 'completed').length,
  };

  const handleAddTask = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!title.trim()) {
      setFormError('Task title is required.');
      return;
    }
    const ok = await onCreateTask({
      title: title.trim(),
      priority,
      dueDate,
      startTime: startTime || null,
      durationMinutes,
      category,
    });
    if (ok) {
      setTitle('');
      setStartTime('');
      setDueDate(today);
    }
  };

  const handleAddReminder = async (e: FormEvent) => {
    e.preventDefault();
    if (!remTitle.trim()) return;
    const ok = await onCreateReminder({
      title: remTitle.trim(),
      remindDate: today,
      remindTime: remTime,
    });
    if (ok) setRemTitle('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#18181B]">My Day</h1>
          <p className="mt-1 text-sm text-[#52525B]">
            Tasks, subtasks, overdue triage, and reminders for {formatShortDate(today)}.
          </p>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2" />
          <label htmlFor="myday-search" className="sr-only">
            Search tasks
          </label>
          <input
            id="myday-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter tasks…"
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#E5E7EB] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]"
          />
        </div>
      </div>

      {/* Add Task Form */}
      <form onSubmit={handleAddTask} className="bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-6">
            <label htmlFor="new-task-title" className="block text-xs text-[#52525B] mb-1">
              Task title
            </label>
            <input
              id="new-task-title"
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setFormError(null);
              }}
              placeholder="e.g. Review FleetRent API"
              className="w-full px-3 py-2 text-sm bg-[#F6F7F9] border border-[#E5E7EB] rounded-lg focus:outline-none focus:border-[#0F766E]"
            />
          </div>
          <div className="sm:col-span-3">
            <label htmlFor="new-task-date" className="block text-xs text-[#52525B] mb-1">
              Due date
            </label>
            <input
              id="new-task-date"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono bg-[#F6F7F9] border border-[#E5E7EB] rounded-lg focus:outline-none focus:border-[#0F766E]"
            />
          </div>
          <div className="sm:col-span-3">
            <label htmlFor="new-task-time" className="block text-xs text-[#52525B] mb-1">
              Start time
            </label>
            <input
              id="new-task-time"
              type="time"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono bg-[#F6F7F9] border border-[#E5E7EB] rounded-lg focus:outline-none focus:border-[#0F766E]"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-12 gap-3 items-end">
          <div className="sm:col-span-2">
            <label htmlFor="new-task-duration" className="block text-xs text-[#52525B] mb-1">
              Duration (min)
            </label>
            <input
              id="new-task-duration"
              type="number"
              min={15}
              max={240}
              step={15}
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(Number(e.target.value) || 30)}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-[#F6F7F9] border border-[#E5E7EB] rounded-lg focus:outline-none focus:border-[#0F766E]"
            />
          </div>
          <div className="sm:col-span-3">
            <label htmlFor="new-task-priority" className="block text-xs text-[#52525B] mb-1">
              Priority
            </label>
            <select
              id="new-task-priority"
              value={priority}
              onChange={(e) => setPriority(e.target.value as Priority)}
              className="w-full px-3 py-2 text-sm bg-[#F6F7F9] border border-[#E5E7EB] rounded-lg focus:outline-none focus:border-[#0F766E]"
            >
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </div>
          <div className="sm:col-span-4">
            <label htmlFor="new-task-category" className="block text-xs text-[#52525B] mb-1">
              Category
            </label>
            <select
              id="new-task-category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-[#F6F7F9] border border-[#E5E7EB] rounded-lg focus:outline-none focus:border-[#0F766E]"
            >
              <option value="Work">Work</option>
              <option value="Personal">Personal</option>
              <option value="Health">Health</option>
              <option value="Learning">Learning</option>
              <option value="Finance">Finance</option>
              <option value="Career">Career</option>
            </select>
          </div>
          <div className="sm:col-span-3 flex justify-end">
            <button
              type="submit"
              className="w-full px-4 py-2 text-sm font-medium text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Add task
            </button>
          </div>
        </div>
        {formError && (
          <p role="alert" className="text-xs text-[#B91C1C]">
            {formError}
          </p>
        )}
      </form>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Task List */}
        <section className="lg:col-span-8 bg-white border border-[#E5E7EB] rounded-xl">
          <div className="px-5 py-3 border-b border-[#E5E7EB] flex items-center gap-1 overflow-x-auto">
            {(['today', 'upcoming', 'overdue', 'completed'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  filter === tab
                    ? 'bg-[#18181B] text-white'
                    : 'text-[#52525B] hover:text-[#18181B] hover:bg-[#F4F4F5]'
                }`}
              >
                {tab.charAt(0).toUpperCase() + tab.slice(1)} ({counts[tab]})
              </button>
            ))}
          </div>

          <ul className="divide-y divide-[#E5E7EB]">
            {filteredTasks.map((task) => {
              const done = task.status === 'completed';
              const subs = workspace.subtasks.filter((s) => s.taskId === task.id);
              const expanded = expandedTaskId === task.id;
              return (
                <li key={task.id} className="px-5 py-3.5">
                  <div className="flex items-start gap-3">
                    <button
                      type="button"
                      onClick={() => void onUpdateTask(task.id, { status: done ? 'todo' : 'completed' })}
                      aria-label={done ? `Mark "${task.title}" incomplete` : `Complete "${task.title}"`}
                      className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 cursor-pointer ${
                        done ? 'bg-[#0F766E] border-[#0F766E] text-white' : 'border-[#D4D4D8] hover:border-[#0F766E]'
                      }`}
                    >
                      {done && <Check className="w-3 h-3" />}
                    </button>
                    <div className="flex-1 min-w-0">
                      <button
                        type="button"
                        onClick={() => setExpandedTaskId(expanded ? null : task.id)}
                        className="flex items-center gap-1.5 text-left w-full cursor-pointer"
                      >
                        {expanded ? (
                          <ChevronDown className="w-3.5 h-3.5 text-[#71717A] shrink-0" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5 text-[#71717A] shrink-0" />
                        )}
                        <span className={`text-sm font-medium ${done ? 'line-through text-[#71717A]' : 'text-[#18181B]'}`}>
                          {task.title}
                        </span>
                      </button>
                      <div className="mt-1 pl-5 text-xs text-[#71717A] tabular-nums flex flex-wrap items-center gap-1.5">
                        <span>{task.category}</span>
                        <span aria-hidden="true">·</span>
                        <span className={task.dueDate < today && !done ? 'text-[#B91C1C] font-medium' : ''}>
                          {formatShortDate(task.dueDate)}
                        </span>
                        {task.startTime && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono">{task.startTime}</span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span>{task.durationMinutes}m</span>
                        <span aria-hidden="true">·</span>
                        <span className={task.priority === 'high' && !done ? 'text-[#B91C1C]' : ''}>{task.priority}</span>
                        {subs.length > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>
                              {subs.filter((s) => s.completed).length}/{subs.length} subtasks
                            </span>
                          </>
                        )}
                      </div>

                      {expanded && (
                        <div className="mt-3 pl-5 pt-3 border-t border-[#E5E7EB] space-y-2.5">
                          {task.notes && <p className="text-xs text-[#52525B]">{task.notes}</p>}
                          <ul className="space-y-1.5">
                            {subs.map((sub) => (
                              <li key={sub.id} className="flex items-center gap-2 text-xs">
                                <button
                                  type="button"
                                  onClick={() => void onToggleSubtask(sub.id, !sub.completed)}
                                  aria-label={`Toggle subtask "${sub.title}"`}
                                  className={`w-3.5 h-3.5 rounded border flex items-center justify-center shrink-0 cursor-pointer ${
                                    sub.completed ? 'bg-[#16A34A] border-[#16A34A] text-white' : 'border-[#D4D4D8]'
                                  }`}
                                >
                                  {sub.completed && <Check className="w-2.5 h-2.5" />}
                                </button>
                                <span className={sub.completed ? 'line-through text-[#71717A]' : 'text-[#18181B]'}>
                                  {sub.title}
                                </span>
                              </li>
                            ))}
                          </ul>
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={subtaskDraft}
                              onChange={(e) => setSubtaskDraft(e.target.value)}
                              placeholder="Add subtask…"
                              className="flex-1 px-2.5 py-1.5 text-xs bg-[#F6F7F9] border border-[#E5E7EB] rounded-md focus:outline-none focus:border-[#0F766E]"
                            />
                            <button
                              type="button"
                              onClick={async () => {
                                if (!subtaskDraft.trim()) return;
                                await onAddSubtask(task.id, subtaskDraft);
                                setSubtaskDraft('');
                              }}
                              className="px-2.5 py-1.5 text-xs font-medium bg-[#18181B] text-white rounded-md cursor-pointer"
                            >
                              Add
                            </button>
                          </div>
                          {task.dueDate < today && !done && (
                            <button
                              type="button"
                              onClick={() => void onUpdateTask(task.id, { dueDate: today })}
                              className="text-xs font-medium text-[#0F766E] hover:underline cursor-pointer"
                            >
                              Reschedule to today
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => void onDeleteTask(task.id)}
                      aria-label={`Delete task "${task.title}"`}
                      className="p-1.5 text-[#71717A] hover:text-[#B91C1C] rounded-md cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </li>
              );
            })}
            {filteredTasks.length === 0 && (
              <li className="px-5 py-10 text-center text-sm text-[#71717A]">
                No tasks match this view.
              </li>
            )}
          </ul>
        </section>

        {/* Reminders */}
        <section className="lg:col-span-4 bg-white border border-[#E5E7EB] rounded-xl">
          <div className="px-5 py-4 border-b border-[#E5E7EB] flex items-center gap-2">
            <Bell className="w-4 h-4 text-[#0F766E]" />
            <h2 className="font-display text-sm font-semibold text-[#18181B]">Reminders</h2>
          </div>
          <p className="px-5 pt-3 text-xs text-[#71717A]">
            Pending reminders email {workspace.profile.email} when due. Email delivery needs server configuration.
          </p>

          <form onSubmit={handleAddReminder} className="p-4 border-b border-[#E5E7EB] flex items-center gap-2">
            <label htmlFor="reminder-title" className="sr-only">
              Reminder title
            </label>
            <input
              id="reminder-title"
              type="text"
              value={remTitle}
              onChange={(e) => setRemTitle(e.target.value)}
              placeholder="Remind me to…"
              className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-[#F6F7F9] border border-[#E5E7EB] rounded-md focus:outline-none focus:border-[#0F766E]"
            />
            <label htmlFor="reminder-time" className="sr-only">
              Reminder time
            </label>
            <input
              id="reminder-time"
              type="time"
              value={remTime}
              onChange={(e) => setRemTime(e.target.value)}
              className="px-2 py-1.5 text-xs font-mono bg-[#F6F7F9] border border-[#E5E7EB] rounded-md"
            />
            <button
              type="submit"
              aria-label="Add reminder"
              className="p-1.5 bg-[#0F766E] text-white rounded-md cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4" />
            </button>
          </form>

          <ul className="divide-y divide-[#E5E7EB]">
            {workspace.reminders.map((rem) => (
              <li key={rem.id} className="px-5 py-3.5 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className={`text-sm ${rem.status === 'dismissed' || rem.status === 'completed' ? 'line-through text-[#71717A]' : 'text-[#18181B]'}`}>
                      {rem.title}
                    </div>
                    <div className="text-xs text-[#71717A] font-mono tabular-nums mt-0.5">
                      {formatShortDate(rem.remindDate)} · {rem.remindTime} · {rem.status}
                    </div>
                  </div>
                </div>
                {rem.status === 'pending' || rem.status === 'snoozed' ? (
                  <div className="flex items-center gap-3 text-xs">
                    <button
                      type="button"
                      onClick={() => void onUpdateReminder(rem.id, { status: 'completed' })}
                      className="font-medium text-[#0F766E] hover:underline cursor-pointer"
                    >
                      Done
                    </button>
                    <button
                      type="button"
                      onClick={() => void onUpdateReminder(rem.id, { status: 'snoozed' })}
                      className="text-[#B45309] hover:underline cursor-pointer"
                    >
                      Snooze
                    </button>
                    <button
                      type="button"
                      onClick={() => void onUpdateReminder(rem.id, { status: 'dismissed' })}
                      className="text-[#71717A] hover:underline cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}

interface ScheduleViewProps {
  workspace: WorkspaceSnapshot;
  today: string;
  onCreateTask: (input: {
    title: string;
    priority: Priority;
    dueDate: string;
    startTime: string | null;
    durationMinutes: number;
    category: string;
  }) => Promise<boolean>;
  onUpdateTask: (id: number, patch: { status?: TaskStatus; startTime?: string | null }) => Promise<void>;
}

export function ScheduleView({ workspace, today, onCreateTask, onUpdateTask }: ScheduleViewProps) {
  const [selectedDate, setSelectedDate] = useState(today);
  const [blockTitle, setBlockTitle] = useState('');
  const [blockTime, setBlockTime] = useState('14:00');
  const [blockDuration, setBlockDuration] = useState(60);

  const dayRange = [addDays(today, -1), today, addDays(today, 1), addDays(today, 2), addDays(today, 3)];
  const conflicts = detectScheduleConflicts(workspace.tasks, selectedDate);
  const hours = Array.from({ length: 16 }, (_, i) => i + 7); // 07:00 to 22:00

  const scheduledTasks: TaskItem[] = workspace.tasks
    .filter(
      (t) =>
        t.dueDate === selectedDate &&
        t.startTime &&
        t.status !== 'archived' &&
        t.status !== 'cancelled',
    )
    .sort((a, b) => (a.startTime ?? '').localeCompare(b.startTime ?? ''));

  const handleAddBlock = async (e: FormEvent) => {
    e.preventDefault();
    if (!blockTitle.trim()) return;
    const ok = await onCreateTask({
      title: blockTitle.trim(),
      priority: 'medium',
      dueDate: selectedDate,
      startTime: blockTime,
      durationMinutes: blockDuration,
      category: 'Work',
    });
    if (ok) setBlockTitle('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#18181B]">Schedule</h1>
          <p className="mt-1 text-sm text-[#52525B]">
            Daily time-blocking timeline with automatic overlap detection.
          </p>
        </div>

        <div className="flex items-center gap-1 bg-white border border-[#E5E7EB] p-1 rounded-lg overflow-x-auto">
          {dayRange.map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setSelectedDate(d)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                selectedDate === d ? 'bg-[#18181B] text-white' : 'text-[#52525B] hover:text-[#18181B]'
              }`}
            >
              {d === today ? 'Today' : `${formatDayLabel(d)} ${d.slice(8)}`}
            </button>
          ))}
        </div>
      </div>

      {conflicts.size > 0 && (
        <div className="flex items-center gap-2.5 px-4 py-3 bg-[#FEF2F2] border border-[#FECACA] rounded-xl text-sm text-[#B91C1C]">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{conflicts.size} scheduled blocks overlap on {formatShortDate(selectedDate)}. Adjust start times to clear conflicts.</span>
        </div>
      )}

      <form onSubmit={handleAddBlock} className="bg-white border border-[#E5E7EB] rounded-xl p-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <label htmlFor="block-title" className="sr-only">
          Time block title
        </label>
        <input
          id="block-title"
          type="text"
          value={blockTitle}
          onChange={(e) => setBlockTitle(e.target.value)}
          placeholder="Add focused time block…"
          className="flex-1 px-3 py-2 text-sm bg-[#F6F7F9] border border-[#E5E7EB] rounded-lg focus:outline-none focus:border-[#0F766E]"
        />
        <input
          type="time"
          aria-label="Start time"
          value={blockTime}
          onChange={(e) => setBlockTime(e.target.value)}
          className="px-3 py-2 text-sm font-mono bg-[#F6F7F9] border border-[#E5E7EB] rounded-lg"
        />
        <select
          aria-label="Duration minutes"
          value={blockDuration}
          onChange={(e) => setBlockDuration(Number(e.target.value))}
          className="px-3 py-2 text-sm font-mono bg-[#F6F7F9] border border-[#E5E7EB] rounded-lg"
        >
          <option value={30}>30 min</option>
          <option value={45}>45 min</option>
          <option value={60}>60 min</option>
          <option value={90}>90 min</option>
          <option value={120}>120 min</option>
        </select>
        <button
          type="submit"
          className="px-4 py-2 text-sm font-medium text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg whitespace-nowrap cursor-pointer"
        >
          Schedule block
        </button>
      </form>

      <div className="bg-white border border-[#E5E7EB] rounded-xl divide-y divide-[#E5E7EB]">
        {hours.map((hour) => {
          const hourLabel = `${String(hour).padStart(2, '0')}:00`;
          const matching = scheduledTasks.filter((t) => {
            const mins = timeToMinutes(t.startTime!);
            return Math.floor(mins / 60) === hour;
          });
          return (
            <div key={hour} className="flex items-start px-5 py-3 min-h-[56px] gap-4">
              <div className="font-mono text-xs text-[#71717A] tabular-nums w-12 pt-1 shrink-0">
                {hourLabel}
              </div>
              <div className="flex-1 space-y-2">
                {matching.map((task) => {
                  const hasConflict = conflicts.has(task.id);
                  const done = task.status === 'completed';
                  return (
                    <div
                      key={task.id}
                      className={`px-3.5 py-2.5 rounded-lg border flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                        hasConflict
                          ? 'bg-[#FEF2F2] border-[#FECACA]'
                          : done
                            ? 'bg-[#F9FAFB] border-[#E5E7EB]'
                            : 'bg-[#F0FDFA] border-[#CCFBF1]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className={`text-sm font-medium ${done ? 'line-through text-[#71717A]' : 'text-[#18181B]'}`}>
                          {task.title}
                        </div>
                        <div className="text-xs text-[#52525B] tabular-nums flex items-center gap-1.5 mt-0.5">
                          <Clock className="w-3 h-3" />
                          <span className="font-mono">{task.startTime}</span>
                          <span aria-hidden="true">·</span>
                          <span>{task.durationMinutes} min</span>
                          <span aria-hidden="true">·</span>
                          <span>{task.category}</span>
                          {hasConflict && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-[#B91C1C] font-medium">Conflict</span>
                            </>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void onUpdateTask(task.id, { status: done ? 'todo' : 'completed' })}
                        className="text-xs font-medium text-[#0F766E] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {done ? 'Reopen' : 'Mark done'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

interface HabitsViewProps {
  workspace: WorkspaceSnapshot;
  today: string;
  onCreateHabit: (input: { title: string; category: string; targetPerWeek: number; cueTime: string }) => Promise<boolean>;
  onToggleHabit: (habitId: number, entryDate: string, completed: boolean) => Promise<void>;
  onDeleteHabit: (habitId: number) => Promise<void>;
}

export function HabitsView({ workspace, today, onCreateHabit, onToggleHabit, onDeleteHabit }: HabitsViewProps) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Health');
  const [targetPerWeek, setTargetPerWeek] = useState(7);
  const [cueTime, setCueTime] = useState('07:30');

  const last7 = getLastNDates(today, 7);

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const ok = await onCreateHabit({ title: title.trim(), category, targetPerWeek, cueTime });
    if (ok) setTitle('');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-[#18181B]">Habits</h1>
        <p className="mt-1 text-sm text-[#52525B]">
          Track daily consistency, weekly targets, and active streaks across the past 7 days.
        </p>
      </div>

      <form onSubmit={handleAdd} className="bg-white border border-[#E5E7EB] rounded-xl p-4 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
        <div className="sm:col-span-5">
          <label htmlFor="habit-title" className="block text-xs text-[#52525B] mb-1">
            Habit name
          </label>
          <input
            id="habit-title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Morning walk (20m)"
            className="w-full px-3 py-2 text-sm bg-[#F6F7F9] border border-[#E5E7EB] rounded-lg focus:outline-none focus:border-[#0F766E]"
          />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="habit-category" className="block text-xs text-[#52525B] mb-1">
            Category
          </label>
          <select
            id="habit-category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full px-2.5 py-2 text-sm bg-[#F6F7F9] border border-[#E5E7EB] rounded-lg"
          >
            <option value="Health">Health</option>
            <option value="Work">Work</option>
            <option value="Learning">Learning</option>
            <option value="Finance">Finance</option>
            <option value="Routine">Routine</option>
          </select>
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="habit-cue" className="block text-xs text-[#52525B] mb-1">
            Cue time
          </label>
          <input
            id="habit-cue"
            type="time"
            value={cueTime}
            onChange={(e) => setCueTime(e.target.value)}
            className="w-full px-2.5 py-2 text-sm font-mono bg-[#F6F7F9] border border-[#E5E7EB] rounded-lg"
          />
        </div>
        <div className="sm:col-span-1">
          <label htmlFor="habit-target" className="block text-xs text-[#52525B] mb-1">
            /wk
          </label>
          <input
            id="habit-target"
            type="number"
            min={1}
            max={7}
            value={targetPerWeek}
            onChange={(e) => setTargetPerWeek(Number(e.target.value) || 7)}
            className="w-full px-2 py-2 text-sm font-mono tabular-nums bg-[#F6F7F9] border border-[#E5E7EB] rounded-lg"
          />
        </div>
        <div className="sm:col-span-2">
          <button
            type="submit"
            className="w-full px-4 py-2 text-sm font-medium text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg cursor-pointer whitespace-nowrap"
          >
            Add habit
          </button>
        </div>
      </form>

      <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-x-auto">
        <table className="w-full text-sm min-w-[640px]">
          <thead>
            <tr className="border-b border-[#E5E7EB] text-xs text-[#71717A]">
              <th className="text-left font-medium px-5 py-3">Habit</th>
              {last7.map((d) => (
                <th key={d} className="text-center font-medium px-2 py-3 tabular-nums">
                  <div>{formatDayLabel(d)}</div>
                  <div className="font-mono text-[11px]">{d.slice(8)}</div>
                </th>
              ))}
              <th className="text-right font-medium px-4 py-3">Streak</th>
              <th className="text-right font-medium px-4 py-3">7d rate</th>
              <th className="w-10 px-3 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5E7EB]">
            {workspace.habits.map((habit) => {
              const stats = calculateHabitStreak(habit.id, workspace.habitEntries, today);
              return (
                <tr key={habit.id} className="hover:bg-[#F9FAFB]">
                  <td className="px-5 py-3.5">
                    <div className="font-medium text-[#18181B]">{habit.title}</div>
                    <div className="text-xs text-[#71717A] tabular-nums">
                      {habit.category} · {habit.cueTime} · {habit.targetPerWeek}x/week
                    </div>
                  </td>
                  {last7.map((d) => {
                    const checked = workspace.habitEntries.some(
                      (e) => e.habitId === habit.id && e.entryDate === d && e.completed,
                    );
                    return (
                      <td key={d} className="text-center px-2 py-3">
                        <button
                          type="button"
                          onClick={() => void onToggleHabit(habit.id, d, !checked)}
                          aria-label={`${checked ? 'Uncheck' : 'Check'} ${habit.title} for ${d}`}
                          className={`w-7 h-7 mx-auto rounded-md border flex items-center justify-center transition-colors cursor-pointer ${
                            checked
                              ? 'bg-[#0F766E] border-[#0F766E] text-white'
                              : 'border-[#D4D4D8] bg-white hover:border-[#0F766E]'
                          }`}
                        >
                          {checked && <Check className="w-3.5 h-3.5" />}
                        </button>
                      </td>
                    );
                  })}
                  <td className="text-right font-mono tabular-nums px-4 py-3 text-[#18181B]">
                    {stats.streak}d
                  </td>
                  <td className="text-right font-mono tabular-nums px-4 py-3 text-[#52525B]">
                    {stats.completedLast7}/7
                  </td>
                  <td className="px-3 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => void onDeleteHabit(habit.id)}
                      aria-label={`Delete habit ${habit.title}`}
                      className="p-1.5 text-[#71717A] hover:text-[#B91C1C] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              );
            })}
            {workspace.habits.length === 0 && (
              <tr>
                <td colSpan={11} className="px-5 py-10 text-center text-sm text-[#71717A]">
                  No habits tracked yet. Add your first daily habit above.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
