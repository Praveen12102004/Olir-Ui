import type { ReactNode } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/modules/auth';
import { LoadingScreen } from '@/shared/components/common';
import { ROUTES } from '@/shared/constants/routes';
import { sanitizeInternalPath } from '@/shared/utils/format';

export interface PublicOnlyRouteProps {
  children: ReactNode;
}

export function PublicOnlyRoute({ children }: PublicOnlyRouteProps) {
  const { status } = useAuth();
  const [searchParams] = useSearchParams();

  if (status === 'loading') {
    return <LoadingScreen message="Checking session..." />;
  }

  if (status === 'authenticated') {
    const nextPath = sanitizeInternalPath(searchParams.get('next'), ROUTES.DASHBOARD);
    return <Navigate to={nextPath} replace />;
  }

  return <>{children}</>;
}
