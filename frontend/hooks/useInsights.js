'use client';

import { useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { endpoints } from '@/services/api';

export function useInsights(projectId) {
  return useQuery({ queryKey: ['insights', projectId], queryFn: () => endpoints.insights(projectId) });
}

export const jobActive = job => ['queued', 'running'].includes(job?.status);

export function useInsightJob(projectId) {
  const client = useQueryClient();
  const job = useQuery({
    queryKey: ['insight-job', projectId],
    queryFn: () => endpoints.insightJob(projectId),
    refetchInterval: query => jobActive(query.state.data) ? 2500 : false
  });
  const { id, status } = job.data ?? {};
  useEffect(() => {
    if (id && status === 'completed') void client.invalidateQueries({ queryKey: ['insights', projectId] });
  }, [client, projectId, id, status]);
  return job;
}

export function useAnalyze(projectId) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => endpoints.analyze(projectId),
    onSuccess: async job => {
      const key = ['insight-job', projectId];
      await client.cancelQueries({ queryKey: key });
      client.setQueryData(key, job);
    },
    onError: () => { void client.invalidateQueries({ queryKey: ['insight-job', projectId] }); }
  });
}
