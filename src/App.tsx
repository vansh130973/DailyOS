import { useEffect, useState, type ComponentType } from 'react';
import {
  Activity,
  BookOpen,
  Briefcase,
  Calendar,
  CheckSquare,
  FolderKanban,
  Home,
  LogOut,
  Menu,
  Plus,
  Repeat,
  Settings,
  X,
  Zap,
} from 'lucide-react';
import { useDailyOS } from './hooks/useDailyOS';
import type { NavTab } from './types';
import { AuthGate } from './components/AuthGate';
import { QuickCaptureModal } from './components/QuickCaptureModal';
import { OverviewView } from './components/OverviewView';
import { HabitsView, MyDayView, ScheduleView } from './components/PlannerViews';
import {
  CareerView,
  FitnessView,
  LearningView,
  ProjectsView,
} from './components/PersonalModulesView';
import { AutomationsView, SettingsView } from './components/SystemViews';

interface NavItem {
  id: NavTab;
  label: string;
  icon: ComponentType<{ className?: string }>;
  group: 'primary' | 'modules' | 'system';
}

const NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'Overview', icon: Home, group: 'primary' },
  { id: 'my-day', label: 'My Day', icon: CheckSquare, group: 'primary' },
  { id: 'schedule', label: 'Schedule', icon: Calendar, group: 'primary' },
  { id: 'habits', label: 'Habits', icon: Repeat, group: 'primary' },
  { id: 'learning', label: 'Learning', icon: BookOpen, group: 'modules' },
  { id: 'projects', label: 'Projects', icon: FolderKanban, group: 'modules' },
  { id: 'fitness', label: 'Fitness', icon: Activity, group: 'modules' },
  { id: 'career', label: 'Career', icon: Briefcase, group: 'modules' },
  { id: 'automations', label: 'Automations', icon: Zap, group: 'system' },
  { id: 'settings', label: 'Settings', icon: Settings, group: 'system' },
];

export default function App() {
  const os = useDailyOS();
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [captureOpen, setCaptureOpen] = useState(false);
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);

  // Cmd/Ctrl+K shortcut for Quick Capture
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCaptureOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  if (os.mode === 'checking') {
    return (
      <div className="min-h-screen bg-[#F6F7F9] flex items-center justify-center text-sm text-[#52525B]">
        Loading DailyOS…
      </div>
    );
  }

  if (os.mode === 'signed_out' || !os.workspace) {
    return (
      <AuthGate
        onSignIn={() => void os.handleSignIn()}
        onEmailAuth={os.handleEmailAuth}
        onPasswordReset={os.handlePasswordReset}
        onExploreDemo={os.enterDemo}
        error={os.error}
      />
    );
  }

  const activeItem = NAV_ITEMS.find((n) => n.id === activeTab) ?? NAV_ITEMS[0];

  const navigate = (tab: NavTab) => {
    setActiveTab(tab);
    setMobileMoreOpen(false);
  };

  const renderGroup = (group: NavItem['group'], heading: string) => (
    <div className="space-y-0.5">
      <div className="px-3 pb-1 text-[11px] font-medium text-[#71717A]">{heading}</div>
      {NAV_ITEMS.filter((i) => i.group === group).map((item) => {
        const Icon = item.icon;
        const active = activeTab === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => navigate(item.id)}
            className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-sm rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
              active
                ? 'bg-[#F0FDFA] text-[#0F766E] font-medium'
                : 'text-[#52525B] hover:text-[#18181B] hover:bg-[#F4F4F5]'
            }`}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </span>
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F6F7F9] text-[#18181B] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex flex-col w-60 shrink-0 bg-white border-r border-[#E5E7EB] sticky top-0 h-screen">
        <div className="px-5 h-16 flex items-center border-b border-[#E5E7EB]">
          <button
            type="button"
            onClick={() => navigate('overview')}
            className="font-display text-lg font-bold tracking-tight text-[#18181B] whitespace-nowrap cursor-pointer"
          >
            DailyOS
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Primary navigation">
          {renderGroup('primary', 'Daily')}
          {renderGroup('modules', 'Modules')}
          {renderGroup('system', 'System')}
        </nav>

        <div className="p-3 border-t border-[#E5E7EB] space-y-2">
          <div className="flex items-center gap-2.5 px-2 py-1.5">
            <img
              src={os.firebaseUser?.photoURL || '/src/assets/images/dailyos_user_avatar_1798711564967.jpg'}
              alt={os.workspace.profile.displayName}
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-full object-cover border border-[#E5E7EB] shrink-0"
            />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-medium text-[#18181B] truncate">
                {os.workspace.profile.displayName}
              </div>
              <div className="text-[11px] text-[#71717A] truncate">
                {os.mode === 'demo' ? 'Demo preview' : os.workspace.profile.email}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1">
            {os.mode === 'demo' ? (
              <button
                type="button"
                onClick={() => void os.handleSignIn()}
                className="flex-1 px-3 py-1.5 text-xs font-medium text-white bg-[#0F766E] hover:bg-[#115E59] rounded-md cursor-pointer whitespace-nowrap"
              >
                Sign in with Google
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void os.handleSignOut()}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs text-[#52525B] hover:text-[#18181B] hover:bg-[#F4F4F5] rounded-md cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign out
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* Main content area */}
      <div className="flex-1 min-w-0 flex flex-col pb-20 lg:pb-8">
        <header className="sticky top-0 z-30 h-14 bg-white/95 backdrop-blur border-b border-[#E5E7EB] px-4 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="lg:hidden font-display text-base font-bold text-[#18181B] whitespace-nowrap shrink-0">
              DailyOS
            </span>
            <span className="hidden lg:inline text-sm text-[#71717A] whitespace-nowrap">
              Workspace / <span className="text-[#18181B] font-medium">{activeItem.label}</span>
            </span>
            {os.mode === 'demo' && (
              <span className="hidden sm:inline text-xs text-[#B45309] whitespace-nowrap">
                · Demo mode (not synced)
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setCaptureOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Quick capture
            </button>
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1200px] mx-auto px-4 lg:px-8 py-6 lg:py-8">
          {os.error && (
            <div
              role="alert"
              className="mb-6 px-4 py-3 text-sm text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-xl flex items-center justify-between gap-4"
            >
              <span>{os.error}</span>
              <button
                type="button"
                onClick={() => os.setError(null)}
                aria-label="Dismiss error"
                className="p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {activeTab === 'overview' && (
            <OverviewView
              workspace={os.workspace}
              today={os.today}
              onNavigate={navigate}
              onUpdateTask={os.updateTask}
              onCreateTask={os.createTask}
              onToggleHabit={os.toggleHabitEntry}
            />
          )}

          {activeTab === 'my-day' && (
            <MyDayView
              workspace={os.workspace}
              today={os.today}
              onCreateTask={os.createTask}
              onUpdateTask={os.updateTask}
              onDeleteTask={os.deleteTask}
              onAddSubtask={os.addSubtask}
              onToggleSubtask={os.toggleSubtask}
              onCreateReminder={os.createReminder}
              onUpdateReminder={os.updateReminder}
            />
          )}

          {activeTab === 'schedule' && (
            <ScheduleView
              workspace={os.workspace}
              today={os.today}
              onCreateTask={os.createTask}
              onUpdateTask={os.updateTask}
            />
          )}

          {activeTab === 'habits' && (
            <HabitsView
              workspace={os.workspace}
              today={os.today}
              onCreateHabit={os.createHabit}
              onToggleHabit={os.toggleHabitEntry}
              onDeleteHabit={os.deleteHabit}
            />
          )}

          {activeTab === 'learning' && (
            <LearningView
              workspace={os.workspace}
              today={os.today}
              onCreateStudy={os.createStudySession}
            />
          )}

          {activeTab === 'projects' && (
            <ProjectsView
              workspace={os.workspace}
              today={os.today}
              onCreateProject={os.createProject}
              onCreateProjectTask={os.createProjectTask}
              onMoveProjectTask={os.moveProjectTask}
            />
          )}

          {activeTab === 'fitness' && (
            <FitnessView
              workspace={os.workspace}
              today={os.today}
              onCreateMeal={os.createMeal}
              onCreateWorkout={os.createWorkout}
            />
          )}

          {activeTab === 'career' && (
            <CareerView
              workspace={os.workspace}
              today={os.today}
              onCreateJob={os.createJob}
              onUpdateJobStatus={os.updateJobStatus}
            />
          )}

          {activeTab === 'automations' && (
            <AutomationsView
              workspace={os.workspace}
              onToggle={os.toggleAutomation}
              onTestRun={os.testAutomation}
              onUpdateSchedule={os.updateAutomationSchedule}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              workspace={os.workspace}
              onUpdateProfile={os.updateProfile}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Nav (60px high, well under 15% cap) */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-[60px] bg-white border-t border-[#E5E7EB] grid grid-cols-5"
      >
        <button
          type="button"
          onClick={() => navigate('overview')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] cursor-pointer ${
            activeTab === 'overview' ? 'text-[#0F766E] font-medium' : 'text-[#52525B]'
          }`}
        >
          <Home className="w-4 h-4" />
          <span>Home</span>
        </button>
        <button
          type="button"
          onClick={() => navigate('my-day')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] cursor-pointer ${
            activeTab === 'my-day' ? 'text-[#0F766E] font-medium' : 'text-[#52525B]'
          }`}
        >
          <CheckSquare className="w-4 h-4" />
          <span>My Day</span>
        </button>
        <button
          type="button"
          onClick={() => setCaptureOpen(true)}
          className="flex flex-col items-center justify-center gap-0.5 text-[11px] text-[#0F766E] font-medium cursor-pointer"
        >
          <Plus className="w-5 h-5" />
          <span>Capture</span>
        </button>
        <button
          type="button"
          onClick={() => navigate('schedule')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] cursor-pointer ${
            activeTab === 'schedule' ? 'text-[#0F766E] font-medium' : 'text-[#52525B]'
          }`}
        >
          <Calendar className="w-4 h-4" />
          <span>Schedule</span>
        </button>
        <button
          type="button"
          onClick={() => setMobileMoreOpen(true)}
          className="flex flex-col items-center justify-center gap-0.5 text-[11px] text-[#52525B] cursor-pointer"
        >
          <Menu className="w-4 h-4" />
          <span>More</span>
        </button>
      </nav>

      {/* Mobile More Sheet */}
      {mobileMoreOpen && (
        <div
          className="lg:hidden fixed inset-0 z-40 bg-black/30 flex items-end"
          role="dialog"
          aria-modal="true"
          aria-label="More modules"
        >
          <div className="w-full bg-white rounded-t-2xl p-5 max-h-[80vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between">
              <span className="font-display text-sm font-semibold">All modules</span>
              <button
                type="button"
                onClick={() => setMobileMoreOpen(false)}
                aria-label="Close menu"
                className="p-1.5 text-[#52525B] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.id)}
                    className={`flex items-center gap-2 px-3 py-2.5 text-sm rounded-lg border cursor-pointer ${
                      activeTab === item.id
                        ? 'bg-[#F0FDFA] text-[#0F766E] border-[#CCFBF1]'
                        : 'bg-white text-[#18181B] border-[#E5E7EB]'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Quick Capture Modal */}
      <QuickCaptureModal
        open={captureOpen}
        onClose={() => setCaptureOpen(false)}
        today={os.today}
        onCreateTask={os.createTask}
        onCreateStudy={os.createStudySession}
        onCreateMeal={os.createMeal}
      />

      {/* Ephemeral Toast */}
      {os.toast && (
        <div
          role="status"
          className="fixed bottom-20 lg:bottom-6 right-4 lg:right-6 z-50 px-4 py-2.5 bg-[#18181B] text-white text-xs font-medium rounded-lg shadow-lg"
        >
          {os.toast}
        </div>
      )}
    </div>
  );
}
