import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { Alert, Button, Card, Input } from '@/shared/components/ui';
import { profileFormSchema, type ProfileFormValues } from '../schemas/profileSchema';
import type { UserProfile, UserProfileUpdatePayload } from '../types/user';

export interface ProfileFormProps {
  profile: UserProfile;
  isSubmitting: boolean;
  isSuccess: boolean;
  errorMessage: string | null;
  onSubmitProfile: (payload: UserProfileUpdatePayload) => Promise<void>;
}

export function ProfileForm({
  profile,
  isSubmitting,
  isSuccess,
  errorMessage,
  onSubmitProfile,
}: ProfileFormProps) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = useForm<ProfileFormValues>({
    resolver: zodResolver(profileFormSchema),
    defaultValues: {
      display_name: profile.display_name,
      given_name: profile.given_name ?? '',
      family_name: profile.family_name ?? '',
      locale: profile.locale,
      timezone: profile.timezone,
    },
  });

  useEffect(() => {
    reset({
      display_name: profile.display_name,
      given_name: profile.given_name ?? '',
      family_name: profile.family_name ?? '',
      locale: profile.locale,
      timezone: profile.timezone,
    });
  }, [profile, reset]);

  const handleFormSubmit = (values: ProfileFormValues) => {
    void onSubmitProfile({
      display_name: values.display_name,
      given_name: values.given_name ? values.given_name : null,
      family_name: values.family_name ? values.family_name : null,
      locale: values.locale,
      timezone: values.timezone,
    });
  };

  return (
    <Card className="p-6">
      <h2 className="text-base font-semibold text-[var(--color-text-primary)]">Profile Details</h2>
      <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
        Manage how your name and regional defaults appear across workspaces.
      </p>

      <form
        noValidate
        onSubmit={(event) => {
          void handleSubmit(handleFormSubmit)(event);
        }}
        className="mt-5 space-y-4"
      >
        {isSuccess ? (
          <Alert variant="success" title="Profile saved">
            Your profile changes have been updated.
          </Alert>
        ) : null}

        {errorMessage ? (
          <Alert variant="danger" title="Update failed">
            {errorMessage}
          </Alert>
        ) : null}

        <Input
          label="Email address"
          value={profile.email}
          disabled
          helperText="Verified via Google OpenID Connect"
        />

        <Input
          label="Display name"
          error={errors.display_name?.message}
          {...register('display_name')}
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Given name"
            error={errors.given_name?.message}
            {...register('given_name')}
          />
          <Input
            label="Family name"
            error={errors.family_name?.message}
            {...register('family_name')}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Locale"
            placeholder="en-IN"
            error={errors.locale?.message}
            helperText="BCP-47 locale tag (e.g. en-IN, en-US)"
            {...register('locale')}
          />
          <Input
            label="Timezone"
            placeholder="Asia/Kolkata"
            error={errors.timezone?.message}
            helperText="IANA timezone (e.g. Asia/Kolkata, UTC)"
            {...register('timezone')}
          />
        </div>

        <div className="flex justify-end pt-2">
          <Button type="submit" isLoading={isSubmitting} disabled={!isDirty}>
            Save changes
          </Button>
        </div>
      </form>
    </Card>
  );
}
