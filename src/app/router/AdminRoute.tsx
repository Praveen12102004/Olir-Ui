import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '@/modules/auth';
import { LoadingScreen } from '@/shared/components/common';
import { ROUTES } from '@/shared/constants/routes';

export function AdminRoute({ children }: { children: ReactNode }) {
  const { user, status } = useAuth();
  if (status === 'loading') {
    return <LoadingScreen message="Verifying administrator privileges..." />;
  }
  if (!user || user.platform_role !== 'admin') {
    return <Navigate to={ROUTES.DASHBOARD} replace />;
  }
  return <>{children}</>;
}
