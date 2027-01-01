import type {
  ExpenseItem,
  HabitEntryItem,
  HabitItem,
  Priority,
  TaskItem,
} from '../types';

/**
 * Return today's YYYY-MM-DD in the given IANA timezone (defaults to Asia/Kolkata).
 */
export function getLocalDateString(date: Date = new Date(), timeZone = 'Asia/Kolkata'): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
    const m = parts.find((p) => p.type === 'month')?.value ?? '01';
    const d = parts.find((p) => p.type === 'day')?.value ?? '01';
    return `${y}-${m}-${d}`;
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function addDays(dateStr: string, offset: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m ?? 1) - 1, (d ?? 1) + offset));
  return dt.toISOString().slice(0, 10);
}

export function getLastNDates(todayStr: string, days: number): string[] {
  const out: string[] = [];
  for (let i = days - 1; i >= 0; i -= 1) {
    out.push(addDays(todayStr, -i));
  }
  return out;
}

export function formatShortDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m ?? 1) - 1, d ?? 1));
  return new Intl.DateTimeFormat('en-IN', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(dt);
}

export function formatDayLabel(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m ?? 1) - 1, d ?? 1));
  return new Intl.DateTimeFormat('en-IN', {
    weekday: 'short',
    timeZone: 'UTC',
  }).format(dt);
}

/**
 * Decimal-safe conversion from numeric string (e.g. "250.50") to integer minor units (paise/cents).
 * Never uses IEEE floating-point multiplication for currency arithmetic.
 */
export function decimalToMinorUnits(value: string): number {
  const cleaned = value.trim();
  const match = /^(-)?(\d+)(?:\.(\d{1,2}))?$/.exec(cleaned);
  if (!match) {
    throw new Error(`Invalid monetary amount: "${value}"`);
  }
  const sign = match[1] ? -1 : 1;
  const whole = parseInt(match[2], 10);
  const fracRaw = (match[3] ?? '').padEnd(2, '0');
  const frac = parseInt(fracRaw, 10);
  return sign * (whole * 100 + frac);
}

export function minorUnitsToDecimal(minorUnits: number): string {
  const sign = minorUnits < 0 ? '-' : '';
  const abs = Math.abs(Math.round(minorUnits));
  const whole = Math.floor(abs / 100);
  const frac = String(abs % 100).padStart(2, '0');
  return `${sign}${whole}.${frac}`;
}

export function formatMoneyDecimal(value: string | number, currency = 'INR'): string {
  const minor = typeof value === 'string' ? safeDecimalToMinorUnits(value) : Math.round(value);
  const major = minor / 100;
  try {
    return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {
      style: 'currency',
      currency,
      maximumFractionDigits: 2,
      minimumFractionDigits: 0,
    }).format(major);
  } catch {
    return `${currency} ${minorUnitsToDecimal(minor)}`;
  }
}

export function safeDecimalToMinorUnits(value: string): number {
  try {
    return decimalToMinorUnits(value);
  } catch {
    return 0;
  }
}

export function evaluateBudgetThreshold(
  spentMinor: number,
  budgetMinor: number,
): { ratio: number; percent: number; level: 'ok' | 'warning' | 'exceeded' } {
  if (budgetMinor <= 0) {
    return { ratio: 0, percent: 0, level: 'ok' };
  }
  const ratio = spentMinor / budgetMinor;
  const percent = Math.round(ratio * 100);
  if (ratio >= 1) return { ratio, percent, level: 'exceeded' };
  if (ratio >= 0.8) return { ratio, percent, level: 'warning' };
  return { ratio, percent, level: 'ok' };
}

export function summarizeExpenses(
  expenses: ExpenseItem[],
  monthPrefix: string,
  todayStr: string,
): {
  monthSpentMinor: number;
  monthIncomeMinor: number;
  todaySpentMinor: number;
  byCategory: Array<{ category: string; amountMinor: number }>;
} {
  let monthSpentMinor = 0;
  let monthIncomeMinor = 0;
  let todaySpentMinor = 0;
  const catMap = new Map<string, number>();

  for (const item of expenses) {
    const minor = safeDecimalToMinorUnits(item.amountNumeric);
    if (item.occurredDate.startsWith(monthPrefix)) {
      if (item.kind === 'expense') {
        monthSpentMinor += minor;
        catMap.set(item.category, (catMap.get(item.category) ?? 0) + minor);
      } else {
        monthIncomeMinor += minor;
      }
    }
    if (item.occurredDate === todayStr && item.kind === 'expense') {
      todaySpentMinor += minor;
    }
  }

  const byCategory = Array.from(catMap.entries())
    .map(([category, amountMinor]) => ({ category, amountMinor }))
    .sort((a, b) => b.amountMinor - a.amountMinor);

  return { monthSpentMinor, monthIncomeMinor, todaySpentMinor, byCategory };
}

export function calculateHabitStreak(
  habitId: number,
  entries: HabitEntryItem[],
  todayStr: string,
): { streak: number; completedLast7: number; rate7: number } {
  const completedDates = new Set(
    entries.filter((e) => e.habitId === habitId && e.completed).map((e) => e.entryDate),
  );

  // If today isn't checked yet, still count streak ending yesterday.
  let cursor = completedDates.has(todayStr) ? todayStr : addDays(todayStr, -1);
  let streak = 0;
  while (completedDates.has(cursor)) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }

  const last7 = getLastNDates(todayStr, 7);
  const completedLast7 = last7.filter((d) => completedDates.has(d)).length;
  const rate7 = Math.round((completedLast7 / 7) * 100);

  return { streak, completedLast7, rate7 };
}

export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

export function minutesToTime(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMinutes)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function detectScheduleConflicts(tasks: TaskItem[], targetDate: string): Set<number> {
  const scheduled = tasks
    .filter(
      (t) =>
        t.dueDate === targetDate &&
        t.startTime &&
        t.status !== 'cancelled' &&
        t.status !== 'archived',
    )
    .map((t) => ({
      id: t.id,
      start: timeToMinutes(t.startTime!),
      end: timeToMinutes(t.startTime!) + Math.max(15, t.durationMinutes),
    }))
    .sort((a, b) => a.start - b.start);

  const conflicted = new Set<number>();
  for (let i = 0; i < scheduled.length; i += 1) {
    for (let j = i + 1; j < scheduled.length; j += 1) {
      if (scheduled[j].start < scheduled[i].end) {
        conflicted.add(scheduled[i].id);
        conflicted.add(scheduled[j].id);
      } else {
        break;
      }
    }
  }
  return conflicted;
}

export function summarizeDayMetrics(
  tasks: TaskItem[],
  habits: HabitItem[],
  habitEntries: HabitEntryItem[],
  todayStr: string,
): {
  todayTotal: number;
  todayCompleted: number;
  overdueCount: number;
  scheduledMinutes: number;
  habitsDoneToday: number;
  habitsTotal: number;
  openTasks: TaskItem[];
} {
  const active = tasks.filter((t) => t.status !== 'archived' && t.status !== 'cancelled');
  const todayTasks = active.filter((t) => t.dueDate === todayStr);
  const todayCompleted = todayTasks.filter((t) => t.status === 'completed').length;
  const overdueCount = active.filter((t) => t.dueDate < todayStr && t.status !== 'completed').length;
  const scheduledMinutes = todayTasks
    .filter((t) => t.startTime && t.status !== 'completed')
    .reduce((acc, t) => acc + t.durationMinutes, 0);

  const activeHabits = habits.filter((h) => !h.archived);
  const doneSet = new Set(
    habitEntries.filter((e) => e.entryDate === todayStr && e.completed).map((e) => e.habitId),
  );
  const habitsDoneToday = activeHabits.filter((h) => doneSet.has(h.id)).length;

  const openTasks = todayTasks
    .filter((t) => t.status !== 'completed')
    .sort((a, b) => {
      const pWeight: Record<Priority, number> = { high: 0, medium: 1, low: 2 };
      const diff = pWeight[a.priority] - pWeight[b.priority];
      if (diff !== 0) return diff;
      return (a.startTime ?? '99:99').localeCompare(b.startTime ?? '99:99');
    });

  return {
    todayTotal: todayTasks.length,
    todayCompleted,
    overdueCount,
    scheduledMinutes,
    habitsDoneToday,
    habitsTotal: activeHabits.length,
    openTasks,
  };
}

export type ParsedCaptureCommand =
  | {
      kind: 'task';
      title: string;
      dueDate: string;
      startTime: string | null;
      durationMinutes: number;
      priority: Priority;
      category: string;
    }
  | {
      kind: 'expense';
      amountNumeric: string;
      currency: string;
      category: string;
      description: string;
      occurredDate: string;
    }
  | {
      kind: 'study';
      goalTitle: string;
      topic: string;
      durationMinutes: number;
      studiedDate: string;
    }
  | {
      kind: 'meal';
      name: string;
      mealType: 'breakfast' | 'lunch' | 'dinner' | 'snack';
      calories: number;
      loggedDate: string;
    }
  | {
      kind: 'unknown';
      error: string;
    };

function parseTimePhrase(raw: string): string | null {
  const match = /\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i.exec(raw);
  if (!match) {
    const m24 = /\bat\s+(\d{1,2}):(\d{2})\b/i.exec(raw);
    if (!m24) return null;
    const h = parseInt(m24[1], 10);
    const min = parseInt(m24[2], 10);
    if (h >= 0 && h <= 23 && min >= 0 && min <= 59) {
      return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
    }
    return null;
  }
  let hour = parseInt(match[1], 10);
  const minute = parseInt(match[2] ?? '0', 10);
  const meridiem = match[3].toLowerCase();
  if (hour < 1 || hour > 12 || minute > 59) return null;
  if (meridiem === 'pm' && hour !== 12) hour += 12;
  if (meridiem === 'am' && hour === 12) hour = 0;
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

export function parseQuickCapture(input: string, todayStr: string): ParsedCaptureCommand {
  const text = input.trim();
  if (!text) {
    return { kind: 'unknown', error: 'Enter a task, expense, study session, or meal.' };
  }

  // Expense: "Spent 250 rupees on lunch" / "Paid ₹420 for coffee" / "expense 180 uber"
  const expenseMatch =
    /\b(?:spent|paid|expense|bought)\s+(?:rs\.?|inr|₹|\$)?\s*(\d+(?:\.\d{1,2})?)\s*(?:rupees|rs\.?|inr|usd|dollars)?\s*(?:on|for)?\s*(.+)?/i.exec(
      text,
    );
  if (expenseMatch) {
    const rawAmount = expenseMatch[1];
    const currency = /\$|usd|dollars/i.test(text) ? 'USD' : 'INR';
    const minor = safeDecimalToMinorUnits(rawAmount);
    if (minor <= 0) {
      return { kind: 'unknown', error: 'Expense amount must be greater than zero.' };
    }
    const desc = (expenseMatch[2] ?? '').trim() || 'General expense';
    const lower = desc.toLowerCase();
    let category = 'General';
    if (/lunch|dinner|breakfast|coffee|food|meal|tea|snack|pizza/.test(lower)) category = 'Food';
    else if (/uber|ola|metro|bus|cab|fuel|petrol|train|travel/.test(lower)) category = 'Transport';
    else if (/book|course|udemy|subscription|cloud|domain|software/.test(lower)) category = 'Learning & Tools';
    else if (/gym|protein|health|medicine/.test(lower)) category = 'Health';

    return {
      kind: 'expense',
      amountNumeric: minorUnitsToDecimal(minor),
      currency,
      category,
      description: desc.charAt(0).toUpperCase() + desc.slice(1),
      occurredDate: /\byesterday\b/i.test(text) ? addDays(todayStr, -1) : todayStr,
    };
  }

  // Study session: "Study TypeScript for 45 minutes" / "Studied System Design 1 hour"
  const studyMatch =
    /\b(?:study|studied|practice|practiced|read)\s+(.+?)\s+(?:for\s+)?(\d+(?:\.\d+)?)\s*(min|mins|minutes|hr|hrs|hour|hours)\b/i.exec(
      text,
    );
  if (studyMatch) {
    const topic = studyMatch[1].trim();
    const num = parseFloat(studyMatch[2]);
    const unit = studyMatch[3].toLowerCase();
    const durationMinutes = Math.max(5, Math.round(unit.startsWith('h') ? num * 60 : num));
    return {
      kind: 'study',
      goalTitle: 'Skill Growth',
      topic: topic.charAt(0).toUpperCase() + topic.slice(1),
      durationMinutes,
      studiedDate: todayStr,
    };
  }

  // Meal: "Ate oats breakfast 380 cal" / "Log meal Paneer bowl 520 kcal"
  const mealMatch =
    /\b(?:ate|meal|breakfast|lunch|dinner|snack)[:\s]+(.+?)(?:\s+(\d{2,4})\s*(?:cal|kcal|calories))?$/i.exec(
      text,
    );
  if (mealMatch && /\b(?:ate|meal|breakfast|lunch|dinner|snack)\b/i.test(text) && !/\bspent|paid\b/i.test(text)) {
    const lower = text.toLowerCase();
    const mealType = lower.includes('breakfast')
      ? 'breakfast'
      : lower.includes('dinner')
        ? 'dinner'
        : lower.includes('snack')
          ? 'snack'
          : 'lunch';
    const name = mealMatch[1].replace(/\b(breakfast|lunch|dinner|snack)\b/i, '').trim() || 'Logged meal';
    const calories = mealMatch[2] ? parseInt(mealMatch[2], 10) : 0;
    return {
      kind: 'meal',
      name: name.charAt(0).toUpperCase() + name.slice(1),
      mealType,
      calories,
      loggedDate: todayStr,
    };
  }

  // Default: Task / reminder
  const isTomorrow = /\btomorrow\b/i.test(text);
  const dueDate = isTomorrow ? addDays(todayStr, 1) : todayStr;
  const startTime = parseTimePhrase(text);
  const priority: Priority = /\b(urgent|high|asap|critical|important)\b/i.test(text)
    ? 'high'
    : /\b(low|sometime|later|optional)\b/i.test(text)
      ? 'low'
      : 'medium';

  const durationMatch = /\b(\d+)\s*(min|mins|minutes|hr|hour|hours)\b/i.exec(text);
  let durationMinutes = 30;
  if (durationMatch) {
    const n = parseInt(durationMatch[1], 10);
    durationMinutes = durationMatch[2].toLowerCase().startsWith('h') ? n * 60 : n;
  }

  let title = text
    .replace(/^(remind me|add task|task:|todo:)\s*/i, '')
    .replace(/\b(tomorrow|today)\b/gi, '')
    .replace(/\bat\s+\d{1,2}(?::\d{2})?\s*(?:am|pm)?\b/gi, '')
    .replace(/\bto\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!title) {
    title = text;
  }
  title = title.charAt(0).toUpperCase() + title.slice(1);

  return {
    kind: 'task',
    title,
    dueDate,
    startTime,
    durationMinutes: Math.max(15, Math.min(240, durationMinutes)),
    priority,
    category: /api|code|pr|bug|deploy|repo|review|backend|frontend/i.test(title)
      ? 'Work'
      : /gym|run|walk|workout|meal/i.test(title)
        ? 'Health'
        : /study|read|course|learn/i.test(title)
          ? 'Learning'
          : 'Personal',
  };
}

export function sanitizeExternalUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function isValidCsvField(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  if (safe.includes(',') || safe.includes('"') || safe.includes('\n')) {
    return `"${safe.replaceAll('"', '""')}"`;
  }
  return safe;
}
