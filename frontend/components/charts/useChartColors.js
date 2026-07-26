'use client';

import { useEffect, useState } from 'react';
import { useTheme } from 'next-themes';
function readVar(name, fallback) {
  if (typeof window === 'undefined') return fallback;
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v ? `rgb(${v})` : fallback;
}

// Reads the active theme's CSS custom properties so chart colors stay in
// sync with light/dark mode without hardcoding a second palette in JS.
export function useChartColors() {
  const {
    resolvedTheme
  } = useTheme();
  const [colors, setColors] = useState({
    amber: '#E8A33D',
    teal: '#3FD8C7',
    rose: '#E0607A',
    ink: '#E8EAF0',
    muted: '#8B92A6',
    border: '#242936',
    surface: '#14171F'
  });
  useEffect(() => {
    setColors({
      amber: readVar('--amber', '#E8A33D'),
      teal: readVar('--teal', '#3FD8C7'),
      rose: readVar('--rose', '#E0607A'),
      ink: readVar('--ink', '#E8EAF0'),
      muted: readVar('--muted', '#8B92A6'),
      border: readVar('--border', '#242936'),
      surface: readVar('--surface', '#14171F')
    });
  }, [resolvedTheme]);
  return colors;
}