import {
  boolean,
  index,
  integer,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').notNull().default('DailyOS User'),
  timezone: text('timezone').notNull().default('Asia/Kolkata'),
  currency: text('currency').notNull().default('INR'),
  monthlyBudgetNumeric: numeric('monthly_budget_numeric', { precision: 12, scale: 2 })
    .notNull()
    .default('30000.00'),
  morningBriefTime: text('morning_brief_time').notNull().default('08:00'),
  eveningReviewTime: text('evening_review_time').notNull().default('20:00'),
  lastMorningBriefEmailDate: text('last_morning_brief_email_date'),
  starterSeeded: boolean('starter_seeded').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const tasks = pgTable(
  'tasks',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull(),
    notes: text('notes').notNull().default(''),
    status: text('status').notNull().default('todo'), // todo | in_progress | blocked | completed | cancelled | archived
    priority: text('priority').notNull().default('medium'), // low | medium | high
    dueDate: text('due_date').notNull(), // YYYY-MM-DD
    startTime: text('start_time'), // HH:MM or null
    durationMinutes: integer('duration_minutes').notNull().default(30),
    category: text('category').notNull().default('Personal'),
    isRecurring: boolean('is_recurring').notNull().default(false),
    recurrenceRule: text('recurrence_rule'),
    idempotencyKey: text('idempotency_key'),
    deadlineAlertSentFor: text('deadline_alert_sent_for'),
    completedAt: timestamp('completed_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('tasks_user_due_idx').on(table.userId, table.dueDate),
    uniqueIndex('tasks_user_idem_idx').on(table.userId, table.idempotencyKey),
  ],
);

export const subtasks = pgTable('subtasks', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  taskId: integer('task_id')
    .references(() => tasks.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  completed: boolean('completed').notNull().default(false),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const habits = pgTable('habits', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  category: text('category').notNull().default('Routine'),
  targetPerWeek: integer('target_per_week').notNull().default(7),
  cueTime: text('cue_time').notNull().default('07:30'),
  archived: boolean('archived').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const habitEntries = pgTable(
  'habit_entries',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    habitId: integer('habit_id')
      .references(() => habits.id, { onDelete: 'cascade' })
      .notNull(),
    entryDate: text('entry_date').notNull(), // YYYY-MM-DD
    completed: boolean('completed').notNull().default(true),
    note: text('note').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('habit_entries_unique_idx').on(table.habitId, table.entryDate),
    index('habit_entries_user_date_idx').on(table.userId, table.entryDate),
  ],
);

export const reminders = pgTable('reminders', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  taskId: integer('task_id').references(() => tasks.id, { onDelete: 'set null' }),
  title: text('title').notNull(),
  remindDate: text('remind_date').notNull(), // YYYY-MM-DD
  remindTime: text('remind_time').notNull(), // HH:MM
  status: text('status').notNull().default('pending'), // pending | snoozed | dismissed | completed
  channel: text('channel').notNull().default('In-app'),
  emailNotifiedAt: timestamp('email_notified_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const expenses = pgTable(
  'expenses',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    kind: text('kind').notNull().default('expense'), // expense | income
    amountNumeric: numeric('amount_numeric', { precision: 12, scale: 2 }).notNull(),
    currency: text('currency').notNull().default('INR'),
    category: text('category').notNull().default('Food'),
    description: text('description').notNull(),
    merchant: text('merchant').notNull().default(''),
    paymentMethod: text('payment_method').notNull().default('UPI'),
    occurredDate: text('occurred_date').notNull(), // YYYY-MM-DD
    idempotencyKey: text('idempotency_key'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('expenses_user_date_idx').on(table.userId, table.occurredDate),
    uniqueIndex('expenses_user_idem_idx').on(table.userId, table.idempotencyKey),
  ],
);

export const studySessions = pgTable('study_sessions', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  goalTitle: text('goal_title').notNull(),
  topic: text('topic').notNull(),
  durationMinutes: integer('duration_minutes').notNull(),
  notes: text('notes').notNull().default(''),
  studiedDate: text('studied_date').notNull(), // YYYY-MM-DD
  completed: boolean('completed').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const projects = pgTable('projects', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  status: text('status').notNull().default('active'), // active | planning | paused | completed
  priority: text('priority').notNull().default('medium'),
  repositoryUrl: text('repository_url').notNull().default(''),
  targetDate: text('target_date'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const projectTasks = pgTable('project_tasks', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  projectId: integer('project_id')
    .references(() => projects.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  status: text('status').notNull().default('todo'), // todo | in_progress | review | done
  priority: text('priority').notNull().default('medium'),
  dueDate: text('due_date'),
  estimateHours: numeric('estimate_hours', { precision: 5, scale: 1 }).default('1.0'),
  blockerNote: text('blocker_note').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const fitnessMeals = pgTable('fitness_meals', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  mealType: text('meal_type').notNull().default('lunch'), // breakfast | lunch | dinner | snack
  calories: integer('calories').notNull().default(0),
  proteinG: integer('protein_g').notNull().default(0),
  carbsG: integer('carbs_g').notNull().default(0),
  fatG: integer('fat_g').notNull().default(0),
  isEstimate: boolean('is_estimate').notNull().default(true),
  loggedDate: text('logged_date').notNull(), // YYYY-MM-DD
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const workouts = pgTable('workouts', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  focusArea: text('focus_area').notNull().default('Strength'),
  durationMinutes: integer('duration_minutes').notNull().default(45),
  setsSummary: text('sets_summary').notNull().default(''),
  notes: text('notes').notNull().default(''),
  loggedDate: text('logged_date').notNull(), // YYYY-MM-DD
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const jobApplications = pgTable('job_applications', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  company: text('company').notNull(),
  role: text('role').notNull(),
  location: text('location').notNull().default('Remote'),
  status: text('status').notNull().default('saved'), // saved | applied | interview | offer | rejected | closed
  salaryRange: text('salary_range').notNull().default(''),
  sourceUrl: text('source_url').notNull().default(''),
  followUpDate: text('follow_up_date'),
  matchNotes: text('match_notes').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const emailDrafts = pgTable('email_drafts', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  sender: text('sender').notNull(),
  recipient: text('recipient').notNull(),
  subject: text('subject').notNull(),
  summary: text('summary').notNull(),
  draftBody: text('draft_body').notNull().default(''),
  needsReply: boolean('needs_reply').notNull().default(false),
  status: text('status').notNull().default('digest'), // digest | draft | pending_approval | approved | rejected
  receivedDate: text('received_date').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const automations = pgTable('automations', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  triggerSchedule: text('trigger_schedule').notNull(),
  conditionText: text('condition_text').notNull().default('Automation enabled'),
  actionSummary: text('action_summary').notNull(),
  destination: text('destination').notNull().default('In-app briefing'),
  approvalRequired: boolean('approval_required').notNull().default(false),
  enabled: boolean('enabled').notNull().default(true),
  lastRunAt: timestamp('last_run_at'),
  lastStatus: text('last_status').notNull().default('Ready'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const automationRuns = pgTable('automation_runs', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  automationId: integer('automation_id')
    .references(() => automations.id, { onDelete: 'cascade' })
    .notNull(),
  runKey: text('run_key').notNull(),
  status: text('status').notNull().default('completed'), // completed | waiting_approval | failed | skipped
  summary: text('summary').notNull(),
  executedAt: timestamp('executed_at').defaultNow().notNull(),
});

export const approvals = pgTable('approvals', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  kind: text('kind').notNull(), // send_email | job_followup | delete_record
  title: text('title').notNull(),
  detail: text('detail').notNull(),
  targetType: text('target_type').notNull(),
  targetId: integer('target_id'),
  status: text('status').notNull().default('pending'), // pending | approved | rejected
  requestedBy: text('requested_by').notNull().default('assistant'),
  resolvedAt: timestamp('resolved_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const assistantMessages = pgTable('assistant_messages', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  role: text('role').notNull(), // user | assistant
  content: text('content').notNull(),
  toolName: text('tool_name'),
  toolArgsJson: text('tool_args_json'),
  toolResultJson: text('tool_result_json'),
  status: text('status').notNull().default('completed'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const auditLogs = pgTable('audit_logs', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  action: text('action').notNull(),
  targetType: text('target_type').notNull(),
  targetId: integer('target_id'),
  summary: text('summary').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});
