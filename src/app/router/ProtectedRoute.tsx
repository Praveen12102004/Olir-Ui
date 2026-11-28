import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/modules/auth';
import { LoadingScreen } from '@/shared/components/common';
import { Alert, Button } from '@/shared/components/ui';
import { ROUTES } from '@/shared/constants/routes';

export interface ProtectedRouteProps {
  children: ReactNode;
}

export function ProtectedRoute({ children }: ProtectedRouteProps) {
  const { status, error, refetchSession } = useAuth();
  const location = useLocation();

  if (status === 'loading') {
    return <LoadingScreen message="Verifying your session..." />;
  }

  if (status === 'error') {
    return (
      <main className="mx-auto flex min-h-screen max-w-md items-center justify-center px-4">
        <Alert
          variant="danger"
          title="Unable to verify session"
          action={
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                void refetchSession();
              }}
            >
              Retry
            </Button>
          }
        >
          {error?.message ?? 'Could not reach the authentication service.'}
        </Alert>
      </main>
    );
  }

  if (status === 'unauthenticated') {
    const returnTo = `${location.pathname}${location.search}`;
    const target = `${ROUTES.LOGIN}?next=${encodeURIComponent(returnTo)}`;
    return <Navigate to={target} replace />;
  }

  return <>{children}</>;
}
