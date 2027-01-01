export type NavTab =
  | 'overview'
  | 'my-day'
  | 'schedule'
  | 'habits'
  | 'learning'
  | 'projects'
  | 'fitness'
  | 'career'
  | 'automations'
  | 'settings';

export type TaskStatus = 'todo' | 'in_progress' | 'blocked' | 'completed' | 'cancelled' | 'archived';
export type Priority = 'low' | 'medium' | 'high';

export interface UserProfile {
  id?: number;
  uid: string;
  email: string;
  displayName: string;
  timezone: string;
  currency: string;
  monthlyBudgetNumeric: string;
  morningBriefTime: string;
  eveningReviewTime: string;
  starterSeeded?: boolean;
}

export interface SubtaskItem {
  id: number;
  taskId: number;
  title: string;
  completed: boolean;
  sortOrder: number;
}

export interface TaskItem {
  id: number;
  title: string;
  notes: string;
  status: TaskStatus;
  priority: Priority;
  dueDate: string; // YYYY-MM-DD
  startTime: string | null; // HH:MM
  durationMinutes: number;
  category: string;
  isRecurring: boolean;
  recurrenceRule: string | null;
  subtasks?: SubtaskItem[];
  completedAt?: string | null;
}

export interface HabitItem {
  id: number;
  title: string;
  category: string;
  targetPerWeek: number;
  cueTime: string;
  archived: boolean;
}

export interface HabitEntryItem {
  id: number;
  habitId: number;
  entryDate: string; // YYYY-MM-DD
  completed: boolean;
  note: string;
}

export interface ReminderItem {
  id: number;
  taskId: number | null;
  title: string;
  remindDate: string;
  remindTime: string;
  status: 'pending' | 'snoozed' | 'dismissed' | 'completed';
  channel: string;
}

export interface ExpenseItem {
  id: number;
  kind: 'expense' | 'income';
  amountNumeric: string;
  currency: string;
  category: string;
  description: string;
  merchant: string;
  paymentMethod: string;
  occurredDate: string;
}

export interface StudySessionItem {
  id: number;
  goalTitle: string;
  topic: string;
  durationMinutes: number;
  notes: string;
  studiedDate: string;
  completed: boolean;
}

export interface ProjectItem {
  id: number;
  name: string;
  description: string;
  status: 'active' | 'planning' | 'paused' | 'completed';
  priority: Priority;
  repositoryUrl: string;
  targetDate: string | null;
}

export interface ProjectTaskItem {
  id: number;
  projectId: number;
  title: string;
  status: 'todo' | 'in_progress' | 'review' | 'done';
  priority: Priority;
  dueDate: string | null;
  estimateHours: string | null;
  blockerNote: string;
}

export interface MealItem {
  id: number;
  name: string;
  mealType: 'breakfast' | 'lunch' | 'dinner' | 'snack';
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  isEstimate: boolean;
  loggedDate: string;
}

export interface WorkoutItem {
  id: number;
  title: string;
  focusArea: string;
  durationMinutes: number;
  setsSummary: string;
  notes: string;
  loggedDate: string;
}

export interface JobApplicationItem {
  id: number;
  company: string;
  role: string;
  location: string;
  status: 'saved' | 'interested' | 'applied' | 'screening' | 'interview' | 'offer' | 'rejected' | 'withdrawn' | 'closed';
  salaryRange: string;
  sourceUrl: string;
  followUpDate: string | null;
  matchNotes: string;
}

export interface EmailDraftItem {
  id: number;
  sender: string;
  recipient: string;
  subject: string;
  summary: string;
  draftBody: string;
  needsReply: boolean;
  status: 'digest' | 'draft' | 'pending_approval' | 'approved' | 'rejected';
  receivedDate: string;
}

export interface AutomationItem {
  id: number;
  name: string;
  triggerSchedule: string;
  conditionText: string;
  actionSummary: string;
  destination: string;
  approvalRequired: boolean;
  enabled: boolean;
  lastRunAt: string | null;
  lastStatus: string;
}

export interface AutomationRunItem {
  id: number;
  automationId: number;
  runKey: string;
  status: 'completed' | 'waiting_approval' | 'failed' | 'skipped';
  summary: string;
  executedAt: string;
}

export interface AssistantMessageItem {
  id: number;
  role: 'user' | 'assistant';
  content: string;
  toolName: string | null;
  toolArgsJson: string | null;
  toolResultJson: string | null;
  status: string;
  createdAt: string;
}

export interface AuditLogItem {
  id: number;
  action: string;
  targetType: string;
  targetId: number | null;
  summary: string;
  createdAt: string;
}

export interface WorkspaceSnapshot {
  profile: UserProfile;
  tasks: TaskItem[];
  subtasks: SubtaskItem[];
  habits: HabitItem[];
  habitEntries: HabitEntryItem[];
  reminders: ReminderItem[];
  expenses: ExpenseItem[];
  studySessions: StudySessionItem[];
  projects: ProjectItem[];
  projectTasks: ProjectTaskItem[];
  meals: MealItem[];
  workouts: WorkoutItem[];
  jobs: JobApplicationItem[];
  emails: EmailDraftItem[];
  automations: AutomationItem[];
  automationRuns: AutomationRunItem[];
  assistantMessages: AssistantMessageItem[];
  auditLogs: AuditLogItem[];
}
