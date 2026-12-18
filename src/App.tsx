import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { AssistantModal } from './components/ai/AssistantModal';
import { EvolutionTab } from './components/evolution/EvolutionTab';
import { HealthTab } from './components/health/HealthTab';
import { AgentInboxDrawer } from './components/inbox/AgentInboxDrawer';
import { BottomNav } from './components/layout/BottomNav';
import { Header } from './components/layout/Header';
import { SettingsModal } from './components/settings/SettingsModal';
import { RestTimerBanner } from './components/sport/RestTimerBanner';
import { SportTab } from './components/sport/SportTab';
import { TodayTab } from './components/today/TodayTab';
import { db } from './db/db';
import { seedDemoDataIfEmpty } from './db/seed';
import { useRestTimer } from './hooks/useRestTimer';
import { useSyncStatus } from './hooks/useSyncStatus';
import { useTheme } from './hooks/useTheme';
import { getRestPrefs, saveRestPrefs } from './services/config';
import { initAutoSync, rolloverOverdueTasks, syncNow } from './services/syncEngine';
import type { TabId } from './types';

const TAB_TITLES: Record<TabId, string> = {
  today: "Aujourd'hui",
  sport: 'Sport',
  health: 'Santé',
  evolution: 'Résumé',
};

export function App() {
  const [activeTab, setActiveTab] = useState<TabId>('today');
  const [isScrolled, setIsScrolled] = useState(false);
  const [createTaskSignal, setCreateTaskSignal] = useState(0);
  const [startWorkoutSignal, setStartWorkoutSignal] = useState(0);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [inboxOpen, setInboxOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [dataVersion, setDataVersion] = useState(0);
  const [toast, setToast] = useState<string | null>(null);

  const { theme, toggleTheme, palette, setPalette, paletteDef } = useTheme();
  const syncStatus = useSyncStatus();
  const restTimer = useRestTimer();

  const tasks = useLiveQuery(() => db.tasks.toArray(), [], []);
  const workouts = useLiveQuery(() => db.workouts.toArray(), [], []);
  const goals = useLiveQuery(() => db.goals.toArray(), [], []);
  const healthCheckins = useLiveQuery(() => db.healthCheckins.toArray(), [], []);
  const agentActions = useLiveQuery(() => db.agentActions.toArray(), [], []);
  const scheduleEvents = useLiveQuery(() => db.scheduleEvents.toArray(), [], []);

  const pendingAgentCount = agentActions.filter((a) => a.status === 'pending').length;

  useEffect(() => {
    const runRollover = async () => {
      const moved = await rolloverOverdueTasks();
      if (moved.length === 1) {
        const slot = moved[0].time_block ? ` (${moved[0].time_block})` : '';
        setToast(`1 tâche reportée à aujourd'hui${slot}.`);
      } else if (moved.length > 1) {
        setToast(`${moved.length} tâches non terminées reportées à aujourd'hui.`);
      }
    };

    void seedDemoDataIfEmpty().then(async (migrated) => {
      if (migrated) setDataVersion((v) => v + 1);
      await runRollover();
    });
    const cleanupSync = initAutoSync();

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void runRollover();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    // iPhone 15 Pro Action Button URL shortcuts: /?action=new-task | start-workout | ai-chat
    const params = new URLSearchParams(window.location.search);
    const shortcut = params.get('action');
    if (shortcut === 'new-task') {
      setActiveTab('today');
      setCreateTaskSignal((s) => s + 1);
      window.history.replaceState({}, '', window.location.pathname);
    } else if (shortcut === 'start-workout') {
      setActiveTab('sport');
      setStartWorkoutSignal((s) => s + 1);
      window.history.replaceState({}, '', window.location.pathname);
    } else if (shortcut === 'ai-chat') {
      setAssistantOpen(true);
      window.history.replaceState({}, '', window.location.pathname);
    } else if (shortcut === 'inbox') {
      setInboxOpen(true);
      window.history.replaceState({}, '', window.location.pathname);
    }

    return () => {
      cleanupSync();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  useEffect(() => {
    const onScroll = () => {
      setIsScrolled(window.scrollY > 34);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [activeTab]);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 2800);
    return () => window.clearTimeout(id);
  }, [toast]);

  const handleSyncClick = async () => {
    const res = await syncNow(true);
    setToast(res.message);
  };

  return (
    <div className="min-h-[100dvh] bg-bg-light text-slate-900 dark:bg-bg-dark dark:text-white">
      <Header
        title={TAB_TITLES[activeTab]}
        isScrolled={isScrolled}
        syncStatus={syncStatus}
        pendingAgentCount={pendingAgentCount}
        showAddButton={activeTab === 'today'}
        onAddClick={() => setCreateTaskSignal((s) => s + 1)}
        onSyncNow={() => void handleSyncClick()}
        onOpenAssistant={() => setAssistantOpen(true)}
        onOpenInbox={() => setInboxOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <RestTimerBanner
        timer={restTimer}
        onSelectPreset={(sec) => {
          const current = getRestPrefs();
          saveRestPrefs({ ...current, defaultSeconds: sec });
        }}
      />

      <main className="mx-auto w-full max-w-md px-4 pt-1 pb-[calc(5.75rem+env(safe-area-inset-bottom))]">
        {activeTab === 'today' && (
          <TodayTab
            tasks={tasks}
            goals={goals}
            scheduleEvents={scheduleEvents}
            externalCreateSignal={createTaskSignal}
            onNotify={setToast}
            onSyncNow={async () => {
              const res = await syncNow(true);
              setToast(res.message);
            }}
          />
        )}
        {activeTab === 'sport' && (
          <SportTab
            key={dataVersion}
            workouts={workouts}
            restTimer={restTimer}
            externalStartSignal={startWorkoutSignal}
            onNotify={setToast}
          />
        )}
        {activeTab === 'health' && (
          <HealthTab
            checkins={healthCheckins}
            tasks={tasks}
            workouts={workouts}
            theme={theme}
            paletteDef={paletteDef}
            onNotify={setToast}
          />
        )}
        {activeTab === 'evolution' && (
          <EvolutionTab
            tasks={tasks}
            workouts={workouts}
            goals={goals}
            theme={theme}
            paletteDef={paletteDef}
          />
        )}
      </main>

      <BottomNav
        activeTab={activeTab}
        onChangeTab={(tab) => {
          setActiveTab(tab);
          window.scrollTo({ top: 0 });
        }}
      />

      <AssistantModal
        open={assistantOpen}
        isOnline={syncStatus.isOnline}
        isConfigured={syncStatus.isConfigured}
        onClose={() => setAssistantOpen(false)}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <AgentInboxDrawer
        open={inboxOpen}
        actions={agentActions}
        onClose={() => setInboxOpen(false)}
      />

      <SettingsModal
        open={settingsOpen}
        theme={theme}
        palette={palette}
        syncStatus={syncStatus}
        onClose={() => setSettingsOpen(false)}
        onToggleTheme={toggleTheme}
        onSelectPalette={setPalette}
        onNotify={setToast}
        onDataReset={() => {
          setDataVersion((v) => v + 1);
          setSettingsOpen(false);
        }}
      />

      {toast && (
        <div className="pointer-events-none fixed inset-x-0 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-50 flex justify-center px-4">
          <div className="max-w-sm rounded-full border border-white/10 bg-[#1C1C1E]/95 px-4 py-2 text-center text-[13px] font-medium text-white shadow-2xl backdrop-blur-xl">
            {toast}
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
