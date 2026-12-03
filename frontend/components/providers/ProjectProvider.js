'use client';

import { createContext, useContext, useEffect, useMemo, useState } from 'react';
const ProjectContext = createContext(null);
const STORAGE_KEY_PROJECT = 'trail_dashboard_project';
const STORAGE_KEY_DAYS = 'trail_dashboard_days';

function loadPreference(key) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function storePreference(key, value) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // The dashboard still works with in-memory preferences.
  }
}
export function ProjectProvider({
  children
}) {
  const [projectId, setProjectIdState] = useState('demo-project');
  const [days, setDaysState] = useState(7);
  useEffect(() => {
    const storedProject = loadPreference(STORAGE_KEY_PROJECT);
    const storedDays = loadPreference(STORAGE_KEY_DAYS);
    if (storedProject) setProjectIdState(storedProject);
    const selectedDays = Number(storedDays);
    if (Number.isInteger(selectedDays) && selectedDays >= 1 && selectedDays <= 90) setDaysState(selectedDays);
  }, []);
  const setProjectId = id => {
    setProjectIdState(id);
    storePreference(STORAGE_KEY_PROJECT, id);
  };
  const setDays = d => {
    setDaysState(d);
    storePreference(STORAGE_KEY_DAYS, String(d));
  };
  const value = useMemo(() => ({
    projectId,
    setProjectId,
    days,
    setDays
  }), [projectId, days]);
  return <ProjectContext.Provider value={value}>{children}</ProjectContext.Provider>;
}
export function useProject() {
  const ctx = useContext(ProjectContext);
  if (!ctx) throw new Error('useProject must be used within ProjectProvider');
  return ctx;
}