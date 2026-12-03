'use client';

import { useQuery } from '@tanstack/react-query';
import { endpoints } from '@/services/api';
export function useSessions(projectId, page, limit, sort, search, device, browser) {
  return useQuery({
    queryKey: ['sessions', projectId, page, limit, sort, search, device, browser],
    queryFn: () => endpoints.sessions(projectId, page, limit, sort, search, device, browser),
    placeholderData: prev => prev
  });
}
export function useSessionDetail(projectId, sessionId) {
  return useQuery({
    queryKey: ['session', projectId, sessionId],
    queryFn: () => endpoints.sessionDetail(projectId, sessionId),
    enabled: !!sessionId
  });
}