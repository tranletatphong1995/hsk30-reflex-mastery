import React, { createContext, useContext, useEffect, useReducer, useState } from 'react';
import type { GeminiModelId, HskLevel, LevelDataset, UserProgressState } from '../types';
import {
  loadProgressState,
  progressReducer,
  saveProgressState,
  type ProgressAction,
} from '../modules/storage';
import { checkGeminiServerStatus } from '../modules/speech';
import { loadLevelDataset } from '../data/curriculumLoader';

interface LearningStoreContextValue {
  state: UserProgressState;
  dispatch: React.Dispatch<ProgressAction>;
  activeDataset: LevelDataset | null;
  loadingLevel: boolean;
  datasetError: string | null;
  allLoadedDatasets: Partial<Record<HskLevel, LevelDataset>>;
  ensureLevelLoaded: (level: HskLevel) => Promise<LevelDataset>;
  geminiServerConfigured: boolean;
  geminiDefaultModel: GeminiModelId;
}

const LearningStoreContext = createContext<LearningStoreContextValue | null>(null);

export const LearningStoreProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [state, dispatch] = useReducer(progressReducer, undefined, loadProgressState);
  const [loadedDatasets, setLoadedDatasets] = useState<Partial<Record<HskLevel, LevelDataset>>>({});
  const [loadingLevel, setLoadingLevel] = useState<boolean>(true);
  const [datasetError, setDatasetError] = useState<string | null>(null);
  const [geminiServerConfigured, setGeminiServerConfigured] = useState(false);
  const [geminiDefaultModel, setGeminiDefaultModel] = useState<GeminiModelId>('gemini-2.5-flash');

  // Persist progress state on every change
  useEffect(() => {
    saveProgressState(state);
  }, [state]);

  // Reconcile Gemini daily quota & RPM cooldown on mount, focus, and timer
  useEffect(() => {
    dispatch({ type: 'RECONCILE_GEMINI_QUOTA' });
    checkGeminiServerStatus().then((status) => {
      setGeminiServerConfigured(status.serverConfigured);
      setGeminiDefaultModel(status.defaultModel);
    });

    const onFocus = () => dispatch({ type: 'RECONCILE_GEMINI_QUOTA' });
    window.addEventListener('focus', onFocus);

    const interval = window.setInterval(() => {
      dispatch({ type: 'RECONCILE_GEMINI_QUOTA' });
    }, 15000);

    return () => {
      window.removeEventListener('focus', onFocus);
      window.clearInterval(interval);
    };
  }, []);

  // Apply Dark Ink mode class on <html>
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', state.settings.darkMode);
    }
  }, [state.settings.darkMode]);

  const ensureLevelLoaded = async (level: HskLevel): Promise<LevelDataset> => {
    const existing = loadedDatasets[level];
    if (existing) return existing;
    const ds = await loadLevelDataset(level);
    setLoadedDatasets((prev) => ({ ...prev, [level]: ds }));
    return ds;
  };

  useEffect(() => {
    let cancelled = false;
    setLoadingLevel(true);
    setDatasetError(null);

    loadLevelDataset(state.activeLevel)
      .then((ds) => {
        if (cancelled) return;
        setLoadedDatasets((prev) => ({ ...prev, [state.activeLevel]: ds }));
        setLoadingLevel(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setDatasetError(err instanceof Error ? err.message : 'Không thể tải dữ liệu HSK.');
        setLoadingLevel(false);
      });

    return () => {
      cancelled = true;
    };
  }, [state.activeLevel]);

  const activeDataset = loadedDatasets[state.activeLevel] || null;

  return (
    <LearningStoreContext.Provider
      value={{
        state,
        dispatch,
        activeDataset,
        loadingLevel,
        datasetError,
        allLoadedDatasets: loadedDatasets,
        ensureLevelLoaded,
        geminiServerConfigured,
        geminiDefaultModel,
      }}
    >
      {children}
    </LearningStoreContext.Provider>
  );
};

export function useLearningStore(): LearningStoreContextValue {
  const ctx = useContext(LearningStoreContext);
  if (!ctx) {
    throw new Error('useLearningStore must be used inside LearningStoreProvider');
  }
  return ctx;
}
