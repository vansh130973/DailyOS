import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  auth,
  authFetch,
  createEmailAccount,
  logOut,
  resetEmailPassword,
  signInWithEmail,
  signInWithGoogle,
} from '../lib/firebase';
import { buildSeedWorkspace } from '../data/seedData';
import type {
  JobApplicationItem,
  Priority,
  ProjectTaskItem,
  TaskStatus,
  UserProfile,
  WorkspaceSnapshot,
} from '../types';
import { getLocalDateString, parseQuickCapture } from '../utils/dailyos';

export type AuthMode = 'checking' | 'signed_out' | 'demo' | 'authenticated';
export type EmailAuthAction = 'sign-in' | 'sign-up';

function getAuthErrorMessage(error: unknown): string {
  const code = typeof error === 'object' && error !== null && 'code' in error
    ? String(error.code)
    : '';

  switch (code) {
    case 'auth/invalid-email':
      return 'Enter a valid email address.';
    case 'auth/invalid-credential':
    case 'auth/invalid-login-credentials':
    case 'auth/user-not-found':
    case 'auth/wrong-password':
      return 'Email or password is incorrect.';
    case 'auth/email-already-in-use':
      return 'An account already uses this email. Sign in instead.';
    case 'auth/weak-password':
      return 'Choose a stronger password with at least 6 characters.';
    case 'auth/operation-not-allowed':
      return 'Email and password sign-in is disabled in Firebase Authentication.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Wait a bit, then try again.';
    case 'auth/network-request-failed':
      return 'Could not reach Firebase. Check your connection and try again.';
    default:
      return 'Authentication failed. Please try again.';
  }
}

function nextId(items: Array<{ id: number }>): number {
  return items.reduce((max, item) => Math.max(max, item.id), 0) + 1;
}

export function useDailyOS() {
  const [mode, setMode] = useState<AuthMode>('checking');
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [workspace, setWorkspace] = useState<WorkspaceSnapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  const loadRemoteWorkspace = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch('/api/v1/workspace');
      if (!res.ok) {
        const payload = await res.json().catch(() => null);
        throw new Error(payload?.error?.message ?? 'Could not load your workspace from PostgreSQL.');
      }
      const data = (await res.json()) as WorkspaceSnapshot;
      setWorkspace(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load workspace.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const autoDemo = params.get('autostart') === '1';

    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      if (user) {
        setMode('authenticated');
        void loadRemoteWorkspace();
      } else if (autoDemo) {
        setMode('demo');
        setWorkspace((prev) => prev ?? buildSeedWorkspace(getLocalDateString()));
      } else {
        setMode((prev) => (prev === 'demo' ? 'demo' : 'signed_out'));
      }
    });

    return () => unsubscribe();
  }, [loadRemoteWorkspace]);

  const enterDemo = useCallback(() => {
    setWorkspace(buildSeedWorkspace(getLocalDateString()));
    setMode('demo');
    setError(null);
  }, []);

  const handleSignIn = useCallback(async () => {
    setError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Google sign-in was cancelled.';
      setError(message);
    }
  }, []);

  const handleEmailAuth = useCallback(async (email: string, password: string, action: EmailAuthAction) => {
    setError(null);
    try {
      if (action === 'sign-up') {
        await createEmailAccount(email.trim(), password);
      } else {
        await signInWithEmail(email.trim(), password);
      }
      return true;
    } catch (err) {
      setError(getAuthErrorMessage(err));
      return false;
    }
  }, []);

  const handlePasswordReset = useCallback(async (email: string) => {
    setError(null);
    try {
      await resetEmailPassword(email.trim());
      return true;
    } catch (err) {
      setError(getAuthErrorMessage(err));
      return false;
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    if (mode === 'authenticated') {
      await logOut();
    }
    setWorkspace(null);
    setMode('signed_out');
    setError(null);
  }, [mode]);

  const today = getLocalDateString(new Date(), workspace?.profile.timezone ?? 'Asia/Kolkata');

  // --- Tasks ---
  const createTask = useCallback(
    async (input: {
      title: string;
      notes?: string;
      priority: Priority;
      dueDate: string;
      startTime: string | null;
      durationMinutes: number;
      category: string;
    }) => {
      if (!workspace) return false;
      if (mode === 'demo') {
        setWorkspace((prev) =>
          prev
            ? {
                ...prev,
                tasks: [
                  ...prev.tasks,
                  {
                    id: nextId(prev.tasks),
                    title: input.title.trim(),
                    notes: input.notes ?? '',
                    status: 'todo',
                    priority: input.priority,
                    dueDate: input.dueDate,
                    startTime: input.startTime,
                    durationMinutes: input.durationMinutes,
                    category: input.category,
                    isRecurring: false,
                    recurrenceRule: null,
                  },
                ],
                auditLogs: [
                  {
                    id: nextId(prev.auditLogs),
                    action: 'task.created',
                    targetType: 'task',
                    targetId: null,
                    summary: `Added task: ${input.title.trim()}`,
                    createdAt: new Date().toISOString(),
                  },
                  ...prev.auditLogs,
                ],
              }
            : prev,
        );
        notify(`Task added: ${input.title.trim()}`);
        return true;
      }

      const res = await authFetch('/api/v1/tasks', {
        method: 'POST',
        body: JSON.stringify(input),
        headers: { 'Idempotency-Key': `task_${Date.now()}_${Math.random().toString(36).slice(2, 8)}` },
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => null);
        setError(errBody?.error?.message ?? 'Failed to add task.');
        return false;
      }
      const { task } = await res.json();
      setWorkspace((prev) => (prev ? { ...prev, tasks: [...prev.tasks, task] } : prev));
      notify(`Task saved: ${task.title}`);
      return true;
    },
    [mode, notify, workspace],
  );

  const updateTask = useCallback(
    async (taskId: number, patch: { status?: TaskStatus; priority?: Priority; dueDate?: string; startTime?: string | null; title?: string; durationMinutes?: number }) => {
      if (!workspace) return;
      if (mode === 'demo') {
        setWorkspace((prev) =>
          prev
            ? {
                ...prev,
                tasks: prev.tasks.map((t) =>
                  t.id === taskId
                    ? { ...t, ...patch, completedAt: patch.status === 'completed' ? new Date().toISOString() : t.completedAt }
                    : t,
                ),
              }
            : prev,
        );
        return;
      }
      const res = await authFetch(`/api/v1/tasks/${taskId}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      if (!res.ok) {
        setError('Could not update task.');
        return;
      }
      const { task } = await res.json();
      setWorkspace((prev) =>
        prev ? { ...prev, tasks: prev.tasks.map((t) => (t.id === taskId ? task : t)) } : prev,
      );
    },
    [mode, workspace],
  );

  const deleteTask = useCallback(
    async (taskId: number) => {
      if (!workspace) return;
      if (mode === 'demo') {
        setWorkspace((prev) =>
          prev
            ? {
                ...prev,
                tasks: prev.tasks.filter((t) => t.id !== taskId),
                subtasks: prev.subtasks.filter((s) => s.taskId !== taskId),
              }
            : prev,
        );
        notify('Task removed.');
        return;
      }
      const res = await authFetch(`/api/v1/tasks/${taskId}`, { method: 'DELETE' });
      if (res.ok) {
        setWorkspace((prev) =>
          prev
            ? {
                ...prev,
                tasks: prev.tasks.filter((t) => t.id !== taskId),
                subtasks: prev.subtasks.filter((s) => s.taskId !== taskId),
              }
            : prev,
        );
        notify('Task deleted.');
      }
    },
    [mode, notify, workspace],
  );

  const addSubtask = useCallback(
    async (taskId: number, title: string) => {
      if (!workspace || !title.trim()) return;
      if (mode === 'demo') {
        setWorkspace((prev) =>
          prev
            ? {
                ...prev,
                subtasks: [
                  ...prev.subtasks,
                  { id: nextId(prev.subtasks), taskId, title: title.trim(), completed: false, sortOrder: prev.subtasks.length },
                ],
              }
            : prev,
        );
        return;
      }
      const res = await authFetch(`/api/v1/tasks/${taskId}/subtasks`, {
        method: 'POST',
        body: JSON.stringify({ title: title.trim() }),
      });
      if (res.ok) {
        const { subtask } = await res.json();
        setWorkspace((prev) => (prev ? { ...prev, subtasks: [...prev.subtasks, subtask] } : prev));
      }
    },
    [mode, workspace],
  );

  const toggleSubtask = useCallback(
    async (subtaskId: number, completed: boolean) => {
      if (!workspace) return;
      if (mode === 'demo') {
        setWorkspace((prev) =>
          prev
            ? { ...prev, subtasks: prev.subtasks.map((s) => (s.id === subtaskId ? { ...s, completed } : s)) }
            : prev,
        );
        return;
      }
      const res = await authFetch(`/api/v1/subtasks/${subtaskId}`, {
        method: 'PATCH',
        body: JSON.stringify({ completed }),
      });
      if (res.ok) {
        setWorkspace((prev) =>
          prev
            ? { ...prev, subtasks: prev.subtasks.map((s) => (s.id === subtaskId ? { ...s, completed } : s)) }
            : prev,
        );
      }
    },
    [mode, workspace],
  );

  // --- Habits ---
  const createHabit = useCallback(
    async (input: { title: string; category: string; targetPerWeek: number; cueTime: string }) => {
      if (!workspace) return false;
      if (mode === 'demo') {
        setWorkspace((prev) =>
          prev
            ? {
                ...prev,
                habits: [...prev.habits, { id: nextId(prev.habits), ...input, archived: false }],
              }
            : prev,
        );
        notify(`Habit added: ${input.title}`);
        return true;
      }
      const res = await authFetch('/api/v1/habits', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      if (!res.ok) {
        setError('Could not add habit.');
        return false;
      }
      const { habit } = await res.json();
      setWorkspace((prev) => (prev ? { ...prev, habits: [...prev.habits, habit] } : prev));
      notify(`Habit saved: ${habit.title}`);
      return true;
    },
    [mode, notify, workspace],
  );

  const toggleHabitEntry = useCallback(
    async (habitId: number, entryDate: string, completed: boolean) => {
      if (!workspace) return;
      if (mode === 'demo') {
        setWorkspace((prev) => {
          if (!prev) return prev;
          const idx = prev.habitEntries.findIndex((e) => e.habitId === habitId && e.entryDate === entryDate);
          if (idx >= 0) {
            const updated = [...prev.habitEntries];
            updated[idx] = { ...updated[idx], completed };
            return { ...prev, habitEntries: updated };
          }
          return {
            ...prev,
            habitEntries: [
              ...prev.habitEntries,
              { id: nextId(prev.habitEntries), habitId, entryDate, completed, note: '' },
            ],
          };
        });
        return;
      }
      const res = await authFetch(`/api/v1/habits/${habitId}/toggle`, {
        method: 'POST',
        body: JSON.stringify({ entryDate, completed }),
      });
      if (res.ok) {
        const { entry } = await res.json();
        setWorkspace((prev) => {
          if (!prev) return prev;
          const rest = prev.habitEntries.filter((e) => !(e.habitId === habitId && e.entryDate === entryDate));
          return { ...prev, habitEntries: [...rest, entry] };
        });
      }
    },
    [mode, workspace],
  );

  const deleteHabit = useCallback(
    async (habitId: number) => {
      if (!workspace) return;
      if (mode === 'demo') {
        setWorkspace((prev) =>
          prev
            ? {
                ...prev,
                habits: prev.habits.filter((h) => h.id !== habitId),
                habitEntries: prev.habitEntries.filter((e) => e.habitId !== habitId),
              }
            : prev,
        );
        return;
      }
      const res = await authFetch(`/api/v1/habits/${habitId}`, { method: 'DELETE' });
      if (res.ok) {
        setWorkspace((prev) =>
          prev
            ? {
                ...prev,
                habits: prev.habits.filter((h) => h.id !== habitId),
                habitEntries: prev.habitEntries.filter((e) => e.habitId !== habitId),
              }
            : prev,
        );
      }
    },
    [mode, workspace],
  );

  // --- Reminders ---
  const createReminder = useCallback(
    async (input: { title: string; remindDate: string; remindTime: string }) => {
      if (!workspace) return false;
      if (mode === 'demo') {
        setWorkspace((prev) =>
          prev
            ? {
                ...prev,
                reminders: [
                  ...prev.reminders,
                  { id: nextId(prev.reminders), taskId: null, ...input, status: 'pending', channel: 'In-app' },
                ],
              }
            : prev,
        );
        notify(`Reminder set for ${input.remindTime}`);
        return true;
      }
      const res = await authFetch('/api/v1/reminders', { method: 'POST', body: JSON.stringify(input) });
      if (!res.ok) return false;
      const { reminder } = await res.json();
      setWorkspace((prev) => (prev ? { ...prev, reminders: [...prev.reminders, reminder] } : prev));
      notify(`Reminder scheduled for ${reminder.remindTime}`);
      return true;
    },
    [mode, notify, workspace],
  );

  const updateReminder = useCallback(
    async (id: number, patch: { status?: 'pending' | 'snoozed' | 'dismissed' | 'completed'; remindTime?: string }) => {
      if (!workspace) return;
      if (mode === 'demo') {
        setWorkspace((prev) =>
          prev ? { ...prev, reminders: prev.reminders.map((r) => (r.id === id ? { ...r, ...patch } : r)) } : prev,
        );
        return;
      }
      const res = await authFetch(`/api/v1/reminders/${id}`, { method: 'PATCH', body: JSON.stringify(patch) });
      if (res.ok) {
        const { reminder } = await res.json();
        setWorkspace((prev) =>
          prev ? { ...prev, reminders: prev.reminders.map((r) => (r.id === id ? reminder : r)) } : prev,
        );
      }
    },
    [mode, workspace],
  );

  // --- Expenses ---
  const createExpense = useCallback(
    async (input: {
      kind: 'expense' | 'income';
      amountNumeric: string;
      currency: string;
      category: string;
      description: string;
      merchant: string;
      paymentMethod: string;
      occurredDate: string;
    }) => {
      if (!workspace) return false;
      if (mode === 'demo') {
        setWorkspace((prev) =>
          prev
            ? {
                ...prev,
                expenses: [{ id: nextId(prev.expenses), ...input }, ...prev.expenses],
              }
            : prev,
        );
        notify(`${input.kind === 'income' ? 'Income' : 'Expense'} logged: ${input.description}`);
        return true;
      }
      const res = await authFetch('/api/v1/expenses', {
        method: 'POST',
        body: JSON.stringify(input),
        headers: { 'Idempotency-Key': `exp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}` },
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => null);
        setError(errBody?.error?.message ?? 'Could not save transaction.');
        return false;
      }
      const { expense } = await res.json();
      setWorkspace((prev) => (prev ? { ...prev, expenses: [expense, ...prev.expenses] } : prev));
      notify(`Transaction saved: ${expense.description}`);
      return true;
    },
    [mode, notify, workspace],
  );

  const deleteExpense = useCallback(
    async (id: number) => {
      if (!workspace) return;
      if (mode === 'demo') {
        setWorkspace((prev) => (prev ? { ...prev, expenses: prev.expenses.filter((e) => e.id !== id) } : prev));
        return;
      }
      const res = await authFetch(`/api/v1/expenses/${id}`, { method: 'DELETE' });
      if (res.ok) {
        setWorkspace((prev) => (prev ? { ...prev, expenses: prev.expenses.filter((e) => e.id !== id) } : prev));
      }
    },
    [mode, workspace],
  );

  // --- Learning ---
  const createStudySession = useCallback(
    async (input: { goalTitle: string; topic: string; durationMinutes: number; notes: string; studiedDate: string }) => {
      if (!workspace) return false;
      if (mode === 'demo') {
        setWorkspace((prev) =>
          prev
            ? {
                ...prev,
                studySessions: [{ id: nextId(prev.studySessions), ...input, completed: true }, ...prev.studySessions],
              }
            : prev,
        );
        notify(`Study logged: ${input.topic}`);
        return true;
      }
      const res = await authFetch('/api/v1/study-sessions', { method: 'POST', body: JSON.stringify(input) });
      if (!res.ok) return false;
      const { studySession } = await res.json();
      setWorkspace((prev) => (prev ? { ...prev, studySessions: [studySession, ...prev.studySessions] } : prev));
      notify(`Study logged: ${studySession.topic}`);
      return true;
    },
    [mode, notify, workspace],
  );

  // --- Projects ---
  const createProject = useCallback(
    async (input: { name: string; description: string; priority: Priority; repositoryUrl: string; targetDate: string | null }) => {
      if (!workspace) return false;
      if (mode === 'demo') {
        setWorkspace((prev) =>
          prev
            ? { ...prev, projects: [{ id: nextId(prev.projects), ...input, status: 'active' }, ...prev.projects] }
            : prev,
        );
        notify(`Project created: ${input.name}`);
        return true;
      }
      const res = await authFetch('/api/v1/projects', { method: 'POST', body: JSON.stringify(input) });
      if (!res.ok) return false;
      const { project } = await res.json();
      setWorkspace((prev) => (prev ? { ...prev, projects: [project, ...prev.projects] } : prev));
      notify(`Project saved: ${project.name}`);
      return true;
    },
    [mode, notify, workspace],
  );

  const createProjectTask = useCallback(
    async (input: { projectId: number; title: string; priority: Priority; dueDate: string | null; estimateHours: string }) => {
      if (!workspace) return false;
      if (mode === 'demo') {
        setWorkspace((prev) =>
          prev
            ? {
                ...prev,
                projectTasks: [
                  { id: nextId(prev.projectTasks), ...input, status: 'todo', blockerNote: '' },
                  ...prev.projectTasks,
                ],
              }
            : prev,
        );
        return true;
      }
      const res = await authFetch('/api/v1/project-tasks', { method: 'POST', body: JSON.stringify(input) });
      if (!res.ok) return false;
      const { projectTask } = await res.json();
      setWorkspace((prev) => (prev ? { ...prev, projectTasks: [projectTask, ...prev.projectTasks] } : prev));
      return true;
    },
    [mode, workspace],
  );

  const moveProjectTask = useCallback(
    async (id: number, status: ProjectTaskItem['status']) => {
      if (!workspace) return;
      if (mode === 'demo') {
        setWorkspace((prev) =>
          prev
            ? { ...prev, projectTasks: prev.projectTasks.map((pt) => (pt.id === id ? { ...pt, status } : pt)) }
            : prev,
        );
        return;
      }
      const res = await authFetch(`/api/v1/project-tasks/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      if (res.ok) {
        setWorkspace((prev) =>
          prev
            ? { ...prev, projectTasks: prev.projectTasks.map((pt) => (pt.id === id ? { ...pt, status } : pt)) }
            : prev,
        );
      }
    },
    [mode, workspace],
  );

  // --- Fitness ---
  const createMeal = useCallback(
    async (input: { name: string; mealType: 'breakfast' | 'lunch' | 'dinner' | 'snack'; calories: number; proteinG: number; carbsG: number; fatG: number; loggedDate: string }) => {
      if (!workspace) return false;
      if (mode === 'demo') {
        setWorkspace((prev) =>
          prev ? { ...prev, meals: [{ id: nextId(prev.meals), ...input, isEstimate: true }, ...prev.meals] } : prev,
        );
        notify(`Meal logged: ${input.name}`);
        return true;
      }
      const res = await authFetch('/api/v1/meals', { method: 'POST', body: JSON.stringify(input) });
      if (!res.ok) return false;
      const { meal } = await res.json();
      setWorkspace((prev) => (prev ? { ...prev, meals: [meal, ...prev.meals] } : prev));
      notify(`Meal saved: ${meal.name}`);
      return true;
    },
    [mode, notify, workspace],
  );

  const createWorkout = useCallback(
    async (input: { title: string; focusArea: string; durationMinutes: number; setsSummary: string; notes: string; loggedDate: string }) => {
      if (!workspace) return false;
      if (mode === 'demo') {
        setWorkspace((prev) =>
          prev ? { ...prev, workouts: [{ id: nextId(prev.workouts), ...input }, ...prev.workouts] } : prev,
        );
        notify(`Workout logged: ${input.title}`);
        return true;
      }
      const res = await authFetch('/api/v1/workouts', { method: 'POST', body: JSON.stringify(input) });
      if (!res.ok) return false;
      const { workout } = await res.json();
      setWorkspace((prev) => (prev ? { ...prev, workouts: [workout, ...prev.workouts] } : prev));
      notify(`Workout saved: ${workout.title}`);
      return true;
    },
    [mode, notify, workspace],
  );

  // --- Career ---
  const createJob = useCallback(
    async (input: Omit<JobApplicationItem, 'id'>) => {
      if (!workspace) return false;
      if (mode === 'demo') {
        setWorkspace((prev) => (prev ? { ...prev, jobs: [{ id: nextId(prev.jobs), ...input }, ...prev.jobs] } : prev));
        notify(`Role saved: ${input.company}`);
        return true;
      }
      const res = await authFetch('/api/v1/jobs', { method: 'POST', body: JSON.stringify(input) });
      if (!res.ok) return false;
      const { job } = await res.json();
      setWorkspace((prev) => (prev ? { ...prev, jobs: [job, ...prev.jobs] } : prev));
      return true;
    },
    [mode, notify, workspace],
  );

  const updateJobStatus = useCallback(
    async (id: number, status: JobApplicationItem['status']) => {
      if (!workspace) return;
      if (mode === 'demo') {
        setWorkspace((prev) => (prev ? { ...prev, jobs: prev.jobs.map((j) => (j.id === id ? { ...j, status } : j)) } : prev));
        return;
      }
      const res = await authFetch(`/api/v1/jobs/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
      if (res.ok) {
        setWorkspace((prev) => (prev ? { ...prev, jobs: prev.jobs.map((j) => (j.id === id ? { ...j, status } : j)) } : prev));
      }
    },
    [mode, workspace],
  );

  // --- Automations ---
  const toggleAutomation = useCallback(
    async (id: number, enabled: boolean) => {
      if (!workspace) return;
      if (mode === 'demo') {
        setWorkspace((prev) =>
          prev
            ? {
                ...prev,
                automations: prev.automations.map((a) =>
                  a.id === id ? { ...a, enabled, lastStatus: enabled ? 'Ready' : 'Paused' } : a,
                ),
              }
            : prev,
        );
        return;
      }
      const res = await authFetch(`/api/v1/automations/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ enabled }),
      });
      if (res.ok) {
        const { automation } = await res.json();
        setWorkspace((prev) =>
          prev ? { ...prev, automations: prev.automations.map((a) => (a.id === id ? automation : a)) } : prev,
        );
      }
    },
    [mode, workspace],
  );

  const updateAutomationSchedule = useCallback(
    async (id: number, triggerSchedule: string) => {
      if (!workspace) return false;
      if (mode === 'demo') {
        setWorkspace((prev) =>
          prev
            ? {
                ...prev,
                automations: prev.automations.map((a) => (a.id === id ? { ...a, triggerSchedule } : a)),
              }
            : prev,
        );
        notify('Automation time saved in this demo.');
        return true;
      }

      try {
        const res = await authFetch(`/api/v1/automations/${id}`, {
          method: 'PATCH',
          body: JSON.stringify({ triggerSchedule }),
        });
        const payload = await res.json().catch(() => null);
        if (!res.ok) {
          setError(payload?.error?.message ?? 'Could not save the automation time.');
          return false;
        }

        const { automation } = payload;
        setWorkspace((prev) =>
          prev ? { ...prev, automations: prev.automations.map((a) => (a.id === id ? automation : a)) } : prev,
        );
        notify('Automation time saved.');
        return true;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not save the automation time.');
        return false;
      }
    },
    [mode, notify, workspace],
  );

  const testAutomation = useCallback(
    async (id: number) => {
      if (!workspace) return;
      if (mode === 'demo') {
        const auto = workspace.automations.find((a) => a.id === id);
        if (!auto) return;
        const run = {
          id: nextId(workspace.automationRuns),
          automationId: auto.id,
          runKey: `preview_${auto.id}_${Date.now()}`,
          status: 'skipped' as const,
          summary: `Preview only for "${auto.name}". No scheduled worker or delivery action ran.`,
          executedAt: new Date().toISOString(),
        };
        setWorkspace((prev) =>
          prev
            ? {
                ...prev,
                automationRuns: [run, ...prev.automationRuns],
                automations: prev.automations.map((a) =>
                  a.id === id
                    ? { ...a, lastRunAt: run.executedAt, lastStatus: 'Preview only' }
                    : a,
                ),
              }
            : prev,
        );
        notify(`Preview created for "${auto.name}"`);
        return;
      }
      const res = await authFetch(`/api/v1/automations/${id}/test`, { method: 'POST' });
      if (res.ok) {
        const { run } = await res.json();
        setWorkspace((prev) =>
          prev ? { ...prev, automationRuns: [run, ...prev.automationRuns] } : prev,
        );
        notify('Automation preview recorded. No scheduled action was executed.');
      }
    },
    [mode, notify, workspace],
  );

  // --- Assistant ---
  const sendAssistantPrompt = useCallback(
    async (prompt: string) => {
      if (!workspace || !prompt.trim()) return;
      setError(null);
      if (mode === 'demo') {
        const userMsg = {
          id: nextId(workspace.assistantMessages),
          role: 'user' as const,
          content: prompt.trim(),
          toolName: null,
          toolArgsJson: null,
          toolResultJson: null,
          status: 'completed',
          createdAt: new Date().toISOString(),
        };
        const parsed = parseQuickCapture(prompt, today);
        let replyText = '';
        let toolName: string | null = null;
        let toolArgs: string | null = null;
        let toolRes: string | null = null;

        if (prompt.toLowerCase().includes('summar') || prompt.toLowerCase().includes('today') && !prompt.toLowerCase().includes('remind') && !prompt.toLowerCase().includes('add')) {
          const open = workspace.tasks.filter((t) => t.dueDate === today && t.status !== 'completed');
          const done = workspace.tasks.filter((t) => t.dueDate === today && t.status === 'completed');
          toolName = 'get_today_summary';
          toolArgs = JSON.stringify({ date: today });
          toolRes = JSON.stringify({ open: open.length, completed: done.length });
          replyText = `Today you have ${open.length} open tasks and ${done.length} completed. (Local preview mode — sign in with Google to run the live Gemini assistant on PostgreSQL.)`;
        } else if (parsed.kind === 'task') {
          await createTask({
            title: parsed.title,
            priority: parsed.priority,
            dueDate: parsed.dueDate,
            startTime: parsed.startTime,
            durationMinutes: parsed.durationMinutes,
            category: parsed.category,
          });
          toolName = 'create_task';
          toolArgs = JSON.stringify(parsed);
          toolRes = JSON.stringify({ ok: true });
          replyText = `Created task "${parsed.title}" for ${parsed.dueDate}${parsed.startTime ? ` at ${parsed.startTime}` : ''}. (Parsed locally in demo preview; sign in with Google to use the live Gemini assistant.)`;
        } else if (parsed.kind === 'expense') {
          await createExpense({
            kind: 'expense',
            amountNumeric: parsed.amountNumeric,
            currency: parsed.currency,
            category: parsed.category,
            description: parsed.description,
            merchant: '',
            paymentMethod: 'UPI',
            occurredDate: parsed.occurredDate,
          });
          toolName = 'log_expense';
          toolArgs = JSON.stringify(parsed);
          toolRes = JSON.stringify({ ok: true });
          replyText = `Logged expense ${parsed.currency} ${parsed.amountNumeric} under ${parsed.category} (${parsed.description}).`;
        } else if (parsed.kind === 'study') {
          await createStudySession({
            goalTitle: parsed.goalTitle,
            topic: parsed.topic,
            durationMinutes: parsed.durationMinutes,
            notes: '',
            studiedDate: parsed.studiedDate,
          });
          toolName = 'create_study_session';
          toolArgs = JSON.stringify(parsed);
          toolRes = JSON.stringify({ ok: true });
          replyText = `Logged ${parsed.durationMinutes} min study session for "${parsed.topic}".`;
        } else if (parsed.kind === 'meal') {
          await createMeal({
            name: parsed.name,
            mealType: parsed.mealType,
            calories: parsed.calories,
            proteinG: 0,
            carbsG: 0,
            fatG: 0,
            loggedDate: parsed.loggedDate,
          });
          toolName = 'log_meal';
          toolArgs = JSON.stringify(parsed);
          toolRes = JSON.stringify({ ok: true });
          replyText = `Logged ${parsed.mealType}: "${parsed.name}" (${parsed.calories} estimated kcal).`;
        } else {
          replyText = parsed.error;
        }

        setWorkspace((prev) =>
          prev
            ? {
                ...prev,
                assistantMessages: [
                  ...prev.assistantMessages,
                  userMsg,
                  {
                    id: userMsg.id + 1,
                    role: 'assistant',
                    content: replyText,
                    toolName,
                    toolArgsJson: toolArgs,
                    toolResultJson: toolRes,
                    status: 'completed',
                    createdAt: new Date().toISOString(),
                  },
                ],
              }
            : prev,
        );
        return;
      }

      setLoading(true);
      try {
        const res = await authFetch('/api/v1/assistant/messages', {
          method: 'POST',
          body: JSON.stringify({ prompt }),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok) {
          throw new Error(data?.error?.message ?? 'Assistant request failed.');
        }
        setWorkspace(data.workspace);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Assistant request failed.');
      } finally {
        setLoading(false);
      }
    },
    [createExpense, createMeal, createStudySession, createTask, mode, today, workspace],
  );

  const clearAssistantHistory = useCallback(async () => {
    if (!workspace) return;
    if (mode === 'demo') {
      setWorkspace((prev) => (prev ? { ...prev, assistantMessages: [] } : prev));
      notify('Conversation cleared.');
      return;
    }
    const res = await authFetch('/api/v1/assistant/messages', { method: 'DELETE' });
    if (res.ok) {
      setWorkspace((prev) => (prev ? { ...prev, assistantMessages: [] } : prev));
      notify('Conversation history deleted.');
    }
  }, [mode, notify, workspace]);

  // --- Profile ---
  const updateProfile = useCallback(
    async (patch: Partial<UserProfile>) => {
      if (!workspace) return false;
      if (mode === 'demo') {
        setWorkspace((prev) =>
          prev
            ? {
                ...prev,
                profile: { ...prev.profile, ...patch },
                automations:
                  patch.morningBriefTime !== undefined || patch.timezone !== undefined
                    ? prev.automations.map((automation) =>
                        automation.name === 'Morning briefing'
                          ? {
                              ...automation,
                              triggerSchedule: `Daily at ${patch.morningBriefTime ?? prev.profile.morningBriefTime} ${patch.timezone ?? prev.profile.timezone}`,
                            }
                          : automation,
                      )
                    : prev.automations,
              }
            : prev,
        );
        notify('Preferences updated locally.');
        return true;
      }
      const res = await authFetch('/api/v1/profile', {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      if (!res.ok) {
        setError('Could not save settings.');
        return false;
      }
      const { profile } = await res.json();
      setWorkspace((prev) => (prev ? { ...prev, profile } : prev));
      notify('Preferences saved to PostgreSQL.');
      return true;
    },
    [mode, notify, workspace],
  );

  return {
    mode,
    firebaseUser,
    workspace,
    today,
    loading,
    error,
    toast,
    setError,
    enterDemo,
    handleSignIn,
    handleEmailAuth,
    handlePasswordReset,
    handleSignOut,
    createTask,
    updateTask,
    deleteTask,
    addSubtask,
    toggleSubtask,
    createHabit,
    toggleHabitEntry,
    deleteHabit,
    createReminder,
    updateReminder,
    createExpense,
    deleteExpense,
    createStudySession,
    createProject,
    createProjectTask,
    moveProjectTask,
    createMeal,
    createWorkout,
    createJob,
    updateJobStatus,
    toggleAutomation,
    updateAutomationSchedule,
    testAutomation,
    sendAssistantPrompt,
    clearAssistantHistory,
    updateProfile,
  };
}
