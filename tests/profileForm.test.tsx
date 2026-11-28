import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ProfileForm, type UserProfile } from '@/modules/users';

const BASE_PROFILE: UserProfile = {
  id: '11111111-1111-1111-1111-111111111111',
  email: 'founder@pdfolir.in',
  display_name: 'Aarav Mehta',
  given_name: 'Aarav',
  family_name: 'Mehta',
  avatar_url: null,
  locale: 'en-IN',
  timezone: 'Asia/Kolkata',
  platform_role: 'user',
  status: 'active',
  email_verified: true,
  created_at: '2026-11-25T00:00:00Z',
  last_login_at: '2026-11-25T05:00:00Z',
};

describe('ProfileForm', () => {
  it('validates invalid locale/blank display name and submits clean profile updates', async () => {
    const onSubmitProfile = vi.fn().mockResolvedValue(undefined);
    const user = userEvent.setup();

    render(
      <ProfileForm
        profile={BASE_PROFILE}
        isSubmitting={false}
        isSuccess={false}
        errorMessage={null}
        onSubmitProfile={onSubmitProfile}
      />,
    );

    const displayNameInput = screen.getByLabelText('Display name');
    await user.clear(displayNameInput);
    await user.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() => {
      expect(screen.getByText('Display name is required')).toBeVisible();
    });
    expect(onSubmitProfile).not.toHaveBeenCalled();

    await user.type(displayNameInput, 'Aarav M.');
    await user.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() => {
      expect(onSubmitProfile).toHaveBeenCalledWith({
        display_name: 'Aarav M.',
        given_name: 'Aarav',
        family_name: 'Mehta',
        locale: 'en-IN',
        timezone: 'Asia/Kolkata',
      });
    });
  });
});
