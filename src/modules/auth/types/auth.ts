export interface AuthUserSummary {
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

export interface AuthSessionInfo {
  id: string;
  created_at: string;
  last_seen_at: string;
  expires_at: string;
  ip_address: string | null;
  user_agent: string | null;
  is_current: boolean;
}

export interface GoogleAuthInitResponse {
  authorization_url: string;
  expires_in: number;
}

export interface AuthOrganisationSummary {
  id: string;
  name: string;
  slug: string;
  organisation_type: 'personal' | 'business';
  status: 'active' | 'suspended' | 'deleted';
  role: 'owner' | 'admin' | 'member' | 'viewer';
  joined_at: string | null;
  created_at: string;
}

export interface AuthMeResponse {
  user: AuthUserSummary;
  organisations: AuthOrganisationSummary[];
  session: AuthSessionInfo;
  csrf_token: string;
}

export interface SessionListResponse {
  sessions: AuthSessionInfo[];
}

export interface PasswordLoginPayload {
  username: string;
  password: string;
  next_path?: string;
}
