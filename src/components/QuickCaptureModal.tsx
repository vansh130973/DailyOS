import { useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { parseQuickCapture } from '../utils/dailyos';
import type { Priority } from '../types';

interface QuickCaptureModalProps {
  open: boolean;
  onClose: () => void;
  today: string;
  onCreateTask: (input: {
    title: string;
    priority: Priority;
    dueDate: string;
    startTime: string | null;
    durationMinutes: number;
    category: string;
  }) => Promise<boolean>;
  onCreateStudy: (input: {
    goalTitle: string;
    topic: string;
    durationMinutes: number;
    notes: string;
    studiedDate: string;
  }) => Promise<boolean>;
  onCreateMeal: (input: {
    name: string;
    mealType: 'breakfast' | 'lunch' | 'dinner' | 'snack';
    calories: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
    loggedDate: string;
  }) => Promise<boolean>;
}

const EXAMPLES = [
  'Remind me tomorrow at 9 AM to review the FleetRent API',
  'Study TypeScript generics for 45 minutes',
  'Ate paneer rice bowl 520 kcal',
];

export function QuickCaptureModal({
  open,
  onClose,
  today,
  onCreateTask,
  onCreateStudy,
  onCreateMeal,
}: QuickCaptureModalProps) {
  const [text, setText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  if (!open) return null;

  const preview = text.trim() ? parseQuickCapture(text, today) : null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setValidationError(null);
    const parsed = parseQuickCapture(text, today);
    if (parsed.kind === 'unknown') {
      setValidationError(parsed.error);
      return;
    }

    setSubmitting(true);
    let ok = false;
    try {
      if (parsed.kind === 'task') {
        ok = await onCreateTask({
          title: parsed.title,
          priority: parsed.priority,
          dueDate: parsed.dueDate,
          startTime: parsed.startTime,
          durationMinutes: parsed.durationMinutes,
          category: parsed.category,
        });
      } else if (parsed.kind === 'expense') {
        setValidationError('Expense capture has been removed from Quick Capture.');
        return;
      } else if (parsed.kind === 'study') {
        ok = await onCreateStudy({
          goalTitle: parsed.goalTitle,
          topic: parsed.topic,
          durationMinutes: parsed.durationMinutes,
          notes: '',
          studiedDate: parsed.studiedDate,
        });
      } else if (parsed.kind === 'meal') {
        ok = await onCreateMeal({
          name: parsed.name,
          mealType: parsed.mealType,
          calories: parsed.calories,
          proteinG: 0,
          carbsG: 0,
          fatG: 0,
          loggedDate: parsed.loggedDate,
        });
      }
      if (ok) {
        setText('');
        onClose();
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/30 flex items-start justify-center pt-[12vh] px-4"
      role="dialog"
      aria-modal="true"
      aria-label="Quick Capture"
    >
      <div className="w-full max-w-xl bg-white border border-[#E5E7EB] rounded-xl overflow-hidden shadow-lg">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#E5E7EB]">
          <h2 className="font-display text-sm font-semibold text-[#18181B]">Quick Capture</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Quick Capture"
            className="p-1.5 text-[#71717A] hover:text-[#18181B] rounded-md cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div>
            <label htmlFor="quick-capture-input" className="block text-xs font-medium text-[#52525B] mb-1.5">
              Type a task, study session, or meal
            </label>
            <input
              id="quick-capture-input"
              type="text"
              autoFocus
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setValidationError(null);
              }}
              placeholder="e.g. Remind me tomorrow at 9 AM to review the API"
              className="w-full px-3.5 py-2.5 text-sm bg-[#F6F7F9] border border-[#E5E7EB] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
            />
          </div>

          {validationError && (
            <p role="alert" className="text-xs text-[#B91C1C]">
              {validationError}
            </p>
          )}

          {preview && preview.kind !== 'unknown' && (
            <div className="px-3.5 py-2.5 bg-[#F0FDFA] border border-[#CCFBF1] rounded-lg text-xs text-[#115E59] space-y-1">
              <div className="font-medium capitalize">
                Detected: {preview.kind}
              </div>
              {preview.kind === 'task' && (
                <div className="tabular-nums text-[#18181B]">
                  {preview.title} · {preview.dueDate}
                  {preview.startTime ? ` · ${preview.startTime}` : ''} · {preview.durationMinutes}m · {preview.priority}
                </div>
              )}
              {preview.kind === 'expense' && (
                <div className="text-[#18181B]">Expense capture has been removed from Quick Capture.</div>
              )}
              {preview.kind === 'study' && (
                <div className="tabular-nums text-[#18181B]">
                  {preview.topic} · {preview.durationMinutes} min · {preview.studiedDate}
                </div>
              )}
              {preview.kind === 'meal' && (
                <div className="tabular-nums text-[#18181B]">
                  {preview.name} · {preview.mealType} · {preview.calories} est. kcal
                </div>
              )}
            </div>
          )}

          <div className="space-y-1.5">
            <div className="text-xs text-[#71717A]">Examples</div>
            <div className="flex flex-wrap gap-1.5">
              {EXAMPLES.map((ex) => (
                <button
                  key={ex}
                  type="button"
                  onClick={() => setText(ex)}
                  className="text-left text-xs px-2.5 py-1.5 bg-[#F6F7F9] hover:bg-[#E5E7EB]/60 text-[#52525B] rounded-md transition-colors cursor-pointer"
                >
                  {ex}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E5E7EB]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-[#52525B] hover:text-[#18181B] rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-xs font-medium text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
            >
              {submitting ? 'Saving…' : 'Save entry'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
