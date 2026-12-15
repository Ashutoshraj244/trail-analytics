'use client';

import { AccountProvider } from './AccountProvider';
import { LoginGate } from '@/components/layout/LoginGate';
import { ThemeProvider } from './ThemeProvider';
import { QueryProvider } from './QueryProvider';
import { ProjectProvider } from './ProjectProvider';
export function Providers({
  children
}) {
  return <ThemeProvider>
      <QueryProvider>
        <AccountProvider><ProjectProvider><LoginGate>{children}</LoginGate></ProjectProvider></AccountProvider>
      </QueryProvider>
    </ThemeProvider>;
}