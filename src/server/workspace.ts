import { and, asc, desc, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  assistantMessages,
  auditLogs,
  automationRuns,
  automations,
  emailDrafts,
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
} from '../db/schema.ts';
import { buildSeedWorkspace } from '../data/seedData.ts';
import { getLocalDateString } from '../utils/dailyos.ts';

export async function getOrCreateUser(uid: string, email: string, displayName?: string) {
  try {
    const safeName = (displayName ?? email.split('@')[0] ?? 'DailyOS User').slice(0, 80);
    const existing = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    if (existing[0]) {
      const updated = await db
        .update(users)
        .set({ email, updatedAt: new Date() })
        .where(eq(users.id, existing[0].id))
        .returning();
      return updated[0];
    }
    const inserted = await db
      .insert(users)
      .values({ uid, email, displayName: safeName })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email, updatedAt: new Date() },
      })
      .returning();
    return inserted[0];
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Could not load your account profile right now.', { cause: error });
  }
}

export async function logAudit(
  userId: number,
  action: string,
  targetType: string,
  targetId: number | null,
  summary: string,
) {
  try {
    await db.insert(auditLogs).values({
      userId,
      action,
      targetType,
      targetId,
      summary: summary.slice(0, 300),
    });
  } catch (error) {
    console.error('Failed to write audit log:', error);
  }
}

export async function seedStarterWorkspaceOnce(userId: number, timezone = 'Asia/Kolkata') {
  try {
    await db.transaction(async (tx) => {
      const [userRow] = await tx
        .select({ starterSeeded: users.starterSeeded })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1);

      if (!userRow || userRow.starterSeeded) return;

      const today = getLocalDateString(new Date(), timezone);
      const seed = buildSeedWorkspace(today);

      const taskIdMap = new Map<number, number>();
      for (const t of seed.tasks) {
        const [inserted] = await tx
          .insert(tasks)
          .values({
            userId,
            title: t.title,
            notes: t.notes,
            status: t.status,
            priority: t.priority,
            dueDate: t.dueDate,
            startTime: t.startTime,
            durationMinutes: t.durationMinutes,
            category: t.category,
            isRecurring: t.isRecurring,
            recurrenceRule: t.recurrenceRule,
            completedAt: t.status === 'completed' ? new Date() : null,
          })
          .returning({ id: tasks.id });
        taskIdMap.set(t.id, inserted.id);
      }

      for (const s of seed.subtasks) {
        const realTaskId = taskIdMap.get(s.taskId);
        if (!realTaskId) continue;
        await tx.insert(subtasks).values({
          userId,
          taskId: realTaskId,
          title: s.title,
          completed: s.completed,
          sortOrder: s.sortOrder,
        });
      }

      const habitIdMap = new Map<number, number>();
      for (const h of seed.habits) {
        const [inserted] = await tx
          .insert(habits)
          .values({
            userId,
            title: h.title,
            category: h.category,
            targetPerWeek: h.targetPerWeek,
            cueTime: h.cueTime,
          })
          .returning({ id: habits.id });
        habitIdMap.set(h.id, inserted.id);
      }

      for (const e of seed.habitEntries) {
        const realHabitId = habitIdMap.get(e.habitId);
        if (!realHabitId) continue;
        await tx
          .insert(habitEntries)
          .values({
            userId,
            habitId: realHabitId,
            entryDate: e.entryDate,
            completed: e.completed,
            note: e.note,
          })
          .onConflictDoNothing();
      }

      for (const r of seed.reminders) {
        await tx.insert(reminders).values({
          userId,
          taskId: r.taskId ? (taskIdMap.get(r.taskId) ?? null) : null,
          title: r.title,
          remindDate: r.remindDate,
          remindTime: r.remindTime,
          status: r.status,
          channel: r.channel,
        });
      }

      for (const exp of seed.expenses) {
        await tx.insert(expenses).values({
          userId,
          kind: exp.kind,
          amountNumeric: exp.amountNumeric,
          currency: exp.currency,
          category: exp.category,
          description: exp.description,
          merchant: exp.merchant,
          paymentMethod: exp.paymentMethod,
          occurredDate: exp.occurredDate,
        });
      }

      for (const st of seed.studySessions) {
        await tx.insert(studySessions).values({
          userId,
          goalTitle: st.goalTitle,
          topic: st.topic,
          durationMinutes: st.durationMinutes,
          notes: st.notes,
          studiedDate: st.studiedDate,
          completed: st.completed,
        });
      }

      const projectIdMap = new Map<number, number>();
      for (const p of seed.projects) {
        const [inserted] = await tx
          .insert(projects)
          .values({
            userId,
            name: p.name,
            description: p.description,
            status: p.status,
            priority: p.priority,
            repositoryUrl: p.repositoryUrl,
            targetDate: p.targetDate,
          })
          .returning({ id: projects.id });
        projectIdMap.set(p.id, inserted.id);
      }

      for (const pt of seed.projectTasks) {
        const realPid = projectIdMap.get(pt.projectId);
        if (!realPid) continue;
        await tx.insert(projectTasks).values({
          userId,
          projectId: realPid,
          title: pt.title,
          status: pt.status,
          priority: pt.priority,
          dueDate: pt.dueDate,
          estimateHours: pt.estimateHours ?? '1.0',
          blockerNote: pt.blockerNote,
        });
      }

      for (const m of seed.meals) {
        await tx.insert(fitnessMeals).values({
          userId,
          name: m.name,
          mealType: m.mealType,
          calories: m.calories,
          proteinG: m.proteinG,
          carbsG: m.carbsG,
          fatG: m.fatG,
          isEstimate: m.isEstimate,
          loggedDate: m.loggedDate,
        });
      }

      for (const w of seed.workouts) {
        await tx.insert(workouts).values({
          userId,
          title: w.title,
          focusArea: w.focusArea,
          durationMinutes: w.durationMinutes,
          setsSummary: w.setsSummary,
          notes: w.notes,
          loggedDate: w.loggedDate,
        });
      }

      for (const j of seed.jobs) {
        await tx.insert(jobApplications).values({
          userId,
          company: j.company,
          role: j.role,
          location: j.location,
          status: j.status,
          salaryRange: j.salaryRange,
          sourceUrl: j.sourceUrl,
          followUpDate: j.followUpDate,
          matchNotes: j.matchNotes,
        });
      }

      for (const em of seed.emails) {
        await tx.insert(emailDrafts).values({
          userId,
          sender: em.sender,
          recipient: em.recipient,
          subject: em.subject,
          summary: em.summary,
          draftBody: em.draftBody,
          needsReply: em.needsReply,
          status: em.status,
          receivedDate: em.receivedDate,
        });
      }

      const autoIdMap = new Map<number, number>();
      for (const a of seed.automations) {
        const [inserted] = await tx
          .insert(automations)
          .values({
            userId,
            name: a.name,
            triggerSchedule: a.triggerSchedule,
            conditionText: a.conditionText,
            actionSummary: a.actionSummary,
            destination: a.destination,
            approvalRequired: a.approvalRequired,
            enabled: a.enabled,
            lastRunAt: a.lastRunAt ? new Date(a.lastRunAt) : null,
            lastStatus: a.lastStatus,
          })
          .returning({ id: automations.id });
        autoIdMap.set(a.id, inserted.id);
      }

      for (const run of seed.automationRuns) {
        const realAutoId = autoIdMap.get(run.automationId);
        if (!realAutoId) continue;
        await tx.insert(automationRuns).values({
          userId,
          automationId: realAutoId,
          runKey: run.runKey,
          status: run.status,
          summary: run.summary,
        });
      }

      await tx.insert(assistantMessages).values({
        userId,
        role: 'assistant',
        content:
          'Welcome to DailyOS. Your starter tasks, habits, and schedule are ready. Ask me to create a task, log an expense, record a study session, or summarize today.',
        toolName: 'get_today_summary',
        status: 'completed',
      });

      await tx.insert(auditLogs).values({
        userId,
        action: 'workspace.initialized',
        targetType: 'user',
        targetId: userId,
        summary: 'Starter DailyOS workspace created in PostgreSQL.',
      });

      await tx
        .update(users)
        .set({ starterSeeded: true, updatedAt: new Date() })
        .where(eq(users.id, userId));
    });
  } catch (error) {
    console.error('Failed to seed starter workspace:', error);
    throw new Error('Could not initialize starter workspace.', { cause: error });
  }
}

export async function loadWorkspaceSnapshot(userId: number) {
  try {
    const [
      [profile],
      taskRows,
      subtaskRows,
      habitRows,
      habitEntryRows,
      reminderRows,
      expenseRows,
      studyRows,
      projectRows,
      projectTaskRows,
      mealRows,
      workoutRows,
      jobRows,
      emailRows,
      automationRows,
      runRows,
      messageRows,
      auditRows,
    ] = await Promise.all([
      db.select().from(users).where(eq(users.id, userId)).limit(1),
      db.select().from(tasks).where(eq(tasks.userId, userId)).orderBy(asc(tasks.dueDate), asc(tasks.startTime)),
      db.select().from(subtasks).where(eq(subtasks.userId, userId)).orderBy(asc(subtasks.sortOrder), asc(subtasks.id)),
      db.select().from(habits).where(eq(habits.userId, userId)).orderBy(asc(habits.cueTime), asc(habits.id)),
      db.select().from(habitEntries).where(eq(habitEntries.userId, userId)).orderBy(desc(habitEntries.entryDate)),
      db.select().from(reminders).where(eq(reminders.userId, userId)).orderBy(asc(reminders.remindDate), asc(reminders.remindTime)),
      db.select().from(expenses).where(eq(expenses.userId, userId)).orderBy(desc(expenses.occurredDate), desc(expenses.id)),
      db.select().from(studySessions).where(eq(studySessions.userId, userId)).orderBy(desc(studySessions.studiedDate), desc(studySessions.id)),
      db.select().from(projects).where(eq(projects.userId, userId)).orderBy(desc(projects.id)),
      db.select().from(projectTasks).where(eq(projectTasks.userId, userId)).orderBy(desc(projectTasks.id)),
      db.select().from(fitnessMeals).where(eq(fitnessMeals.userId, userId)).orderBy(desc(fitnessMeals.loggedDate), desc(fitnessMeals.id)),
      db.select().from(workouts).where(eq(workouts.userId, userId)).orderBy(desc(workouts.loggedDate), desc(workouts.id)),
      db.select().from(jobApplications).where(eq(jobApplications.userId, userId)).orderBy(desc(jobApplications.id)),
      db.select().from(emailDrafts).where(eq(emailDrafts.userId, userId)).orderBy(desc(emailDrafts.receivedDate), desc(emailDrafts.id)),
      db.select().from(automations).where(eq(automations.userId, userId)).orderBy(asc(automations.id)),
      db.select().from(automationRuns).where(eq(automationRuns.userId, userId)).orderBy(desc(automationRuns.executedAt)).limit(40),
      db.select().from(assistantMessages).where(eq(assistantMessages.userId, userId)).orderBy(asc(assistantMessages.createdAt)).limit(60),
      db.select().from(auditLogs).where(eq(auditLogs.userId, userId)).orderBy(desc(auditLogs.createdAt)).limit(40),
    ]);

    return {
      profile,
      tasks: taskRows,
      subtasks: subtaskRows,
      habits: habitRows,
      habitEntries: habitEntryRows,
      reminders: reminderRows,
      expenses: expenseRows,
      studySessions: studyRows,
      projects: projectRows,
      projectTasks: projectTaskRows,
      meals: mealRows,
      workouts: workoutRows,
      jobs: jobRows,
      emails: emailRows,
      automations: automationRows,
      automationRuns: runRows,
      assistantMessages: messageRows,
      auditLogs: auditRows,
    };
  } catch (error) {
    console.error('Database workspace query failed:', error);
    throw new Error('Failed to load workspace records.', { cause: error });
  }
}

export async function assertTaskOwned(userId: number, taskId: number) {
  const [row] = await db
    .select({ id: tasks.id })
    .from(tasks)
    .where(and(eq(tasks.id, taskId), eq(tasks.userId, userId)))
    .limit(1);
  return Boolean(row);
}
