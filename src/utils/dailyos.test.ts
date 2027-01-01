import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addDays,
  calculateHabitStreak,
  decimalToMinorUnits,
  detectScheduleConflicts,
  evaluateBudgetThreshold,
  isValidCsvField,
  minorUnitsToDecimal,
  parseQuickCapture,
  sanitizeExternalUrl,
  summarizeDayMetrics,
  summarizeExpenses,
} from './dailyos';
import type { ExpenseItem, HabitEntryItem, HabitItem, TaskItem } from '../types';
import { currencyCodeSchema, decimalAmountSchema, isoDateSchema, localTimeSchema, timeZoneSchema } from './validation';

test('decimalToMinorUnits and minorUnitsToDecimal avoid floating-point drift', () => {
  assert.equal(decimalToMinorUnits('250'), 25000);
  assert.equal(decimalToMinorUnits('250.5'), 25050);
  assert.equal(decimalToMinorUnits('19.99'), 1999);
  assert.equal(minorUnitsToDecimal(25050 + 1999), '270.49');
  assert.throws(() => decimalToMinorUnits('abc'));
});

test('evaluateBudgetThreshold reports ok, warning, and exceeded states accurately', () => {
  assert.equal(evaluateBudgetThreshold(150000, 300000).level, 'ok');
  assert.equal(evaluateBudgetThreshold(240000, 300000).level, 'warning');
  assert.equal(evaluateBudgetThreshold(310000, 300000).level, 'exceeded');
});

test('summarizeExpenses aggregates month spend, income, and today spend safely', () => {
  const expenses: ExpenseItem[] = [
    {
      id: 1,
      kind: 'expense',
      amountNumeric: '250.50',
      currency: 'INR',
      category: 'Food',
      description: 'Lunch',
      merchant: 'Cafe',
      paymentMethod: 'UPI',
      occurredDate: '2026-12-31',
    },
    {
      id: 2,
      kind: 'expense',
      amountNumeric: '120.25',
      currency: 'INR',
      category: 'Food',
      description: 'Coffee',
      merchant: 'Roasters',
      paymentMethod: 'UPI',
      occurredDate: '2026-12-20',
    },
    {
      id: 3,
      kind: 'income',
      amountNumeric: '5000.00',
      currency: 'INR',
      category: 'Freelance',
      description: 'API Review',
      merchant: 'Client',
      paymentMethod: 'Bank',
      occurredDate: '2026-12-10',
    },
  ];
  const summary = summarizeExpenses(expenses, '2026-12', '2026-12-31');
  assert.equal(summary.monthSpentMinor, 37075);
  assert.equal(summary.monthIncomeMinor, 500000);
  assert.equal(summary.todaySpentMinor, 25050);
  assert.equal(summary.byCategory[0].category, 'Food');
});

test('calculateHabitStreak computes consecutive streak and 7-day completion rate', () => {
  const entries: HabitEntryItem[] = [
    { id: 1, habitId: 10, entryDate: '2026-12-31', completed: true, note: '' },
    { id: 2, habitId: 10, entryDate: '2026-12-30', completed: true, note: '' },
    { id: 3, habitId: 10, entryDate: '2026-12-29', completed: true, note: '' },
    { id: 4, habitId: 10, entryDate: '2026-12-27', completed: true, note: '' },
  ];
  const res = calculateHabitStreak(10, entries, '2026-12-31');
  assert.equal(res.streak, 3);
  assert.equal(res.completedLast7, 4);
  assert.equal(res.rate7, 57);
});

test('detectScheduleConflicts flags overlapping blocks and ignores sequential blocks', () => {
  const base: Omit<TaskItem, 'id' | 'title' | 'startTime' | 'durationMinutes'> = {
    notes: '',
    status: 'todo',
    priority: 'medium',
    dueDate: '2026-12-31',
    category: 'Work',
    isRecurring: false,
    recurrenceRule: null,
  };
  const tasks: TaskItem[] = [
    { ...base, id: 1, title: 'Standup', startTime: '09:00', durationMinutes: 30 },
    { ...base, id: 2, title: 'API Spec', startTime: '09:15', durationMinutes: 45 },
    { ...base, id: 3, title: 'Deep Work', startTime: '10:00', durationMinutes: 60 },
  ];
  const conflicts = detectScheduleConflicts(tasks, '2026-12-31');
  assert.equal(conflicts.has(1), true);
  assert.equal(conflicts.has(2), true);
  assert.equal(conflicts.has(3), false);
});

test('summarizeDayMetrics counts today, completed, overdue, and habits', () => {
  const tasks: TaskItem[] = [
    {
      id: 1,
      title: 'Overdue report',
      notes: '',
      status: 'todo',
      priority: 'high',
      dueDate: '2026-12-30',
      startTime: null,
      durationMinutes: 30,
      category: 'Work',
      isRecurring: false,
      recurrenceRule: null,
    },
    {
      id: 2,
      title: 'Review API',
      notes: '',
      status: 'completed',
      priority: 'high',
      dueDate: '2026-12-31',
      startTime: '09:00',
      durationMinutes: 45,
      category: 'Work',
      isRecurring: false,
      recurrenceRule: null,
    },
    {
      id: 3,
      title: 'Plan Q1',
      notes: '',
      status: 'todo',
      priority: 'medium',
      dueDate: '2026-12-31',
      startTime: '11:00',
      durationMinutes: 60,
      category: 'Work',
      isRecurring: false,
      recurrenceRule: null,
    },
  ];
  const habits: HabitItem[] = [
    { id: 1, title: 'Hydrate', category: 'Health', targetPerWeek: 7, cueTime: '07:00', archived: false },
    { id: 2, title: 'Read', category: 'Learning', targetPerWeek: 7, cueTime: '21:00', archived: false },
  ];
  const entries: HabitEntryItem[] = [
    { id: 1, habitId: 1, entryDate: '2026-12-31', completed: true, note: '' },
  ];
  const metrics = summarizeDayMetrics(tasks, habits, entries, '2026-12-31');
  assert.equal(metrics.todayTotal, 2);
  assert.equal(metrics.todayCompleted, 1);
  assert.equal(metrics.overdueCount, 1);
  assert.equal(metrics.scheduledMinutes, 60);
  assert.equal(metrics.habitsDoneToday, 1);
  assert.equal(metrics.habitsTotal, 2);
});

test('parseQuickCapture parses tasks, expenses, study logs, and rejects empty input', () => {
  const empty = parseQuickCapture('   ', '2026-12-31');
  assert.equal(empty.kind, 'unknown');

  const task = parseQuickCapture('Remind me tomorrow at 9 AM to review the FleetRent API', '2026-12-31');
  assert.equal(task.kind, 'task');
  if (task.kind === 'task') {
    assert.equal(task.dueDate, addDays('2026-12-31', 1));
    assert.equal(task.startTime, '09:00');
    assert.match(task.title, /FleetRent API/i);
  }

  const exp = parseQuickCapture('I spent 250 rupees on lunch', '2026-12-31');
  assert.equal(exp.kind, 'expense');
  if (exp.kind === 'expense') {
    assert.equal(exp.amountNumeric, '250.00');
    assert.equal(exp.currency, 'INR');
    assert.equal(exp.category, 'Food');
  }

  const study = parseQuickCapture('Study TypeScript generics for 45 minutes', '2026-12-31');
  assert.equal(study.kind, 'study');
  if (study.kind === 'study') {
    assert.equal(study.durationMinutes, 45);
    assert.match(study.topic, /TypeScript generics/i);
  }
});

test('sanitizeExternalUrl and isValidCsvField block unsafe inputs', () => {
  assert.equal(sanitizeExternalUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeExternalUrl('https://github.com/example/repo'), 'https://github.com/example/repo');
  assert.equal(isValidCsvField('=SUM(A1:A2)'), "'=SUM(A1:A2)");
  assert.equal(isValidCsvField('Coffee, Large'), '"Coffee, Large"');
});


test('shared request validators reject invalid calendar dates, times and timezones', () => {
  assert.equal(isoDateSchema.safeParse('2026-12-31').success, true);
  assert.equal(isoDateSchema.safeParse('2026-02-30').success, false);
  assert.equal(localTimeSchema.safeParse('23:59').success, true);
  assert.equal(localTimeSchema.safeParse('24:00').success, false);
  assert.equal(localTimeSchema.safeParse('09:75').success, false);
  assert.equal(timeZoneSchema.safeParse('Asia/Kolkata').success, true);
  assert.equal(timeZoneSchema.safeParse('Not/A_Timezone').success, false);
});

test('decimal and currency validators match database storage expectations', () => {
  assert.equal(decimalAmountSchema.safeParse('9999999999.99').success, true);
  assert.equal(decimalAmountSchema.safeParse('10000000000.00').success, false);
  assert.equal(decimalAmountSchema.safeParse('25.123').success, false);
  assert.equal(currencyCodeSchema.parse('inr'), 'INR');
  assert.equal(currencyCodeSchema.safeParse('US').success, false);
});
