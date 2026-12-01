import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { AuthLayout } from '@/app/layouts/AuthLayout';
import { DashboardLayout } from '@/app/layouts/DashboardLayout';
import { PublicLayout } from '@/app/layouts/PublicLayout';
import { LoginPage } from '@/modules/auth';
import { DashboardPage } from '@/modules/dashboard';
import { DocumentLibraryPage } from '@/modules/documents';
import { ProcessingHistoryPage } from '@/modules/history';
import { PdfStudioPage } from '@/modules/studio';
import { ProfilePage } from '@/modules/users';
import { LoadingScreen } from '@/shared/components/common';
import { ROUTES } from '@/shared/constants/routes';
import { ProtectedRoute } from './ProtectedRoute';
import { PublicOnlyRoute } from './PublicOnlyRoute';
import { AdminRoute } from './AdminRoute';

const HomePage = lazy(() => import('@/modules/home').then((m) => ({ default: m.HomePage })));
const SponsorBookingPage = lazy(() =>
  import('@/modules/home').then((m) => ({ default: m.SponsorBookingPage })),
);
const AdminDashboardPage = lazy(() =>
  import('@/modules/admin').then((m) => ({ default: m.AdminDashboardPage })),
);
const PdfEditorPage = lazy(() =>
  import('@/modules/editor').then((m) => ({ default: m.PdfEditorPage })),
);
const PublicToolPage = lazy(() =>
  import('@/modules/tools').then((m) => ({ default: m.PublicToolPage })),
);
const ToolsCatalogPage = lazy(() =>
  import('@/modules/tools').then((m) => ({ default: m.ToolsCatalogPage })),
);
const ShareRedeemPage = lazy(() =>
  import('@/modules/shares').then((m) => ({ default: m.ShareRedeemPage })),
);
const VerifySignaturePage = lazy(() =>
  import('@/modules/tools').then((m) => ({ default: m.VerifySignaturePage })),
);
const MobileScannerPage = lazy(() =>
  import('@/modules/scanner').then((m) => ({ default: m.MobileScannerPage })),
);

export function AppRouter() {
  return (
    <BrowserRouter>
      <Suspense fallback={<LoadingScreen message="Loading PDFOLIR..." />}>
        <Routes>
          {/* Public Root & Free Tools (No login forced for client-side tools) */}
          <Route
            element={
              <PublicLayout>
                <Outlet />
              </PublicLayout>
            }
          >
            <Route path={ROUTES.HOME} element={<HomePage />} />
            <Route path={ROUTES.TOOL_PDF_EDITOR} element={<PdfEditorPage />} />
            <Route path={ROUTES.TOOL_ANNOTATOR} element={<PdfEditorPage />} />
            <Route path="/tool/:toolSlug" element={<PublicToolPage />} />
            <Route path={ROUTES.VERIFY_SIGNATURE} element={<VerifySignaturePage />} />
            <Route path={ROUTES.SHARE_REDEEM} element={<ShareRedeemPage />} />
            <Route path={ROUTES.MOBILE_SCAN} element={<MobileScannerPage />} />
            <Route path={ROUTES.SPONSOR} element={<SponsorBookingPage />} />
          </Route>

          <Route
            path={ROUTES.LOGIN}
            element={
              <PublicOnlyRoute>
                <AuthLayout>
                  <LoginPage />
                </AuthLayout>
              </PublicOnlyRoute>
            }
          />

          <Route
            element={
              <ProtectedRoute>
                <DashboardLayout>
                  <Outlet />
                </DashboardLayout>
              </ProtectedRoute>
            }
          >
            <Route path={ROUTES.DASHBOARD} element={<DashboardPage />} />
            <Route path={ROUTES.STUDIO} element={<PdfStudioPage />} />
            <Route path={ROUTES.LIBRARY} element={<DocumentLibraryPage />} />
            <Route path={ROUTES.TOOLS} element={<ToolsCatalogPage />} />
            <Route path={ROUTES.HISTORY} element={<ProcessingHistoryPage />} />
            <Route path={ROUTES.PROFILE} element={<ProfilePage />} />
            <Route
              path={ROUTES.ADMIN}
              element={
                <AdminRoute>
                  <AdminDashboardPage />
                </AdminRoute>
              }
            />
          </Route>

          <Route path="*" element={<Navigate to={ROUTES.HOME} replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
