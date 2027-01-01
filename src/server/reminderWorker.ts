import type { PoolClient } from 'pg';
import { createPool } from '../db/index.ts';
import { logAudit } from './workspace.ts';
import { isEmailNotificationConfigured, sendNotificationEmail } from './emailNotifications.ts';

const POLL_INTERVAL_MS = 10_000;
const BATCH_SIZE = 25;
const APP_URL = process.env['APP_URL'] ?? 'http://localhost:3000';

interface ReminderRow {
  id: number;
  userId: number;
  title: string;
  remindDate: string;
  remindTime: string;
  email: string;
}

interface DeadlineRow {
  id: number;
  userId: number;
  email: string;
  title: string;
  dueDate: string;
  startTime: string | null;
  dueAt: string;
}

interface DailyBriefUserRow {
  id: number;
  email: string;
  displayName: string;
  timezone: string;
  localDate: string;
}

interface BriefTaskRow {
  title: string;
  status: string;
  dueDate: string;
  startTime: string | null;
}

async function withTransaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await createPool().connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

async function sendDueReminders() {
  const delivered = await withTransaction(async (client) => {
    const { rows } = await client.query<ReminderRow>(
      `SELECT r.id, r.user_id AS "userId", r.title,
              r.remind_date AS "remindDate", r.remind_time AS "remindTime", u.email
         FROM reminders r
         JOIN users u ON u.id = r.user_id
        WHERE r.status = 'pending'
          AND r.email_notified_at IS NULL
          AND (r.remind_date || ' ' || r.remind_time)::timestamp <= (now() AT TIME ZONE u.timezone)
          AND (r.task_id IS NULL OR EXISTS (
                SELECT 1 FROM tasks linked_task
                 WHERE linked_task.id = r.task_id
                   AND linked_task.user_id = r.user_id
                   AND linked_task.status NOT IN ('completed', 'cancelled', 'archived')
              ))
        ORDER BY r.remind_date, r.remind_time, r.id
        LIMIT $1
        FOR UPDATE OF r SKIP LOCKED`,
      [BATCH_SIZE],
    );

    const results = await Promise.all(rows.map(async (reminder) => {
      const result = await sendNotificationEmail({
        recipient: reminder.email,
        subject: `Reminder: ${reminder.title}`,
        text: [
          `Reminder: ${reminder.title}`,
          `Scheduled for ${reminder.remindDate} at ${reminder.remindTime}.`,
          '',
          `Open DailyOS: ${APP_URL}`,
        ].join('\n'),
        idempotencyKey: `dailyos-reminder-${reminder.id}-${reminder.remindDate}-${reminder.remindTime}`,
      });
      if (result !== 'sent') return null;

      await client.query('UPDATE reminders SET email_notified_at = now() WHERE id = $1', [reminder.id]);
      return reminder;
    }));

    return results.filter((row): row is ReminderRow => row !== null);
  });

  await Promise.all(delivered.map((reminder) =>
    logAudit(reminder.userId, 'reminder.email_sent', 'reminder', reminder.id, `Emailed reminder: ${reminder.title}`),
  ));
}

async function sendDeadlineAlerts() {
  const delivered = await withTransaction(async (client) => {
    const { rows } = await client.query<DeadlineRow>(
      `SELECT t.id, t.user_id AS "userId", u.email, t.title,
              t.due_date AS "dueDate", t.start_time AS "startTime",
              t.due_date || ' ' || COALESCE(NULLIF(t.start_time, ''), '09:00') AS "dueAt"
         FROM tasks t
         JOIN users u ON u.id = t.user_id
        WHERE t.status IN ('todo', 'in_progress', 'blocked')
          AND t.deadline_alert_sent_for IS DISTINCT FROM
              (t.due_date || ' ' || COALESCE(NULLIF(t.start_time, ''), '09:00'))
          AND (t.due_date::date + COALESCE(NULLIF(t.start_time, '')::time, time '09:00')) > (now() AT TIME ZONE u.timezone)
          AND (t.due_date::date + COALESCE(NULLIF(t.start_time, '')::time, time '09:00')) <= (now() AT TIME ZONE u.timezone) + interval '24 hours'
        ORDER BY t.due_date, t.start_time NULLS LAST, t.id
        LIMIT $1
        FOR UPDATE OF t SKIP LOCKED`,
      [BATCH_SIZE],
    );

    const results = await Promise.all(rows.map(async (task) => {
      const result = await sendNotificationEmail({
        recipient: task.email,
        subject: `Due within 24 hours: ${task.title}`,
        text: [
          `Your task “${task.title}” is due within 24 hours.`,
          `Due: ${task.dueDate} at ${task.startTime ?? '09:00'}.`,
          '',
          `Open DailyOS: ${APP_URL}`,
        ].join('\n'),
        idempotencyKey: `dailyos-deadline-${task.id}-${task.dueAt}`,
      });
      if (result !== 'sent') return null;

      await client.query('UPDATE tasks SET deadline_alert_sent_for = $2 WHERE id = $1', [task.id, task.dueAt]);
      return task;
    }));

    return results.filter((row): row is DeadlineRow => row !== null);
  });

  await Promise.all(delivered.map((task) =>
    logAudit(task.userId, 'task.deadline_email_sent', 'task', task.id, `Emailed 24-hour deadline alert: ${task.title}`),
  ));
}

async function sendDailyBriefings() {
  const delivered = await withTransaction(async (client) => {
    const { rows: users } = await client.query<DailyBriefUserRow>(
      `SELECT u.id, u.email, u.display_name AS "displayName", u.timezone,
              to_char(now() AT TIME ZONE u.timezone, 'YYYY-MM-DD') AS "localDate"
         FROM users u
        WHERE (now() AT TIME ZONE u.timezone)::time >= u.morning_brief_time::time
          AND u.last_morning_brief_email_date IS DISTINCT FROM
              to_char(now() AT TIME ZONE u.timezone, 'YYYY-MM-DD')
        ORDER BY u.id
        LIMIT $1
        FOR UPDATE OF u SKIP LOCKED`,
      [BATCH_SIZE],
    );

    const results = await Promise.all(users.map(async (user) => {
      const { rows: tasks } = await client.query<BriefTaskRow>(
        `SELECT title, status, due_date AS "dueDate", start_time AS "startTime"
           FROM tasks
          WHERE user_id = $1
            AND status IN ('todo', 'in_progress', 'blocked')
            AND due_date <= $2
          ORDER BY due_date, start_time NULLS LAST, id
          LIMIT 50`,
        [user.id, user.localDate],
      );

      const overdue = tasks.filter((task) => task.dueDate < user.localDate);
      const dueToday = tasks.filter((task) => task.dueDate === user.localDate);
      const taskLine = (task: BriefTaskRow) => `- ${task.title}${task.startTime ? ` (${task.startTime})` : ''}`;
      const text = [
        `Good morning, ${user.displayName}.`,
        '',
        `Overdue tasks: ${overdue.length}`,
        ...(overdue.length ? overdue.slice(0, 12).map(taskLine) : ['No overdue tasks.']),
        '',
        `Tasks due today: ${dueToday.length}`,
        ...(dueToday.length ? dueToday.slice(0, 12).map(taskLine) : ['No tasks due today.']),
        '',
        `Open DailyOS: ${APP_URL}`,
      ].join('\n');

      const result = await sendNotificationEmail({
        recipient: user.email,
        subject: `DailyOS morning briefing · ${user.localDate}`,
        text,
        idempotencyKey: `dailyos-morning-brief-${user.id}-${user.localDate}`,
      });
      if (result !== 'sent') return null;

      await client.query('UPDATE users SET last_morning_brief_email_date = $2 WHERE id = $1', [user.id, user.localDate]);
      return { userId: user.id, displayName: user.displayName, overdueCount: overdue.length, dueTodayCount: dueToday.length };
    }));

    return results.filter((row): row is NonNullable<typeof row> => row !== null);
  });

  await Promise.all(delivered.map((brief) =>
    logAudit(brief.userId, 'briefing.email_sent', 'user', brief.userId, `Sent daily briefing with ${brief.overdueCount} overdue and ${brief.dueTodayCount} due-today tasks.`),
  ));
}

let running = false;

async function runReminderEmailTick() {
  if (running) return;
  running = true;
  try {
    await sendDueReminders();
    await sendDeadlineAlerts();
    await sendDailyBriefings();
  } catch (error) {
    console.error('Reminder email worker iteration failed:', error);
  } finally {
    running = false;
  }
}

export function startReminderEmailWorker() {
  if (!isEmailNotificationConfigured()) {
    console.info('Reminder email worker disabled: configure RESEND_API_KEY and EMAIL_FROM on the server.');
    return;
  }
  void runReminderEmailTick();
  const timer = setInterval(() => void runReminderEmailTick(), POLL_INTERVAL_MS);
  timer.unref();
}
