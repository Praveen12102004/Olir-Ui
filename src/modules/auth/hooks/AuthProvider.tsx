import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ApiError, setUnauthorizedListener } from '@/shared/services/apiClient';
import { sanitizeInternalPath } from '@/shared/utils/format';
import { authService } from '../services/authService';
import type { AuthMeResponse, PasswordLoginPayload } from '../types/auth';
import { AuthContext, authQueryKeys, type AuthContextValue, type AuthStatus } from './authContext';

export interface AuthProviderProps {
  children: ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
  const queryClient = useQueryClient();
  const [isSessionExpired, setIsSessionExpired] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [passwordLoginError, setPasswordLoginError] = useState<string | null>(null);

  const meQuery = useQuery<AuthMeResponse, ApiError>({
    queryKey: authQueryKeys.me(),
    queryFn: () => authService.fetchCurrentSession(),
    retry: false,
    staleTime: 60_000,
  });

  useEffect(() => {
    setUnauthorizedListener(() => {
      setIsSessionExpired(true);
      queryClient.removeQueries({ queryKey: authQueryKeys.all });
    });
    return () => {
      setUnauthorizedListener(null);
    };
  }, [queryClient]);

  const passwordLoginMutation = useMutation({
    mutationFn: (payload: PasswordLoginPayload) =>
      authService.loginWithPassword({
        ...payload,
        next_path: payload.next_path ? sanitizeInternalPath(payload.next_path) : undefined,
      }),
    onMutate: () => {
      setPasswordLoginError(null);
      setLoginError(null);
      setIsSessionExpired(false);
    },
    onSuccess: (data) => {
      queryClient.setQueryData(authQueryKeys.me(), data);
    },
    onError: (err: unknown) => {
      const message =
        err instanceof ApiError ? err.message : 'Unable to sign in right now. Please try again.';
      setPasswordLoginError(message);
    },
  });

  const loginMutation = useMutation({
    mutationFn: (nextPath?: string) =>
      authService.initiateGoogleLogin(nextPath ? sanitizeInternalPath(nextPath) : undefined),
    onMutate: () => {
      setLoginError(null);
      setPasswordLoginError(null);
      setIsSessionExpired(false);
    },
    onSuccess: (data) => {
      window.location.assign(data.authorization_url);
    },
    onError: (err: unknown) => {
      const message =
        err instanceof ApiError
          ? err.message
          : 'Unable to initiate Google sign-in right now. Please try again.';
      setLoginError(message);
    },
  });

  const logoutMutation = useMutation({
    mutationFn: () => authService.logout(),
    onSettled: () => {
      setIsSessionExpired(false);
      queryClient.removeQueries({ queryKey: authQueryKeys.all });
      void queryClient.invalidateQueries({ queryKey: authQueryKeys.me() });
    },
  });

  const clearSessionExpired = useCallback(() => {
    setIsSessionExpired(false);
  }, []);

  const loginWithPassword = useCallback(
    (payload: PasswordLoginPayload) => {
      passwordLoginMutation.mutate(payload);
    },
    [passwordLoginMutation],
  );

  const loginWithGoogle = useCallback(
    (nextPath?: string) => {
      loginMutation.mutate(nextPath);
    },
    [loginMutation],
  );

  const logout = useCallback(() => {
    logoutMutation.mutate();
  }, [logoutMutation]);

  const refetchSession = useCallback(async () => {
    await meQuery.refetch();
  }, [meQuery]);

  const status: AuthStatus = useMemo(() => {
    if (meQuery.isPending) {
      return 'loading';
    }
    if (meQuery.isError) {
      if (meQuery.error.status === 401) {
        return 'unauthenticated';
      }
      return 'error';
    }
    return 'authenticated';
  }, [meQuery.error, meQuery.isError, meQuery.isPending]);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user: meQuery.data?.user ?? null,
      organisations: meQuery.data?.organisations ?? [],
      session: meQuery.data?.session ?? null,
      error: meQuery.error ?? null,
      isSessionExpired,
      clearSessionExpired,
      loginWithPassword,
      isLoggingInPassword: passwordLoginMutation.isPending,
      passwordLoginError,
      loginWithGoogle,
      isLoggingIn: loginMutation.isPending,
      loginError,
      logout,
      isLoggingOut: logoutMutation.isPending,
      refetchSession,
    }),
    [
      clearSessionExpired,
      isSessionExpired,
      loginError,
      loginMutation.isPending,
      loginWithGoogle,
      loginWithPassword,
      logout,
      logoutMutation.isPending,
      meQuery.data,
      meQuery.error,
      passwordLoginError,
      passwordLoginMutation.isPending,
      refetchSession,
      status,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
