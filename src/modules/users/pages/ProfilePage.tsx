import { useActiveSessionsQuery, useRevokeSessionMutation } from '@/modules/auth/hooks/useSessions';
import { EmptyState, PageHeader } from '@/shared/components/common';
import { Alert, Badge, Button, Card, Spinner } from '@/shared/components/ui';
import { formatUtcDate } from '@/shared/utils/format';
import { ProfileForm } from '../components/ProfileForm';
import { useUpdateUserProfileMutation, useUserProfileQuery } from '../hooks/useUserProfile';

export function ProfilePage() {
  const profileQuery = useUserProfileQuery();
  const updateProfileMutation = useUpdateUserProfileMutation();
  const sessionsQuery = useActiveSessionsQuery();
  const revokeSessionMutation = useRevokeSessionMutation();

  return (
    <section className="space-y-6">
      <PageHeader
        title="Profile & Security"
        description="Manage your PDF OLIR account information and active device sessions."
      />

      {profileQuery.isPending ? (
        <Card className="flex items-center justify-center p-10">
          <Spinner label="Loading profile..." />
        </Card>
      ) : profileQuery.isError ? (
        <Alert
          variant="danger"
          title="Unable to load profile"
          action={
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                void profileQuery.refetch();
              }}
            >
              Retry
            </Button>
          }
        >
          {profileQuery.error.message}
        </Alert>
      ) : (
        <ProfileForm
          profile={profileQuery.data}
          isSubmitting={updateProfileMutation.isPending}
          isSuccess={updateProfileMutation.isSuccess}
          errorMessage={updateProfileMutation.error?.message ?? null}
          onSubmitProfile={async (payload) => {
            await updateProfileMutation.mutateAsync(payload);
          }}
        />
      )}

      <Card className="p-6">
        <h2 className="text-base font-semibold text-[var(--color-text-primary)]">
          Active Sessions
        </h2>
        <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
          Devices currently signed into your account. Revoke any session you do not recognize.
        </p>

        <div className="mt-4">
          {sessionsQuery.isPending ? (
            <div className="flex justify-center py-6">
              <Spinner label="Loading sessions..." />
            </div>
          ) : sessionsQuery.isError ? (
            <Alert variant="danger" title="Could not load sessions">
              {sessionsQuery.error.message}
            </Alert>
          ) : sessionsQuery.data.sessions.length === 0 ? (
            <EmptyState
              title="No active sessions"
              description="No additional active sessions were found for your account."
            />
          ) : (
            <ul className="divide-y divide-[var(--color-border-default)]">
              {sessionsQuery.data.sessions.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-[var(--color-text-primary)]">
                        {item.user_agent ? item.user_agent.slice(0, 80) : 'Web Browser Session'}
                      </span>
                      {item.is_current ? <Badge variant="accent">Current device</Badge> : null}
                    </div>
                    <p className="text-xs text-[var(--color-text-muted)]">
                      IP: {item.ip_address ?? 'Unavailable'} · Last seen{' '}
                      {formatUtcDate(item.last_seen_at)} · Expires {formatUtcDate(item.expires_at)}
                    </p>
                  </div>

                  {!item.is_current ? (
                    <Button
                      size="sm"
                      variant="danger"
                      isLoading={
                        revokeSessionMutation.isPending &&
                        revokeSessionMutation.variables === item.id
                      }
                      onClick={() => {
                        void revokeSessionMutation.mutateAsync(item.id);
                      }}
                    >
                      Revoke
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </div>
      </Card>
    </section>
  );
}
