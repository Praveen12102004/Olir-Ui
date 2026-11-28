import { API_ENDPOINTS } from '@/shared/constants/routes';
import { apiRequest } from '@/shared/services/apiClient';
import type { PaginatedResponse } from '@/shared/types/api';
import type { OrganisationDetail, OrganisationSummary } from '../types/organisation';

export const organisationService = {
  listOrganisations(): Promise<PaginatedResponse<OrganisationSummary>> {
    return apiRequest<PaginatedResponse<OrganisationSummary>>(API_ENDPOINTS.ORGANISATIONS, {
      method: 'GET',
    });
  },

  getOrganisation(organisationId: string): Promise<OrganisationDetail> {
    return apiRequest<OrganisationDetail>(
      `${API_ENDPOINTS.ORGANISATIONS}/${encodeURIComponent(organisationId)}`,
      { method: 'GET' },
    );
  },
};
