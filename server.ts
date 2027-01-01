import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { and, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import { db } from './src/db/index.ts';
import {
  assistantMessages,
  automationRuns,
  automations,
  expenses,
  fitnessMeals,
  habitEntries,
  habits,
  jobApplications,
  projectTasks,
  projects,
  reminders,
  studySessions,
  subtasks,
  tasks,
  users,
  workouts,
} from './src/db/schema.ts';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  assertTaskOwned,
  getOrCreateUser,
  loadWorkspaceSnapshot,
  logAudit,
} from './src/server/workspace.ts';
import { handleAssistantPrompt } from './src/server/assistant.ts';
import { startReminderEmailWorker } from './src/server/reminderWorker.ts';
import { currencyCodeSchema, decimalAmountSchema, isoDateSchema, localTimeSchema, timeZoneSchema } from './src/utils/validation.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env['PORT'] ?? 3000);
const isProduction = process.env['NODE_ENV'] === 'production';

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));

// Public liveness check — no eager DB connection
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', service: 'dailyos' });
});

// Readiness check — unlike liveness, this verifies the database is reachable.
app.get('/api/ready', async (_req: Request, res: Response) => {
  try {
    await db.execute(sql`select 1`);
    res.json({ status: 'ready', service: 'dailyos', dependencies: { postgres: 'ok' } });
  } catch (error) {
    console.error('DailyOS readiness check failed:', error);
    res.status(503).json({
      status: 'not_ready',
      service: 'dailyos',
      dependencies: { postgres: 'unavailable' },
    });
  }
});

async function resolveUser(req: AuthRequest) {
  const uid = req.user!.uid;
  const email = req.user!.email ?? '';
  const name = typeof req.user!.name === 'string' ? req.user!.name : undefined;
  return getOrCreateUser(uid, email, name);
}

function sendZodError(res: Response, issues: z.ZodIssue[]) {
  res.status(400).json({
    error: {
      code: 'VALIDATION_ERROR',
      message: issues[0]?.message ?? 'Invalid request payload.',
      details: issues.map((i) => ({ field: i.path.join('.'), issue: i.message })),
    },
  });
}

function parseId(raw: string): number | null {
  const id = Number(raw);
  return Number.isInteger(id) && id > 0 ? id : null;
}

// Workspace bootstrap
app.get('/api/v1/workspace', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await resolveUser(req);
    // Never populate authenticated accounts with demo transactions, meals, jobs or emails.
    // The sample workspace is reserved for the explicit local/demo preview mode.
    if (!user.starterSeeded) {
      await db.update(users).set({ starterSeeded: true, updatedAt: new Date() }).where(eq(users.id, user.id));
    }
    const snapshot = await loadWorkspaceSnapshot(user.id);
    res.json(snapshot);
  } catch (error) {
    console.error('GET /api/v1/workspace error:', error);
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Failed to load workspace.' } });
  }
});

// Profile / Settings
const profileSchema = z.object({
  displayName: z.string().min(1).max(80).optional(),
  timezone: timeZoneSchema.optional(),
  currency: currencyCodeSchema.optional(),
  monthlyBudgetNumeric: decimalAmountSchema.optional(),
  morningBriefTime: localTimeSchema.optional(),
  eveningReviewTime: localTimeSchema.optional(),
});

app.patch('/api/v1/profile', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = profileSchema.safeParse(req.body);
  if (!parsed.success) {
    sendZodError(res, parsed.error.issues);
    return;
  }
  try {
    const user = await resolveUser(req);
    const [updated] = await db
      .update(users)
      .set({ ...parsed.data, updatedAt: new Date() })
      .where(eq(users.id, user.id))
      .returning();
    if (parsed.data.morningBriefTime !== undefined || parsed.data.timezone !== undefined) {
      await db
        .update(automations)
        .set({ triggerSchedule: `Daily at ${updated.morningBriefTime} ${updated.timezone}` })
        .where(and(eq(automations.userId, user.id), eq(automations.name, 'Morning briefing')));
    }
    await logAudit(user.id, 'profile.updated', 'user', user.id, 'Updated DailyOS preferences.');
    res.json({ profile: updated });
  } catch (error) {
    console.error('PATCH /api/v1/profile error:', error);
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Failed to update settings.' } });
  }
});

// Tasks
const taskCreateSchema = z.object({
  title: z.string().min(1).max(160),
  notes: z.string().max(1000).optional(),
  priority: z.enum(['low', 'medium', 'high']).optional(),
  dueDate: isoDateSchema,
  startTime: localTimeSchema.nullable().optional(),
  durationMinutes: z.number().int().min(15).max(480).optional(),
  category: z.string().min(1).max(40).optional(),
  isRecurring: z.boolean().optional(),
  recurrenceRule: z.string().max(80).nullable().optional(),
});

app.post('/api/v1/tasks', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = taskCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    sendZodError(res, parsed.error.issues);
    return;
  }
  try {
    const user = await resolveUser(req);
    const rawIdem = typeof req.headers['idempotency-key'] === 'string' ? req.headers['idempotency-key'].trim().slice(0, 100) : '';
    const idem = rawIdem || null;
    const d = parsed.data;
    const values = {
      userId: user.id,
      title: d.title.trim(),
      notes: d.notes ?? '',
      priority: d.priority ?? 'medium',
      dueDate: d.dueDate,
      startTime: d.startTime ?? null,
      durationMinutes: d.durationMinutes ?? 30,
      category: d.category ?? 'Personal',
      isRecurring: d.isRecurring ?? false,
      recurrenceRule: d.recurrenceRule ?? null,
      idempotencyKey: idem,
    };
    let created: typeof tasks.$inferSelect | undefined;
    if (idem) {
      [created] = await db
        .insert(tasks)
        .values(values)
        .onConflictDoNothing({ target: [tasks.userId, tasks.idempotencyKey] })
        .returning();
      if (!created) {
        const [existing] = await db
          .select()
          .from(tasks)
          .where(and(eq(tasks.userId, user.id), eq(tasks.idempotencyKey, idem)))
          .limit(1);
        if (existing) {
          res.status(200).json({ task: existing, deduplicated: true });
          return;
        }
        throw new Error('Task idempotency conflict could not be resolved.');
      }
    } else {
      [created] = await db.insert(tasks).values(values).returning();
    }
    if (!created) throw new Error('Task insert returned no record.');
    await logAudit(user.id, 'task.created', 'task', created.id, `Added task: ${created.title}`);
    res.status(201).json({ task: created, deduplicated: false });
  } catch (error) {
    console.error('POST /api/v1/tasks error:', error);
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Failed to create task.' } });
  }
});

const taskUpdateSchema = taskCreateSchema.partial().extend({
  status: z.enum(['todo', 'in_progress', 'blocked', 'completed', 'cancelled', 'archived']).optional(),
});

app.patch('/api/v1/tasks/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  const id = parseId(req.params.id);
  if (!id) {
    res.status(400).json({ error: { code: 'BAD_ID', message: 'Invalid task ID.' } });
    return;
  }
  const parsed = taskUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    sendZodError(res, parsed.error.issues);
    return;
  }
  try {
    const user = await resolveUser(req);
    const patch: Record<string, unknown> = { ...parsed.data, updatedAt: new Date() };
    if (parsed.data.status === 'completed') patch.completedAt = new Date();
    else if (parsed.data.status) patch.completedAt = null;
    const [updated] = await db
      .update(tasks)
      .set(patch)
      .where(and(eq(tasks.id, id), eq(tasks.userId, user.id)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Task not found.' } });
      return;
    }
    res.json({ task: updated });
  } catch (error) {
    console.error('PATCH /api/v1/tasks/:id error:', error);
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Failed to update task.' } });
  }
});

app.delete('/api/v1/tasks/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  const id = parseId(req.params.id);
  if (!id) {
    res.status(400).json({ error: { code: 'BAD_ID', message: 'Invalid task ID.' } });
    return;
  }
  try {
    const user = await resolveUser(req);
    const [deleted] = await db
      .delete(tasks)
      .where(and(eq(tasks.id, id), eq(tasks.userId, user.id)))
      .returning({ id: tasks.id, title: tasks.title });
    if (!deleted) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Task not found.' } });
      return;
    }
    await logAudit(user.id, 'task.deleted', 'task', deleted.id, `Deleted task: ${deleted.title}`);
    res.json({ ok: true, id: deleted.id });
  } catch (error) {
    console.error('DELETE /api/v1/tasks/:id error:', error);
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Failed to delete task.' } });
  }
});

// Subtasks
app.post('/api/v1/tasks/:id/subtasks', requireAuth, async (req: AuthRequest, res: Response) => {
  const taskId = parseId(req.params.id);
  const parsed = z.object({ title: z.string().min(1).max(160) }).safeParse(req.body);
  if (!taskId || !parsed.success) {
    res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Valid task ID and title required.' } });
    return;
  }
  try {
    const user = await resolveUser(req);
    if (!(await assertTaskOwned(user.id, taskId))) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Task not found.' } });
      return;
    }
    const [created] = await db
      .insert(subtasks)
      .values({ userId: user.id, taskId, title: parsed.data.title.trim() })
      .returning();
    res.status(201).json({ subtask: created });
  } catch (error) {
    console.error('POST subtask error:', error);
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Failed to add subtask.' } });
  }
});

app.patch('/api/v1/subtasks/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  const id = parseId(req.params.id);
  const parsed = z.object({ completed: z.boolean() }).safeParse(req.body);
  if (!id || !parsed.success) {
    res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid subtask update.' } });
    return;
  }
  try {
    const user = await resolveUser(req);
    const [updated] = await db
      .update(subtasks)
      .set({ completed: parsed.data.completed })
      .where(and(eq(subtasks.id, id), eq(subtasks.userId, user.id)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Subtask not found.' } });
      return;
    }
    res.json({ subtask: updated });
  } catch (error) {
    console.error('PATCH subtask error:', error);
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Failed to update subtask.' } });
  }
});

// Habits & Toggle
const habitCreateSchema = z.object({
  title: z.string().min(1).max(120),
  category: z.string().min(1).max(40).optional(),
  targetPerWeek: z.number().int().min(1).max(7).optional(),
  cueTime: localTimeSchema.optional(),
});

app.post('/api/v1/habits', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = habitCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    sendZodError(res, parsed.error.issues);
    return;
  }
  try {
    const user = await resolveUser(req);
    const [created] = await db
      .insert(habits)
      .values({
        userId: user.id,
        title: parsed.data.title.trim(),
        category: parsed.data.category ?? 'Routine',
        targetPerWeek: parsed.data.targetPerWeek ?? 7,
        cueTime: parsed.data.cueTime ?? '08:00',
      })
      .returning();
    res.status(201).json({ habit: created });
  } catch (error) {
    console.error('POST /api/v1/habits error:', error);
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Failed to create habit.' } });
  }
});

app.post('/api/v1/habits/:id/toggle', requireAuth, async (req: AuthRequest, res: Response) => {
  const habitId = parseId(req.params.id);
  const parsed = z.object({ entryDate: isoDateSchema, completed: z.boolean() }).safeParse(req.body);
  if (!habitId || !parsed.success) {
    res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid habit toggle request.' } });
    return;
  }
  try {
    const user = await resolveUser(req);
    const [owned] = await db
      .select({ id: habits.id })
      .from(habits)
      .where(and(eq(habits.id, habitId), eq(habits.userId, user.id)))
      .limit(1);
    if (!owned) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Habit not found.' } });
      return;
    }
    const [entry] = await db
      .insert(habitEntries)
      .values({
        userId: user.id,
        habitId,
        entryDate: parsed.data.entryDate,
        completed: parsed.data.completed,
      })
      .onConflictDoUpdate({
        target: [habitEntries.habitId, habitEntries.entryDate],
        set: { completed: parsed.data.completed },
      })
      .returning();
    res.json({ entry });
  } catch (error) {
    console.error('POST habit toggle error:', error);
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Failed to update habit.' } });
  }
});

app.delete('/api/v1/habits/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  const id = parseId(req.params.id);
  if (!id) {
    res.status(400).json({ error: { code: 'BAD_ID', message: 'Invalid habit ID.' } });
    return;
  }
  try {
    const user = await resolveUser(req);
    await db.delete(habits).where(and(eq(habits.id, id), eq(habits.userId, user.id)));
    res.json({ ok: true, id });
  } catch (error) {
    console.error('DELETE habit error:', error);
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Failed to delete habit.' } });
  }
});

// Reminders
app.post('/api/v1/reminders', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = z.object({
    title: z.string().min(1).max(160),
    remindDate: isoDateSchema,
    remindTime: localTimeSchema,
    taskId: z.number().int().positive().nullable().optional(),
  }).safeParse(req.body);
  if (!parsed.success) {
    sendZodError(res, parsed.error.issues);
    return;
  }
  try {
    const user = await resolveUser(req);
    if (parsed.data.taskId && !(await assertTaskOwned(user.id, parsed.data.taskId))) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Linked task not found.' } });
      return;
    }
    const [created] = await db
      .insert(reminders)
      .values({
        userId: user.id,
        title: parsed.data.title.trim(),
        remindDate: parsed.data.remindDate,
        remindTime: parsed.data.remindTime,
        taskId: parsed.data.taskId ?? null,
      })
      .returning();
    res.status(201).json({ reminder: created });
  } catch (error) {
    console.error('POST reminder error:', error);
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Failed to create reminder.' } });
  }
});

app.patch('/api/v1/reminders/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  const id = parseId(req.params.id);
  const parsed = z.object({
    status: z.enum(['pending', 'snoozed', 'dismissed', 'completed']).optional(),
    remindTime: localTimeSchema.optional(),
    remindDate: isoDateSchema.optional(),
  }).safeParse(req.body);
  if (!id || !parsed.success) {
    res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid reminder update.' } });
    return;
  }
  try {
    const user = await resolveUser(req);
    const [current] = await db
      .select({ status: reminders.status, remindDate: reminders.remindDate, remindTime: reminders.remindTime })
      .from(reminders)
      .where(and(eq(reminders.id, id), eq(reminders.userId, user.id)))
      .limit(1);
    if (!current) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Reminder not found.' } });
      return;
    }
    const notificationScheduleChanged =
      (parsed.data.remindDate !== undefined && parsed.data.remindDate !== current.remindDate) ||
      (parsed.data.remindTime !== undefined && parsed.data.remindTime !== current.remindTime) ||
      (parsed.data.status === 'pending' && current.status !== 'pending');
    const [updated] = await db
      .update(reminders)
      .set({ ...parsed.data, ...(notificationScheduleChanged ? { emailNotifiedAt: null } : {}) })
      .where(and(eq(reminders.id, id), eq(reminders.userId, user.id)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Reminder not found.' } });
      return;
    }
    res.json({ reminder: updated });
  } catch (error) {
    console.error('PATCH reminder error:', error);
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Failed to update reminder.' } });
  }
});

// Expenses
const expenseSchema = z.object({
  kind: z.enum(['expense', 'income']).optional(),
  amountNumeric: decimalAmountSchema,
  currency: currencyCodeSchema.optional(),
  category: z.string().min(1).max(40),
  description: z.string().min(1).max(160),
  merchant: z.string().max(80).optional(),
  paymentMethod: z.string().max(40).optional(),
  occurredDate: isoDateSchema,
});

app.post('/api/v1/expenses', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = expenseSchema.safeParse(req.body);
  if (!parsed.success) {
    sendZodError(res, parsed.error.issues);
    return;
  }
  try {
    const user = await resolveUser(req);
    const rawIdem = typeof req.headers['idempotency-key'] === 'string' ? req.headers['idempotency-key'].trim().slice(0, 100) : '';
    const idem = rawIdem || null;
    const d = parsed.data;
    const values = {
      userId: user.id,
      kind: d.kind ?? 'expense',
      amountNumeric: d.amountNumeric,
      currency: (d.currency ?? user.currency).toUpperCase(),
      category: d.category,
      description: d.description.trim(),
      merchant: d.merchant ?? '',
      paymentMethod: d.paymentMethod ?? 'UPI',
      occurredDate: d.occurredDate,
      idempotencyKey: idem,
    };
    let created: typeof expenses.$inferSelect | undefined;
    if (idem) {
      [created] = await db
        .insert(expenses)
        .values(values)
        .onConflictDoNothing({ target: [expenses.userId, expenses.idempotencyKey] })
        .returning();
      if (!created) {
        const [existing] = await db
          .select()
          .from(expenses)
          .where(and(eq(expenses.userId, user.id), eq(expenses.idempotencyKey, idem)))
          .limit(1);
        if (existing) {
          res.status(200).json({ expense: existing, deduplicated: true });
          return;
        }
        throw new Error('Expense idempotency conflict could not be resolved.');
      }
    } else {
      [created] = await db.insert(expenses).values(values).returning();
    }
    if (!created) throw new Error('Expense insert returned no record.');
    await logAudit(user.id, 'expense.created', 'expense', created.id, `${created.kind}: ${created.currency} ${created.amountNumeric} - ${created.description}`);
    res.status(201).json({ expense: created, deduplicated: false });
  } catch (error) {
    console.error('POST expense error:', error);
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Failed to save transaction.' } });
  }
});

app.delete('/api/v1/expenses/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  const id = parseId(req.params.id);
  if (!id) {
    res.status(400).json({ error: { code: 'BAD_ID', message: 'Invalid transaction ID.' } });
    return;
  }
  try {
    const user = await resolveUser(req);
    await db.delete(expenses).where(and(eq(expenses.id, id), eq(expenses.userId, user.id)));
    res.json({ ok: true, id });
  } catch (error) {
    console.error('DELETE expense error:', error);
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Failed to delete transaction.' } });
  }
});

// Study sessions
app.post('/api/v1/study-sessions', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = z.object({
    goalTitle: z.string().min(1).max(100),
    topic: z.string().min(1).max(140),
    durationMinutes: z.number().int().min(5).max(600),
    notes: z.string().max(600).optional(),
    studiedDate: isoDateSchema,
  }).safeParse(req.body);
  if (!parsed.success) {
    sendZodError(res, parsed.error.issues);
    return;
  }
  try {
    const user = await resolveUser(req);
    const [created] = await db
      .insert(studySessions)
      .values({ userId: user.id, ...parsed.data, notes: parsed.data.notes ?? '' })
      .returning();
    res.status(201).json({ studySession: created });
  } catch (error) {
    console.error('POST study error:', error);
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Failed to log study session.' } });
  }
});

// Projects & Project Tasks
app.post('/api/v1/projects', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = z.object({
    name: z.string().min(1).max(120),
    description: z.string().max(500).optional(),
    status: z.enum(['active', 'planning', 'paused', 'completed']).optional(),
    priority: z.enum(['low', 'medium', 'high']).optional(),
    repositoryUrl: z.string().max(240).optional(),
    targetDate: isoDateSchema.nullable().optional(),
  }).safeParse(req.body);
  if (!parsed.success) {
    sendZodError(res, parsed.error.issues);
    return;
  }
  try {
    const user = await resolveUser(req);
    const [created] = await db
      .insert(projects)
      .values({
        userId: user.id,
        name: parsed.data.name.trim(),
        description: parsed.data.description ?? '',
        status: parsed.data.status ?? 'active',
        priority: parsed.data.priority ?? 'medium',
        repositoryUrl: parsed.data.repositoryUrl ?? '',
        targetDate: parsed.data.targetDate ?? null,
      })
      .returning();
    res.status(201).json({ project: created });
  } catch (error) {
    console.error('POST project error:', error);
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Failed to create project.' } });
  }
});

app.post('/api/v1/project-tasks', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = z.object({
    projectId: z.number().int().positive(),
    title: z.string().min(1).max(160),
    status: z.enum(['todo', 'in_progress', 'review', 'done']).optional(),
    priority: z.enum(['low', 'medium', 'high']).optional(),
    dueDate: isoDateSchema.nullable().optional(),
    estimateHours: z.string().max(10).optional(),
    blockerNote: z.string().max(200).optional(),
  }).safeParse(req.body);
  if (!parsed.success) {
    sendZodError(res, parsed.error.issues);
    return;
  }
  try {
    const user = await resolveUser(req);
    const [proj] = await db
      .select({ id: projects.id })
      .from(projects)
      .where(and(eq(projects.id, parsed.data.projectId), eq(projects.userId, user.id)))
      .limit(1);
    if (!proj) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Project not found.' } });
      return;
    }
    const [created] = await db
      .insert(projectTasks)
      .values({
        userId: user.id,
        projectId: parsed.data.projectId,
        title: parsed.data.title.trim(),
        status: parsed.data.status ?? 'todo',
        priority: parsed.data.priority ?? 'medium',
        dueDate: parsed.data.dueDate ?? null,
        estimateHours: parsed.data.estimateHours ?? '1.0',
        blockerNote: parsed.data.blockerNote ?? '',
      })
      .returning();
    res.status(201).json({ projectTask: created });
  } catch (error) {
    console.error('POST project task error:', error);
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Failed to add project task.' } });
  }
});

app.patch('/api/v1/project-tasks/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  const id = parseId(req.params.id);
  const parsed = z.object({ status: z.enum(['todo', 'in_progress', 'review', 'done']) }).safeParse(req.body);
  if (!id || !parsed.success) {
    res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid status update.' } });
    return;
  }
  try {
    const user = await resolveUser(req);
    const [updated] = await db
      .update(projectTasks)
      .set({ status: parsed.data.status })
      .where(and(eq(projectTasks.id, id), eq(projectTasks.userId, user.id)))
      .returning();
    res.json({ projectTask: updated });
  } catch (error) {
    console.error('PATCH project task error:', error);
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Failed to update project task.' } });
  }
});

// Fitness: Meals & Workouts
app.post('/api/v1/meals', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = z.object({
    name: z.string().min(1).max(140),
    mealType: z.enum(['breakfast', 'lunch', 'dinner', 'snack']),
    calories: z.number().int().min(0).max(5000),
    proteinG: z.number().int().min(0).max(300).optional(),
    carbsG: z.number().int().min(0).max(500).optional(),
    fatG: z.number().int().min(0).max(300).optional(),
    loggedDate: isoDateSchema,
  }).safeParse(req.body);
  if (!parsed.success) {
    sendZodError(res, parsed.error.issues);
    return;
  }
  try {
    const user = await resolveUser(req);
    const [created] = await db
      .insert(fitnessMeals)
      .values({ userId: user.id, ...parsed.data, proteinG: parsed.data.proteinG ?? 0, carbsG: parsed.data.carbsG ?? 0, fatG: parsed.data.fatG ?? 0, isEstimate: true })
      .returning();
    res.status(201).json({ meal: created });
  } catch (error) {
    console.error('POST meal error:', error);
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Failed to log meal.' } });
  }
});

app.post('/api/v1/workouts', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = z.object({
    title: z.string().min(1).max(140),
    focusArea: z.string().min(1).max(60),
    durationMinutes: z.number().int().min(5).max(360),
    setsSummary: z.string().max(240).optional(),
    notes: z.string().max(500).optional(),
    loggedDate: isoDateSchema,
  }).safeParse(req.body);
  if (!parsed.success) {
    sendZodError(res, parsed.error.issues);
    return;
  }
  try {
    const user = await resolveUser(req);
    const [created] = await db
      .insert(workouts)
      .values({ userId: user.id, ...parsed.data, setsSummary: parsed.data.setsSummary ?? '', notes: parsed.data.notes ?? '' })
      .returning();
    res.status(201).json({ workout: created });
  } catch (error) {
    console.error('POST workout error:', error);
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Failed to log workout.' } });
  }
});

// Career applications
app.post('/api/v1/jobs', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = z.object({
    company: z.string().min(1).max(120),
    role: z.string().min(1).max(140),
    location: z.string().max(100).optional(),
    status: z.enum(['saved', 'interested', 'applied', 'screening', 'interview', 'offer', 'rejected', 'withdrawn', 'closed']).optional(),
    salaryRange: z.string().max(80).optional(),
    sourceUrl: z.string().max(300).optional(),
    followUpDate: isoDateSchema.nullable().optional(),
    matchNotes: z.string().max(400).optional(),
  }).safeParse(req.body);
  if (!parsed.success) {
    sendZodError(res, parsed.error.issues);
    return;
  }
  try {
    const user = await resolveUser(req);
    const [created] = await db
      .insert(jobApplications)
      .values({
        userId: user.id,
        company: parsed.data.company.trim(),
        role: parsed.data.role.trim(),
        location: parsed.data.location ?? 'Remote',
        status: parsed.data.status ?? 'saved',
        salaryRange: parsed.data.salaryRange ?? '',
        sourceUrl: parsed.data.sourceUrl ?? '',
        followUpDate: parsed.data.followUpDate ?? null,
        matchNotes: parsed.data.matchNotes ?? '',
      })
      .returning();
    res.status(201).json({ job: created });
  } catch (error) {
    console.error('POST job error:', error);
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Failed to save job.' } });
  }
});

app.patch('/api/v1/jobs/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  const id = parseId(req.params.id);
  const parsed = z.object({ status: z.enum(['saved', 'interested', 'applied', 'screening', 'interview', 'offer', 'rejected', 'withdrawn', 'closed']) }).safeParse(req.body);
  if (!id || !parsed.success) {
    res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid status update.' } });
    return;
  }
  try {
    const user = await resolveUser(req);
    const [updated] = await db
      .update(jobApplications)
      .set({ status: parsed.data.status })
      .where(and(eq(jobApplications.id, id), eq(jobApplications.userId, user.id)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Job application not found.' } });
      return;
    }
    res.json({ job: updated });
  } catch (error) {
    console.error('PATCH job error:', error);
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Failed to update job.' } });
  }
});

// Automations & test run
app.patch('/api/v1/automations/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  const id = parseId(req.params.id);
  const parsed = z.object({
    enabled: z.boolean().optional(),
    triggerSchedule: z.string().regex(/^Daily at (?:[01]\d|2[0-3]):[0-5]\d(?:\s+.+)?$/, 'Only daily time schedules can be edited.').optional(),
  }).refine((value) => value.enabled !== undefined || value.triggerSchedule !== undefined).safeParse(req.body);
  if (!id || !parsed.success) {
    res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Provide a valid enabled state or daily schedule time.' } });
    return;
  }
  try {
    const user = await resolveUser(req);
    const update: Partial<typeof automations.$inferInsert> = {};
    if (parsed.data.enabled !== undefined) {
      update.enabled = parsed.data.enabled;
      update.lastStatus = parsed.data.enabled ? 'Ready' : 'Paused';
    }
    if (parsed.data.triggerSchedule !== undefined) {
      update.triggerSchedule = parsed.data.triggerSchedule;
    }
    const [updated] = await db
      .update(automations)
      .set(update)
      .where(and(eq(automations.id, id), eq(automations.userId, user.id)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Automation not found.' } });
      return;
    }
    if (parsed.data.triggerSchedule !== undefined) {
      await logAudit(user.id, 'automation.schedule_updated', 'automation', updated.id, `Updated schedule for ${updated.name}: ${updated.triggerSchedule}`);
      if (updated.name === 'Morning briefing') {
        const time = /^Daily at (\d{2}:\d{2})/.exec(updated.triggerSchedule)?.[1];
        if (time) {
          await db.update(users).set({ morningBriefTime: time }).where(eq(users.id, user.id));
        }
      }
    }
    res.json({ automation: updated });
  } catch (error) {
    console.error('PATCH automation error:', error);
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Failed to update automation.' } });
  }
});

app.post('/api/v1/automations/:id/test', requireAuth, async (req: AuthRequest, res: Response) => {
  const id = parseId(req.params.id);
  if (!id) {
    res.status(400).json({ error: { code: 'BAD_ID', message: 'Invalid automation ID.' } });
    return;
  }
  try {
    const user = await resolveUser(req);
    const [auto] = await db
      .select()
      .from(automations)
      .where(and(eq(automations.id, id), eq(automations.userId, user.id)))
      .limit(1);
    if (!auto) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Automation not found.' } });
      return;
    }
    const status = 'skipped';
    const summary = `Preview only for "${auto.name}". The scheduled worker and delivery runtime are not connected in this build; no external action was executed.`;
    const [run] = await db
      .insert(automationRuns)
      .values({
        userId: user.id,
        automationId: auto.id,
        runKey: `test_${auto.id}_${Date.now()}`,
        status,
        summary,
      })
      .returning();
    await db
      .update(automations)
      .set({ lastRunAt: new Date(), lastStatus: 'Preview only' })
      .where(eq(automations.id, auto.id));
    await logAudit(user.id, 'automation.tested', 'automation', auto.id, summary);
    res.json({ run });
  } catch (error) {
    console.error('POST automation test error:', error);
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Failed to run automation test.' } });
  }
});

// AI Assistant (Server-side Gemini API with tool registry)
app.post('/api/v1/assistant/messages', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = z.object({ prompt: z.string().min(1).max(2000) }).safeParse(req.body);
  if (!parsed.success) {
    sendZodError(res, parsed.error.issues);
    return;
  }
  try {
    const user = await resolveUser(req);
    const reply = await handleAssistantPrompt(user.id, user.timezone, user.currency, parsed.data.prompt.trim());
    const snapshot = await loadWorkspaceSnapshot(user.id);
    res.json({ reply, workspace: snapshot });
  } catch (error: unknown) {
    console.error('POST /api/v1/assistant/messages error:', error);
    const message = error instanceof Error ? error.message : 'Assistant request failed.';
    res.status(502).json({ error: { code: 'ASSISTANT_ERROR', message } });
  }
});

app.delete('/api/v1/assistant/messages', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await resolveUser(req);
    await db.delete(assistantMessages).where(eq(assistantMessages.userId, user.id));
    await logAudit(user.id, 'assistant.history_cleared', 'user', user.id, 'Cleared assistant conversation history.');
    res.json({ ok: true });
  } catch (error) {
    console.error('DELETE assistant history error:', error);
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Failed to clear history.' } });
  }
});

async function startServer() {
  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.use((req: Request, res: Response, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`DailyOS server listening on http://localhost:${PORT}`);
    startReminderEmailWorker();
  });
}

startServer().catch((err) => {
  console.error('Failed to start DailyOS server:', err);
  process.exit(1);
});
