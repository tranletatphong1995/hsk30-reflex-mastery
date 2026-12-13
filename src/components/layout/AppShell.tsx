import React from 'react';
import {
  Award,
  BookOpen,
  Flame,
  GraduationCap,
  Map,
  Mic,
  Settings,
} from 'lucide-react';
import type { HskLevel } from '../../types';
import { BRAND, HSK_LEVEL_INFO } from '../../config/appConfig';
import { BrandBadge } from './BrandBadge';

export type AppTab = 'practice' | 'roadmap' | 'library' | 'exam';

interface AppShellProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  activeLevel: HskLevel;
  unlockedLevels: Record<HskLevel, boolean>;
  onSwitchLevel: (level: HskLevel) => void;
  streakDays: number;
  totalReps: number;
  hasActiveRemediation: boolean;
  onOpenSettings: () => void;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{ id: AppTab; label: string; icon: React.FC<{ className?: string }> }> = [
  { id: 'practice', label: 'Luyện Đọc', icon: Mic },
  { id: 'roadmap', label: 'Lộ Trình', icon: Map },
  { id: 'library', label: 'Từ & Ngữ Pháp', icon: BookOpen },
  { id: 'exam', label: 'Thi Lên Lớp', icon: GraduationCap },
];

export const AppShell: React.FC<AppShellProps> = ({
  activeTab,
  onSelectTab,
  activeLevel,
  unlockedLevels,
  onSwitchLevel,
  streakDays,
  totalReps,
  hasActiveRemediation,
  onOpenSettings,
  children,
}) => {
  return (
    <div className="min-h-dvh flex flex-col lg:flex-row bg-[var(--bg-canvas)] text-[var(--text-ink)]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-72 lg:flex-col lg:fixed lg:inset-y-0 border-r border-[var(--border-ink)] bg-[var(--bg-surface)] px-4 py-5 justify-between z-30">
        <div className="space-y-5">
          {/* App Brand */}
          <div className="flex items-center gap-3 px-1">
            <div className="w-10 h-10 rounded-xl bg-[var(--cinnabar)] text-white flex items-center justify-center font-hanzi-serif text-xl font-bold shadow-sm shrink-0">
              汉
            </div>
            <div className="min-w-0">
              <h1 className="text-base font-extrabold tracking-tight text-[var(--text-ink)] truncate">
                {BRAND.appName}
              </h1>
              <p className="text-[11px] text-[var(--text-muted)] truncate">
                Chuẩn mới nhất HSK 1 → 4
              </p>
            </div>
          </div>

          {/* Level Selector Pills */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)] px-1">
              Cấp độ HSK 3.0
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {([1, 2, 3, 4] as HskLevel[]).map((lvl) => {
                const unlocked = unlockedLevels[lvl];
                const isActive = activeLevel === lvl;
                return (
                  <button
                    key={lvl}
                    type="button"
                    disabled={!unlocked}
                    onClick={() => onSwitchLevel(lvl)}
                    title={
                      unlocked
                        ? HSK_LEVEL_INFO[lvl].title
                        : `Thi đỗ HSK ${lvl - 1} (≥85%) để mở khóa`
                    }
                    className={`py-2 rounded-xl text-xs font-bold transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                      isActive
                        ? 'bg-[var(--cinnabar)] text-white shadow-sm'
                        : 'bg-[var(--bg-subtle)] text-[var(--text-ink)] hover:bg-[#EAE1D0] dark:hover:bg-[#322C29]'
                    }`}
                  >
                    {unlocked ? `HSK ${lvl}` : `🔒 ${lvl}`}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Primary Navigation */}
          <nav className="space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-all cursor-pointer ${
                    isActive
                      ? 'bg-[#C83E2B]/12 text-[var(--cinnabar)] border border-[#C83E2B]/25'
                      : 'text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-ink)]'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="w-4 h-4" />
                    {item.label}
                  </span>
                  {item.id === 'exam' && hasActiveRemediation && (
                    <span className="w-2 h-2 rounded-full bg-red-500" title="Đang vá lỗ hổng" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Mini Stats */}
          <div className="grid grid-cols-2 gap-2">
            <div className="p-2.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-ink)]">
              <div className="flex items-center gap-1 text-[11px] text-[var(--text-muted)] font-medium">
                <Flame className="w-3.5 h-3.5 text-amber-500" />
                Chuỗi ngày
              </div>
              <div className="text-base font-extrabold mt-0.5">{streakDays} ngày</div>
            </div>
            <div className="p-2.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-ink)]">
              <div className="flex items-center gap-1 text-[11px] text-[var(--text-muted)] font-medium">
                <Award className="w-3.5 h-3.5 text-[var(--jade)]" />
                Tổng lượt đọc
              </div>
              <div className="text-base font-extrabold mt-0.5">{totalReps.toLocaleString()}</div>
            </div>
          </div>
        </div>

        <div className="space-y-3">
          <button
            type="button"
            onClick={onOpenSettings}
            className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-semibold text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-ink)] transition-colors cursor-pointer"
          >
            <Settings className="w-4 h-4" />
            Cài đặt & Đồng bộ thiết bị
          </button>
          <BrandBadge />
        </div>
      </aside>

      {/* Mobile Compact Header */}
      <header className="lg:hidden sticky top-0 z-30 bg-[var(--bg-surface)]/95 backdrop-blur-md border-b border-[var(--border-ink)] px-3 py-2.5 safe-pt">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[var(--cinnabar)] text-white flex items-center justify-center font-hanzi-serif text-base font-bold shrink-0">
              汉
            </div>
            <div className="min-w-0">
              <div className="text-sm font-extrabold truncate leading-tight">
                {BRAND.shortName} • HSK {activeLevel}
              </div>
              <div className="text-[10px] font-semibold text-[var(--cinnabar)] truncate">
                {BRAND.author}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--bg-subtle)] text-[11px] font-bold">
              <Flame className="w-3.5 h-3.5 text-amber-500" />
              {streakDays}
            </span>
            <button
              type="button"
              onClick={onOpenSettings}
              aria-label="Cài đặt"
              className="p-2 rounded-lg bg-[var(--bg-subtle)] text-[var(--text-ink)] cursor-pointer"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 lg:pl-72 pb-24 lg:pb-8">
        <div className="max-w-5xl mx-auto px-3 sm:px-6 py-4 sm:py-6">{children}</div>
      </main>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Điều hướng chính"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-[var(--bg-surface)]/95 backdrop-blur-md border-t border-[var(--border-ink)] px-2 pt-1.5 safe-pb"
      >
        <div className="grid grid-cols-4 gap-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`relative flex flex-col items-center justify-center py-1.5 rounded-xl text-[11px] font-semibold transition-colors cursor-pointer ${
                  isActive ? 'text-[var(--cinnabar)]' : 'text-[var(--text-muted)]'
                }`}
              >
                <Icon className="w-5 h-5 mb-0.5" />
                <span className="truncate max-w-full">{item.label}</span>
                {item.id === 'exam' && hasActiveRemediation && (
                  <span className="absolute top-1.5 right-4 w-2 h-2 rounded-full bg-red-500" />
                )}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
