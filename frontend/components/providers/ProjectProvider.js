'use client';

import { createContext, useContext, useEffect, useMemo, useState } from 'react';
const ProjectContext = createContext(null);
const STORAGE_KEY_PROJECT = 'trail_dashboard_project';
const STORAGE_KEY_DAYS = 'trail_dashboard_days';
export function ProjectProvider({
  children
}) {
  const [projectId, setProjectIdState] = useState('demo-project');
  const [days, setDaysState] = useState(7);
  useEffect(() => {
    const storedProject = window.localStorage.getItem(STORAGE_KEY_PROJECT);
    const storedDays = window.localStorage.getItem(STORAGE_KEY_DAYS);
    if (storedProject) setProjectIdState(storedProject);
    if (storedDays) setDaysState(Number(storedDays));
  }, []);
  const setProjectId = id => {
    setProjectIdState(id);
    window.localStorage.setItem(STORAGE_KEY_PROJECT, id);
  };
  const setDays = d => {
    setDaysState(d);
    window.localStorage.setItem(STORAGE_KEY_DAYS, String(d));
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