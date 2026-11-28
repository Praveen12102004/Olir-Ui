import { createContext, useContext } from 'react';
import type { ApiError } from '@/shared/services/apiClient';
import type { AuthMeResponse, PasswordLoginPayload } from '../types/auth';

export const authQueryKeys = {
  all: ['auth'] as const,
  me: () => [...authQueryKeys.all, 'me'] as const,
  sessions: () => [...authQueryKeys.all, 'sessions'] as const,
};

export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated' | 'error';

export interface AuthContextValue {
  status: AuthStatus;
  user: AuthMeResponse['user'] | null;
  organisations: AuthMeResponse['organisations'];
  session: AuthMeResponse['session'] | null;
  error: ApiError | null;
  isSessionExpired: boolean;
  clearSessionExpired: () => void;
  loginWithPassword: (payload: PasswordLoginPayload) => void;
  isLoggingInPassword: boolean;
  passwordLoginError: string | null;
  loginWithGoogle: (nextPath?: string) => void;
  isLoggingIn: boolean;
  loginError: string | null;
  logout: () => void;
  isLoggingOut: boolean;
  refetchSession: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider.');
  }
  return ctx;
}
