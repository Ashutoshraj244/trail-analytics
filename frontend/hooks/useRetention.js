'use client';

import { useQuery } from '@tanstack/react-query';
import { endpoints } from '@/services/api';
export function useRetention(projectId) {
  return useQuery({
    queryKey: ['retention', projectId],
    queryFn: () => endpoints.retention(projectId)
  });
}