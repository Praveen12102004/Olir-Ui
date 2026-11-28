import { API_ENDPOINTS } from '@/shared/constants/routes';
import { apiRequest, setMemoryCsrfToken } from '@/shared/services/apiClient';
import type { MessageResponse } from '@/shared/types/api';
import type {
  AuthMeResponse,
  GoogleAuthInitResponse,
  PasswordLoginPayload,
  SessionListResponse,
} from '../types/auth';

export const authService = {
  async loginWithPassword(payload: PasswordLoginPayload): Promise<AuthMeResponse> {
    const me = await apiRequest<AuthMeResponse>(API_ENDPOINTS.AUTH_LOGIN, {
      method: 'POST',
      body: payload,
      suppressUnauthorizedEvent: true,
    });
    setMemoryCsrfToken(me.csrf_token);
    return me;
  },

  initiateGoogleLogin(nextPath?: string): Promise<GoogleAuthInitResponse> {
    return apiRequest<GoogleAuthInitResponse>(API_ENDPOINTS.AUTH_GOOGLE_INIT, {
      method: 'POST',
      body: nextPath ? { next_path: nextPath } : undefined,
      suppressUnauthorizedEvent: true,
    });
  },

  async fetchCurrentSession(): Promise<AuthMeResponse> {
    const me = await apiRequest<AuthMeResponse>(API_ENDPOINTS.AUTH_ME, {
      method: 'GET',
      suppressUnauthorizedEvent: true,
    });
    setMemoryCsrfToken(me.csrf_token);
    return me;
  },

  async logout(): Promise<MessageResponse> {
    try {
      return await apiRequest<MessageResponse>(API_ENDPOINTS.AUTH_LOGOUT, {
        method: 'POST',
      });
    } finally {
      setMemoryCsrfToken(null);
    }
  },

  listActiveSessions(): Promise<SessionListResponse> {
    return apiRequest<SessionListResponse>(API_ENDPOINTS.AUTH_SESSIONS, {
      method: 'GET',
    });
  },

  revokeSession(sessionId: string): Promise<MessageResponse> {
    return apiRequest<MessageResponse>(
      `${API_ENDPOINTS.AUTH_SESSIONS}/${encodeURIComponent(sessionId)}`,
      {
        method: 'DELETE',
      },
    );
  },
};
