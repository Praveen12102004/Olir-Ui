import { API_ENDPOINTS } from '@/shared/constants/routes';
import { apiRequest } from '@/shared/services/apiClient';
import type { UserProfile, UserProfileUpdatePayload } from '../types/user';

export const userService = {
  getMyProfile(): Promise<UserProfile> {
    return apiRequest<UserProfile>(API_ENDPOINTS.USERS_ME, { method: 'GET' });
  },

  updateMyProfile(payload: UserProfileUpdatePayload): Promise<UserProfile> {
    return apiRequest<UserProfile>(API_ENDPOINTS.USERS_ME, {
      method: 'PATCH',
      body: payload,
    });
  },
};
