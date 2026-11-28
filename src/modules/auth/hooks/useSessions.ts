import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { authQueryKeys } from '@/modules/auth';
import type { ApiError } from '@/shared/services/apiClient';
import { authService } from '@/modules/auth/services/authService';

export function useActiveSessionsQuery() {
  return useQuery({
    queryKey: authQueryKeys.sessions(),
    queryFn: () => authService.listActiveSessions(),
  });
}

export function useRevokeSessionMutation() {
  const queryClient = useQueryClient();
  return useMutation<unknown, ApiError, string>({
    mutationFn: (sessionId: string) => authService.revokeSession(sessionId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: authQueryKeys.sessions() });
    },
  });
}
