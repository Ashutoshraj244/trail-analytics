'use client';

import { useQuery } from '@tanstack/react-query';
import { endpoints } from '@/services/api';
export function useFunnel(projectId, steps, days) {
  return useQuery({
    queryKey: ['funnel', projectId, steps, days],
    queryFn: () => endpoints.funnel(projectId, steps, days),
    enabled: steps.length >= 2
  });
}