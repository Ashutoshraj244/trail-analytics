'use client';

import { useQuery } from '@tanstack/react-query';
import { endpoints } from '@/services/api';
export function usePages(projectId, days) {
  return useQuery({
    queryKey: ['pages', projectId, days],
    queryFn: () => endpoints.pages(projectId, days)
  });
}