import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { authQueryKeys } from '@/modules/auth';
import type { ApiError } from '@/shared/services/apiClient';
import { userService } from '../services/userService';
import type { UserProfile, UserProfileUpdatePayload } from '../types/user';

export const userQueryKeys = {
  profile: () => ['users', 'me'] as const,
};

export function useUserProfileQuery() {
  return useQuery<UserProfile, ApiError>({
    queryKey: userQueryKeys.profile(),
    queryFn: () => userService.getMyProfile(),
  });
}

export function useUpdateUserProfileMutation() {
  const queryClient = useQueryClient();
  return useMutation<UserProfile, ApiError, UserProfileUpdatePayload>({
    mutationFn: (payload) => userService.updateMyProfile(payload),
    onSuccess: (updated) => {
      queryClient.setQueryData(userQueryKeys.profile(), updated);
      void queryClient.invalidateQueries({ queryKey: authQueryKeys.me() });
    },
  });
}
