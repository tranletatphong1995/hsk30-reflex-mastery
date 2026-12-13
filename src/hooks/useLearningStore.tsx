import React, { createContext, useContext, useEffect, useReducer, useState } from 'react';
import type { HskLevel, LevelDataset, UserProgressState } from '../types';
import {
  loadProgressState,
  progressReducer,
  saveProgressState,
  type ProgressAction,
} from '../modules/storage';
import { checkAzureServerStatus } from '../modules/speech';
import { loadLevelDataset } from '../data/curriculumLoader';

interface LearningStoreContextValue {
  state: UserProgressState;
  dispatch: React.Dispatch<ProgressAction>;
  activeDataset: LevelDataset | null;
  loadingLevel: boolean;
  datasetError: string | null;
  allLoadedDatasets: Partial<Record<HskLevel, LevelDataset>>;
  ensureLevelLoaded: (level: HskLevel) => Promise<LevelDataset>;
  azureServerConfigured: boolean;
  azureServerRegion: string | null;
}

const LearningStoreContext = createContext<LearningStoreContextValue | null>(null);

export const LearningStoreProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [state, dispatch] = useReducer(progressReducer, undefined, loadProgressState);
  const [loadedDatasets, setLoadedDatasets] = useState<Partial<Record<HskLevel, LevelDataset>>>({});
  const [loadingLevel, setLoadingLevel] = useState<boolean>(true);
  const [datasetError, setDatasetError] = useState<string | null>(null);
  const [azureServerConfigured, setAzureServerConfigured] = useState(false);
  const [azureServerRegion, setAzureServerRegion] = useState<string | null>(null);

  // Persist progress state on every change
  useEffect(() => {
    saveProgressState(state);
  }, [state]);

  // Reconcile Azure quota cycle on mount & whenever tab returns to foreground
  useEffect(() => {
    dispatch({ type: 'RECONCILE_AZURE_QUOTA' });
    checkAzureServerStatus().then((status) => {
      setAzureServerConfigured(status.serverConfigured);
      setAzureServerRegion(status.region);
    });

    const onFocus = () => dispatch({ type: 'RECONCILE_AZURE_QUOTA' });
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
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
        azureServerConfigured,
        azureServerRegion,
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
