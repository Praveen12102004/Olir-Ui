export type OrganisationType = 'personal' | 'business';
export type OrganisationRole = 'owner' | 'admin' | 'member' | 'viewer';
export type OrganisationStatus = 'active' | 'suspended' | 'deleted';

export interface OrganisationSummary {
  id: string;
  name: string;
  slug: string;
  organisation_type: OrganisationType;
  status: OrganisationStatus;
  role: OrganisationRole;
  joined_at: string | null;
  created_at: string;
}

export interface OrganisationDetail extends OrganisationSummary {
  created_by: string;
  settings: Record<string, unknown>;
  updated_at: string;
}
