'use client';

import { useQuery } from '@tanstack/react-query';
import { endpoints } from '@/services/api';
export function useUsers(projectId, page, limit, search) {
  return useQuery({
    queryKey: ['users', projectId, page, limit, search],
    queryFn: () => endpoints.users(projectId, page, limit, search),
    placeholderData: prev => prev
  });
}