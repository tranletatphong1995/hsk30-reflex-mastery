import React, { useState } from 'react';
import type { HskLevel } from './types';
import { LearningStoreProvider, useLearningStore } from './hooks';
import { isExamLockedByRemediation } from './modules/exam';
import { AppShell, type AppTab } from './components/layout';
import { PracticeStudio } from './components/practice';
import { RoadmapView } from './components/roadmap';
import { LibraryView } from './components/library';
import { ExamHub } from './components/exam';
import { SettingsModal } from './components/settings';
import { Card } from './components/ui';

const AppContent: React.FC = () => {
  const { state, dispatch, activeDataset, loadingLevel, datasetError } =
    useLearningStore();
  const [activeTab, setActiveTab] = useState<AppTab>('practice');
  const [settingsOpen, setSettingsOpen] = useState(false);

  const unlockedLevels: Record<HskLevel, boolean> = {
    1: state.levels[1].unlocked,
    2: state.levels[2].unlocked,
    3: state.levels[3].unlocked,
    4: state.levels[4].unlocked,
  };

  const hasActiveRemediation = isExamLockedByRemediation(
    state.levels[state.activeLevel].activeRemediation
  );

  return (
    <AppShell
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      activeLevel={state.activeLevel}
      unlockedLevels={unlockedLevels}
      onSwitchLevel={(lvl) => dispatch({ type: 'SWITCH_LEVEL', level: lvl })}
      streakDays={state.streakDays}
      totalReps={state.totalRepsAllTime}
      hasActiveRemediation={hasActiveRemediation}
      onOpenSettings={() => setSettingsOpen(true)}
    >
      {datasetError ? (
        <Card padding="lg" className="text-center text-red-600 font-semibold">
          Lỗi tải dữ liệu HSK {state.activeLevel}: {datasetError}
        </Card>
      ) : loadingLevel || !activeDataset ? (
        <Card padding="lg" className="text-center space-y-2">
          <div className="font-hanzi text-3xl font-bold text-[var(--cinnabar)] animate-pulse">
            汉字
          </div>
          <div className="text-sm font-semibold text-[var(--text-muted)]">
            Đang tải giáo trình HSK {state.activeLevel} chuẩn 3.0...
          </div>
        </Card>
      ) : (
        <>
          {activeTab === 'practice' && (
            <PracticeStudio
              dataset={activeDataset}
              onGoToExam={() => setActiveTab('exam')}
              onOpenSettings={() => setSettingsOpen(true)}
            />
          )}
          {activeTab === 'roadmap' && (
            <RoadmapView
              activeDataset={activeDataset}
              onJumpToPractice={() => setActiveTab('practice')}
              onOpenExam={() => setActiveTab('exam')}
            />
          )}
          {activeTab === 'library' && <LibraryView />}
          {activeTab === 'exam' && (
            <ExamHub
              dataset={activeDataset}
              onGoToPractice={() => setActiveTab('practice')}
            />
          )}
        </>
      )}

      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </AppShell>
  );
};

export function App() {
  return (
    <LearningStoreProvider>
      <AppContent />
    </LearningStoreProvider>
  );
}

export default App;
