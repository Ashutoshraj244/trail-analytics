'use client';

import { ThemeProvider } from './ThemeProvider';
import { QueryProvider } from './QueryProvider';
import { ProjectProvider } from './ProjectProvider';
export function Providers({
  children
}) {
  return <ThemeProvider>
      <QueryProvider>
        <ProjectProvider>{children}</ProjectProvider>
      </QueryProvider>
    </ThemeProvider>;
}