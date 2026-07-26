'use client';

import { useQuery } from '@tanstack/react-query';
import { endpoints } from '@/services/api';
export function useOverview(projectId, days) {
  return useQuery({
    queryKey: ['overview', projectId, days],
    queryFn: () => endpoints.overview(projectId, days)
  });
}