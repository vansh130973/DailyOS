import { useState, type FormEvent } from 'react';
import { Download, ExternalLink, Trash2 } from 'lucide-react';
import type { JobApplicationItem, Priority, ProjectTaskItem, WorkspaceSnapshot } from '../types';
import {
  decimalToMinorUnits,
  evaluateBudgetThreshold,
  formatMoneyDecimal,
  formatShortDate,
  isValidCsvField,
  sanitizeExternalUrl,
  summarizeExpenses,
} from '../utils/dailyos';

/* ===================== EXPENSES ===================== */
interface ExpensesProps {
  workspace: WorkspaceSnapshot;
  today: string;
  onCreateExpense: (input: {
    kind: 'expense' | 'income';
    amountNumeric: string;
    currency: string;
    category: string;
    description: string;
    merchant: string;
    paymentMethod: string;
    occurredDate: string;
  }) => Promise<boolean>;
  onDeleteExpense: (id: number) => Promise<void>;
}

export function ExpensesView({ workspace, today, onCreateExpense, onDeleteExpense }: ExpensesProps) {
  const [kind, setKind] = useState<'expense' | 'income'>('expense');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('Food');
  const [description, setDescription] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('UPI');
  const [occurredDate, setOccurredDate] = useState(today);
  const [error, setError] = useState<string | null>(null);

  const summary = summarizeExpenses(workspace.expenses, today.slice(0, 7), today);
  const budgetMinor = decimalToMinorUnits(workspace.profile.monthlyBudgetNumeric || '30000.00');
  const budgetState = evaluateBudgetThreshold(summary.monthSpentMinor, budgetMinor);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!/^\d+(?:\.\d{1,2})?$/.test(amount.trim())) {
      setError('Enter a valid amount (e.g. 250 or 250.50).');
      return;
    }
    if (!description.trim()) {
      setError('Enter a description.');
      return;
    }
    const ok = await onCreateExpense({
      kind,
      amountNumeric: Number(amount).toFixed(2),
      currency: workspace.profile.currency,
      category,
      description: description.trim(),
      merchant: '',
      paymentMethod,
      occurredDate,
    });
    if (ok) {
      setAmount('');
      setDescription('');
    }
  };

  const exportCsv = () => {
    const header = 'Date,Type,Category,Description,Payment Method,Currency,Amount';
    const rows = workspace.expenses.map((e) =>
      [e.occurredDate, e.kind, e.category, e.description, e.paymentMethod, e.currency, e.amountNumeric]
        .map(isValidCsvField)
        .join(','),
    );
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dailyos-expenses-${today}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#18181B]">Expenses</h1>
          <p className="mt-1 text-sm text-[#52525B]">Decimal-safe transaction ledger and monthly budget tracking.</p>
        </div>
        <button
          type="button"
          onClick={exportCsv}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#18181B] bg-white border border-[#E5E7EB] hover:bg-[#F4F4F5] rounded-lg cursor-pointer self-start sm:self-auto"
        >
          <Download className="w-3.5 h-3.5" />
          Export CSV
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 bg-white border border-[#E5E7EB] rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-[#E5E7EB]">
        <div className="p-5">
          <div className="text-xs text-[#71717A]">Month expenses</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums">
            {formatMoneyDecimal(summary.monthSpentMinor, workspace.profile.currency)}
          </div>
          <div className={`mt-1 text-xs tabular-nums ${budgetState.level === 'exceeded' ? 'text-[#B91C1C]' : budgetState.level === 'warning' ? 'text-[#B45309]' : 'text-[#52525B]'}`}>
            {budgetState.percent}% of {formatMoneyDecimal(budgetMinor, workspace.profile.currency)} budget
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs text-[#71717A]">Month income</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#15803D]">
            {formatMoneyDecimal(summary.monthIncomeMinor, workspace.profile.currency)}
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs text-[#71717A]">Spent today</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums">
            {formatMoneyDecimal(summary.todaySpentMinor, workspace.profile.currency)}
          </div>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
          <div className="sm:col-span-2">
            <label htmlFor="exp-kind" className="block text-xs text-[#52525B] mb-1">Type</label>
            <select id="exp-kind" value={kind} onChange={(e) => setKind(e.target.value as 'expense' | 'income')} className="w-full px-2.5 py-2 text-sm bg-[#F6F7F9] border border-[#E5E7EB] rounded-lg">
              <option value="expense">Expense</option>
              <option value="income">Income</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="exp-amount" className="block text-xs text-[#52525B] mb-1">Amount ({workspace.profile.currency})</label>
            <input id="exp-amount" type="text" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="250.00" className="w-full px-3 py-2 text-sm font-mono bg-[#F6F7F9] border border-[#E5E7EB] rounded-lg" />
          </div>
          <div className="sm:col-span-3">
            <label htmlFor="exp-desc" className="block text-xs text-[#52525B] mb-1">Description</label>
            <input id="exp-desc" type="text" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Lunch" className="w-full px-3 py-2 text-sm bg-[#F6F7F9] border border-[#E5E7EB] rounded-lg" />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="exp-cat" className="block text-xs text-[#52525B] mb-1">Category</label>
            <select id="exp-cat" value={category} onChange={(e) => setCategory(e.target.value)} className="w-full px-2.5 py-2 text-sm bg-[#F6F7F9] border border-[#E5E7EB] rounded-lg">
              <option>Food</option>
              <option>Transport</option>
              <option>Housing</option>
              <option>Health</option>
              <option>Learning & Tools</option>
              <option>Consulting</option>
              <option>General</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="exp-date" className="block text-xs text-[#52525B] mb-1">Date</label>
            <input id="exp-date" type="date" value={occurredDate} onChange={(e) => setOccurredDate(e.target.value)} className="w-full px-2.5 py-2 text-sm font-mono bg-[#F6F7F9] border border-[#E5E7EB] rounded-lg" />
          </div>
          <div className="sm:col-span-1">
            <button type="submit" className="w-full px-3 py-2 text-sm font-medium text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg cursor-pointer">
              Add
            </button>
          </div>
        </div>
        <div className="flex items-center gap-3 text-xs text-[#52525B]">
          <span>Payment:</span>
          {(['UPI', 'Card', 'Bank', 'Cash'] as const).map((m) => (
            <button key={m} type="button" onClick={() => setPaymentMethod(m)} className={`px-2 py-1 rounded cursor-pointer ${paymentMethod === m ? 'bg-[#18181B] text-white' : 'hover:bg-[#F4F4F5]'}`}>
              {m}
            </button>
          ))}
        </div>
        {error && <p role="alert" className="text-xs text-[#B91C1C]">{error}</p>}
      </form>

      <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-x-auto">
        <table className="w-full text-sm min-w-[600px]">
          <thead>
            <tr className="border-b border-[#E5E7EB] text-xs text-[#71717A]">
              <th className="text-left font-medium px-5 py-3">Date</th>
              <th className="text-left font-medium px-4 py-3">Description</th>
              <th className="text-left font-medium px-4 py-3">Category</th>
              <th className="text-left font-medium px-4 py-3">Method</th>
              <th className="text-right font-medium px-5 py-3">Amount</th>
              <th className="w-10 px-3 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5E7EB]">
            {workspace.expenses.map((item) => (
              <tr key={item.id} className="hover:bg-[#F9FAFB]">
                <td className="px-5 py-3 font-mono text-xs text-[#71717A] tabular-nums">{item.occurredDate}</td>
                <td className="px-4 py-3 font-medium text-[#18181B]">{item.description}</td>
                <td className="px-4 py-3 text-[#52525B]">{item.category}</td>
                <td className="px-4 py-3 text-[#71717A] text-xs">{item.paymentMethod}</td>
                <td className={`px-5 py-3 text-right font-mono tabular-nums font-medium ${item.kind === 'income' ? 'text-[#15803D]' : 'text-[#18181B]'}`}>
                  {item.kind === 'income' ? '+' : '-'}{formatMoneyDecimal(item.amountNumeric, item.currency)}
                </td>
                <td className="px-3 py-3 text-right">
                  <button type="button" onClick={() => void onDeleteExpense(item.id)} aria-label={`Delete ${item.description}`} className="p-1 text-[#71717A] hover:text-[#B91C1C] cursor-pointer">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ===================== LEARNING ===================== */
interface LearningProps {
  workspace: WorkspaceSnapshot;
  today: string;
  onCreateStudy: (input: { goalTitle: string; topic: string; durationMinutes: number; notes: string; studiedDate: string }) => Promise<boolean>;
}

export function LearningView({ workspace, today, onCreateStudy }: LearningProps) {
  const [goalTitle, setGoalTitle] = useState('Database Mastery');
  const [topic, setTopic] = useState('');
  const [durationMinutes, setDurationMinutes] = useState(45);
  const [notes, setNotes] = useState('');

  const totalMinutes = workspace.studySessions.reduce((acc, s) => acc + s.durationMinutes, 0);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!topic.trim()) return;
    const ok = await onCreateStudy({ goalTitle, topic: topic.trim(), durationMinutes, notes, studiedDate: today });
    if (ok) {
      setTopic('');
      setNotes('');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#18181B]">Learning</h1>
          <p className="mt-1 text-sm text-[#52525B]">Goals, study sessions, and focused learning hours.</p>
        </div>
        <div className="font-mono text-sm tabular-nums text-[#52525B]">
          Total logged: <strong className="text-[#18181B]">{Math.floor(totalMinutes / 60)}h {totalMinutes % 60}m</strong>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="bg-white border border-[#E5E7EB] rounded-xl p-5 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
        <div className="sm:col-span-3">
          <label htmlFor="study-goal" className="block text-xs text-[#52525B] mb-1">Goal</label>
          <input id="study-goal" type="text" value={goalTitle} onChange={(e) => setGoalTitle(e.target.value)} className="w-full px-3 py-2 text-sm bg-[#F6F7F9] border border-[#E5E7EB] rounded-lg" />
        </div>
        <div className="sm:col-span-4">
          <label htmlFor="study-topic" className="block text-xs text-[#52525B] mb-1">Topic studied</label>
          <input id="study-topic" type="text" value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="e.g. Partial indexes" className="w-full px-3 py-2 text-sm bg-[#F6F7F9] border border-[#E5E7EB] rounded-lg" />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="study-duration" className="block text-xs text-[#52525B] mb-1">Minutes</label>
          <input id="study-duration" type="number" min={5} max={480} value={durationMinutes} onChange={(e) => setDurationMinutes(Number(e.target.value) || 30)} className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-[#F6F7F9] border border-[#E5E7EB] rounded-lg" />
        </div>
        <div className="sm:col-span-3">
          <button type="submit" className="w-full px-4 py-2 text-sm font-medium text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg cursor-pointer">
            Log study session
          </button>
        </div>
      </form>

      <div className="bg-white border border-[#E5E7EB] rounded-xl divide-y divide-[#E5E7EB]">
        {workspace.studySessions.map((s) => (
          <div key={s.id} className="px-5 py-4 flex items-start justify-between gap-4">
            <div>
              <div className="text-sm font-medium text-[#18181B]">{s.topic}</div>
              <div className="text-xs text-[#71717A] mt-0.5 tabular-nums">
                {s.goalTitle} · {formatShortDate(s.studiedDate)}
              </div>
              {s.notes && <p className="mt-1 text-xs text-[#52525B]">{s.notes}</p>}
            </div>
            <div className="font-mono text-xs tabular-nums text-[#52525B] shrink-0">{s.durationMinutes} min</div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ===================== PROJECTS (LIST + KANBAN) ===================== */
interface ProjectsProps {
  workspace: WorkspaceSnapshot;
  today: string;
  onCreateProject: (input: { name: string; description: string; priority: Priority; repositoryUrl: string; targetDate: string | null }) => Promise<boolean>;
  onCreateProjectTask: (input: { projectId: number; title: string; priority: Priority; dueDate: string | null; estimateHours: string }) => Promise<boolean>;
  onMoveProjectTask: (id: number, status: ProjectTaskItem['status']) => Promise<void>;
}

const KANBAN_COLS: Array<{ id: ProjectTaskItem['status']; label: string }> = [
  { id: 'todo', label: 'To do' },
  { id: 'in_progress', label: 'In progress' },
  { id: 'review', label: 'Review' },
  { id: 'done', label: 'Done' },
];

export function ProjectsView({ workspace, today, onCreateProject, onCreateProjectTask, onMoveProjectTask }: ProjectsProps) {
  const [viewMode, setViewMode] = useState<'kanban' | 'list'>('kanban');
  const [selectedProjectId, setSelectedProjectId] = useState<number>(workspace.projects[0]?.id ?? 0);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newProjName, setNewProjName] = useState('');

  const activeProject = workspace.projects.find((p) => p.id === selectedProjectId) ?? workspace.projects[0];
  const tasks = workspace.projectTasks.filter((pt) => !activeProject || pt.projectId === activeProject.id);

  const handleAddProjTask = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeProject || !newTaskTitle.trim()) return;
    const ok = await onCreateProjectTask({
      projectId: activeProject.id,
      title: newTaskTitle.trim(),
      priority: 'medium',
      dueDate: today,
      estimateHours: '2.0',
    });
    if (ok) setNewTaskTitle('');
  };

  const handleAddProject = async (e: FormEvent) => {
    e.preventDefault();
    if (!newProjName.trim()) return;
    const ok = await onCreateProject({
      name: newProjName.trim(),
      description: 'Personal project workspace.',
      priority: 'medium',
      repositoryUrl: '',
      targetDate: null,
    });
    if (ok) setNewProjName('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#18181B]">Projects</h1>
          <p className="mt-1 text-sm text-[#52525B]">Milestones, Kanban boards, and linked repository context.</p>
        </div>

        <div className="flex items-center gap-1 bg-white border border-[#E5E7EB] p-1 rounded-lg self-start sm:self-auto">
          <button type="button" onClick={() => setViewMode('kanban')} className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${viewMode === 'kanban' ? 'bg-[#18181B] text-white' : 'text-[#52525B]'}`}>
            Kanban
          </button>
          <button type="button" onClick={() => setViewMode('list')} className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${viewMode === 'list' ? 'bg-[#18181B] text-white' : 'text-[#52525B]'}`}>
            List
          </button>
        </div>
      </div>

      {/* Project tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {workspace.projects.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setSelectedProjectId(p.id)}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
              activeProject?.id === p.id
                ? 'bg-[#0F766E] text-white border-[#0F766E]'
                : 'bg-white text-[#52525B] border-[#E5E7EB] hover:text-[#18181B]'
            }`}
          >
            {p.name}
          </button>
        ))}
        <form onSubmit={handleAddProject} className="flex items-center gap-1.5">
          <input
            type="text"
            value={newProjName}
            onChange={(e) => setNewProjName(e.target.value)}
            placeholder="New project…"
            className="px-2.5 py-1.5 text-xs bg-white border border-[#E5E7EB] rounded-lg w-36"
          />
          <button type="submit" className="px-2.5 py-1.5 text-xs font-medium bg-[#18181B] text-white rounded-lg cursor-pointer">
            Create
          </button>
        </form>
      </div>

      {activeProject && (
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-sm font-semibold text-[#18181B]">{activeProject.name}</h2>
            <p className="text-xs text-[#52525B] mt-0.5">{activeProject.description}</p>
          </div>
          {sanitizeExternalUrl(activeProject.repositoryUrl) && (
            <a
              href={sanitizeExternalUrl(activeProject.repositoryUrl)!}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs font-medium text-[#0F766E] hover:underline whitespace-nowrap shrink-0"
            >
              Repository
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>
      )}

      <form onSubmit={handleAddProjTask} className="flex items-center gap-2">
        <input
          type="text"
          value={newTaskTitle}
          onChange={(e) => setNewTaskTitle(e.target.value)}
          placeholder={`Add task to ${activeProject?.name ?? 'project'}…`}
          className="flex-1 px-3.5 py-2 text-sm bg-white border border-[#E5E7EB] rounded-lg focus:outline-none focus:border-[#0F766E]"
        />
        <button type="submit" className="px-4 py-2 text-sm font-medium text-white bg-[#0F766E] rounded-lg cursor-pointer whitespace-nowrap">
          Add item
        </button>
      </form>

      {viewMode === 'kanban' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5 items-start">
          {KANBAN_COLS.map((col) => {
            const colTasks = tasks.filter((t) => t.status === col.id);
            return (
              <div key={col.id} className="space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-[#E5E7EB] text-xs font-semibold text-[#18181B]">
                  <span>{col.label}</span>
                  <span className="font-mono text-[#71717A] tabular-nums">{colTasks.length}</span>
                </div>
                <div className="space-y-2.5">
                  {colTasks.map((pt) => (
                    <div key={pt.id} className="p-3.5 bg-white border border-[#E5E7EB] rounded-xl space-y-2">
                      <div className="text-sm font-medium text-[#18181B]">{pt.title}</div>
                      <div className="text-xs text-[#71717A] tabular-nums">
                        {pt.priority} · {pt.estimateHours ?? '1.0'}h
                      </div>
                      {pt.blockerNote && <div className="text-xs text-[#B45309]">{pt.blockerNote}</div>}
                      <select
                        aria-label={`Move "${pt.title}" status`}
                        value={pt.status}
                        onChange={(e) => void onMoveProjectTask(pt.id, e.target.value as ProjectTaskItem['status'])}
                        className="w-full px-2.5 py-1.5 text-xs bg-[#F6F7F9] border border-[#E5E7EB] rounded-md"
                      >
                        {KANBAN_COLS.map((c) => (
                          <option key={c.id} value={c.id}>{c.label}</option>
                        ))}
                      </select>
                    </div>
                  ))}
                  {colTasks.length === 0 && <div className="text-xs text-[#71717A] py-2">No items</div>}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white border border-[#E5E7EB] rounded-xl divide-y divide-[#E5E7EB]">
          {tasks.map((pt) => (
            <div key={pt.id} className="px-5 py-3.5 flex items-center justify-between gap-4">
              <div>
                <div className="text-sm font-medium text-[#18181B]">{pt.title}</div>
                <div className="text-xs text-[#71717A] tabular-nums">{pt.priority} · {pt.estimateHours ?? '1.0'}h</div>
              </div>
              <select
                aria-label={`Status for "${pt.title}"`}
                value={pt.status}
                onChange={(e) => void onMoveProjectTask(pt.id, e.target.value as ProjectTaskItem['status'])}
                className="px-2.5 py-1.5 text-xs bg-[#F6F7F9] border border-[#E5E7EB] rounded-md"
              >
                {KANBAN_COLS.map((c) => (
                  <option key={c.id} value={c.id}>{c.label}</option>
                ))}
              </select>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ===================== FITNESS & DIET ===================== */
interface FitnessProps {
  workspace: WorkspaceSnapshot;
  today: string;
  onCreateMeal: (input: { name: string; mealType: 'breakfast' | 'lunch' | 'dinner' | 'snack'; calories: number; proteinG: number; carbsG: number; fatG: number; loggedDate: string }) => Promise<boolean>;
  onCreateWorkout: (input: { title: string; focusArea: string; durationMinutes: number; setsSummary: string; notes: string; loggedDate: string }) => Promise<boolean>;
}

export function FitnessView({ workspace, today, onCreateMeal, onCreateWorkout }: FitnessProps) {
  const [mealName, setMealName] = useState('');
  const [mealType, setMealType] = useState<'breakfast' | 'lunch' | 'dinner' | 'snack'>('dinner');
  const [calories, setCalories] = useState(450);
  const [proteinG, setProteinG] = useState(28);
  const [workoutTitle, setWorkoutTitle] = useState('');
  const [workoutMin, setWorkoutMin] = useState(45);

  const todayMeals = workspace.meals.filter((m) => m.loggedDate === today);
  const totalKcal = todayMeals.reduce((sum, m) => sum + m.calories, 0);
  const totalProtein = todayMeals.reduce((sum, m) => sum + m.proteinG, 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-[#18181B]">Fitness & Diet</h1>
        <p className="mt-1 text-sm text-[#52525B]">
          Meal and workout logs with estimated nutrition. Weight measurements, food catalog and Forma Fitness sync are not connected yet.
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-[#E5E7EB] rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-[#E5E7EB]">
        <div className="p-5">
          <div className="text-xs text-[#71717A]">Today calories (est.)</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums">{totalKcal} kcal</div>
        </div>
        <div className="p-5">
          <div className="text-xs text-[#71717A]">Today protein (est.)</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums">{totalProtein} g</div>
        </div>
        <div className="p-5">
          <div className="text-xs text-[#71717A]">Workouts logged</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums">{workspace.workouts.length}</div>
        </div>
        <div className="p-5">
          <div className="text-xs text-[#71717A]">Forma Fitness</div>
          <div className="mt-1 text-sm font-medium text-[#52525B]">Not connected</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-[#E5E7EB] rounded-xl">
          <div className="px-5 py-4 border-b border-[#E5E7EB] font-display text-sm font-semibold">Meals</div>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!mealName.trim()) return;
              const ok = await onCreateMeal({ name: mealName.trim(), mealType, calories, proteinG, carbsG: 0, fatG: 0, loggedDate: today });
              if (ok) setMealName('');
            }}
            className="p-4 border-b border-[#E5E7EB] grid grid-cols-2 sm:grid-cols-12 gap-2"
          >
            <input type="text" value={mealName} onChange={(e) => setMealName(e.target.value)} placeholder="Meal name" className="col-span-2 sm:col-span-5 px-2.5 py-1.5 text-xs bg-[#F6F7F9] border border-[#E5E7EB] rounded-md" />
            <select value={mealType} onChange={(e) => setMealType(e.target.value as 'breakfast' | 'lunch' | 'dinner' | 'snack')} className="sm:col-span-2 px-2 py-1.5 text-xs bg-[#F6F7F9] border border-[#E5E7EB] rounded-md">
              <option value="breakfast">Breakfast</option>
              <option value="lunch">Lunch</option>
              <option value="dinner">Dinner</option>
              <option value="snack">Snack</option>
            </select>
            <input type="number" value={calories} onChange={(e) => setCalories(Number(e.target.value) || 0)} aria-label="Calories" className="sm:col-span-2 px-2 py-1.5 text-xs font-mono bg-[#F6F7F9] border border-[#E5E7EB] rounded-md" />
            <input type="number" value={proteinG} onChange={(e) => setProteinG(Number(e.target.value) || 0)} aria-label="Protein grams" className="sm:col-span-1 px-2 py-1.5 text-xs font-mono bg-[#F6F7F9] border border-[#E5E7EB] rounded-md" />
            <button type="submit" className="col-span-2 sm:col-span-2 px-2.5 py-1.5 text-xs font-medium bg-[#0F766E] text-white rounded-md cursor-pointer">
              Log
            </button>
          </form>
          <ul className="divide-y divide-[#E5E7EB]">
            {workspace.meals.map((m) => (
              <li key={m.id} className="px-5 py-3 flex items-center justify-between gap-3 text-sm">
                <div>
                  <div className="font-medium text-[#18181B]">{m.name}</div>
                  <div className="text-xs text-[#71717A] tabular-nums">{m.mealType} · {formatShortDate(m.loggedDate)} · Estimate</div>
                </div>
                <div className="font-mono text-xs tabular-nums text-[#52525B] shrink-0">
                  {m.calories} kcal · {m.proteinG}g P
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="bg-white border border-[#E5E7EB] rounded-xl">
          <div className="px-5 py-4 border-b border-[#E5E7EB] font-display text-sm font-semibold">Workouts</div>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!workoutTitle.trim()) return;
              const ok = await onCreateWorkout({ title: workoutTitle.trim(), focusArea: 'Strength', durationMinutes: workoutMin, setsSummary: '', notes: '', loggedDate: today });
              if (ok) setWorkoutTitle('');
            }}
            className="p-4 border-b border-[#E5E7EB] flex items-center gap-2"
          >
            <input type="text" value={workoutTitle} onChange={(e) => setWorkoutTitle(e.target.value)} placeholder="Workout session" className="flex-1 px-2.5 py-1.5 text-xs bg-[#F6F7F9] border border-[#E5E7EB] rounded-md" />
            <input type="number" value={workoutMin} onChange={(e) => setWorkoutMin(Number(e.target.value) || 30)} aria-label="Duration minutes" className="w-16 px-2 py-1.5 text-xs font-mono bg-[#F6F7F9] border border-[#E5E7EB] rounded-md" />
            <button type="submit" className="px-3 py-1.5 text-xs font-medium bg-[#0F766E] text-white rounded-md cursor-pointer">
              Log
            </button>
          </form>
          <ul className="divide-y divide-[#E5E7EB]">
            {workspace.workouts.map((w) => (
              <li key={w.id} className="px-5 py-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="text-sm font-medium text-[#18181B]">{w.title}</div>
                  <div className="font-mono text-xs tabular-nums text-[#52525B]">{w.durationMinutes} min</div>
                </div>
                <div className="text-xs text-[#71717A] mt-0.5">{w.focusArea} · {formatShortDate(w.loggedDate)} {w.setsSummary ? `· ${w.setsSummary}` : ''}</div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}

/* ===================== CAREER ===================== */
interface CareerProps {
  workspace: WorkspaceSnapshot;
  today: string;
  onCreateJob: (input: Omit<JobApplicationItem, 'id'>) => Promise<boolean>;
  onUpdateJobStatus: (id: number, status: JobApplicationItem['status']) => Promise<void>;
}

export function CareerView({ workspace, today, onCreateJob, onUpdateJobStatus }: CareerProps) {
  const [company, setCompany] = useState('');
  const [role, setRole] = useState('');
  const [location, setLocation] = useState('Remote');

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-[#18181B]">Career</h1>
        <p className="mt-1 text-sm text-[#52525B]">Manually tracked roles, pipeline stages, and follow-up dates. Live job discovery and automatic submissions are not connected.</p>
      </div>

      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!company.trim() || !role.trim()) return;
          const ok = await onCreateJob({ company: company.trim(), role: role.trim(), location, status: 'saved', salaryRange: '', sourceUrl: '', followUpDate: today, matchNotes: '' });
          if (ok) {
            setCompany('');
            setRole('');
          }
        }}
        className="bg-white border border-[#E5E7EB] rounded-xl p-4 grid grid-cols-1 sm:grid-cols-12 gap-3"
      >
        <input type="text" value={company} onChange={(e) => setCompany(e.target.value)} placeholder="Company" className="sm:col-span-4 px-3 py-2 text-sm bg-[#F6F7F9] border border-[#E5E7EB] rounded-lg" />
        <input type="text" value={role} onChange={(e) => setRole(e.target.value)} placeholder="Role title" className="sm:col-span-4 px-3 py-2 text-sm bg-[#F6F7F9] border border-[#E5E7EB] rounded-lg" />
        <input type="text" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Location" className="sm:col-span-2 px-3 py-2 text-sm bg-[#F6F7F9] border border-[#E5E7EB] rounded-lg" />
        <button type="submit" className="sm:col-span-2 px-4 py-2 text-sm font-medium text-white bg-[#0F766E] rounded-lg cursor-pointer">
          Save role
        </button>
      </form>

      <div className="bg-white border border-[#E5E7EB] rounded-xl divide-y divide-[#E5E7EB]">
        {workspace.jobs.map((job) => (
          <div key={job.id} className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-sm font-semibold text-[#18181B]">
                {job.role} — {job.company}
              </div>
              <div className="text-xs text-[#71717A] mt-0.5 tabular-nums">
                {job.location}
                {job.salaryRange ? ` · ${job.salaryRange}` : ''}
                {job.followUpDate ? ` · Follow-up ${formatShortDate(job.followUpDate)}` : ''}
              </div>
              {job.matchNotes && <p className="mt-1 text-xs text-[#52525B]">{job.matchNotes}</p>}
            </div>
            <select
              aria-label={`Application status for ${job.company}`}
              value={job.status}
              onChange={(e) => void onUpdateJobStatus(job.id, e.target.value as JobApplicationItem['status'])}
              className="px-2.5 py-1.5 text-xs bg-[#F6F7F9] border border-[#E5E7EB] rounded-md shrink-0 self-start sm:self-center"
            >
              <option value="saved">Saved</option>
              <option value="interested">Interested</option>
              <option value="applied">Applied</option>
              <option value="screening">Screening</option>
              <option value="interview">Interview</option>
              <option value="offer">Offer</option>
              <option value="rejected">Rejected</option>
              <option value="withdrawn">Withdrawn</option>
              <option value="closed">Closed</option>
            </select>
          </div>
        ))}
      </div>
    </div>
  );
}

