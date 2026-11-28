export interface UserProfile {
  id: string;
  email: string;
  display_name: string;
  given_name: string | null;
  family_name: string | null;
  avatar_url: string | null;
  locale: string;
  timezone: string;
  platform_role: 'user' | 'admin';
  status: 'active' | 'suspended' | 'deleted';
  email_verified: boolean;
  created_at: string;
  last_login_at: string | null;
}

export interface UserProfileUpdatePayload {
  display_name: string;
  given_name: string | null;
  family_name: string | null;
  locale: string;
  timezone: string;
}
