'use client';

import { useQuery } from '@tanstack/react-query';
import { endpoints } from '@/services/api';
export function useHeatmap(projectId, page) {
  return useQuery({
    queryKey: ['heatmap', projectId, page],
    queryFn: () => endpoints.heatmap(projectId, page),
    enabled: !!page
  });
}