'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { endpoints } from '@/services/api';
export function useInsights(projectId) {
  return useQuery({
    queryKey: ['insights', projectId],
    queryFn: () => endpoints.insights(projectId)
  });
}
export function useAnalyze(projectId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => endpoints.analyze(projectId),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ['insights', projectId]
      });
    }
  });
}