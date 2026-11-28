import { useQuery } from '@tanstack/react-query';
import type { ApiError } from '@/shared/services/apiClient';
import type { PaginatedResponse } from '@/shared/types/api';
import { organisationService } from '../services/organisationService';
import type { OrganisationSummary } from '../types/organisation';

export const organisationQueryKeys = {
  all: ['organisations'] as const,
  list: () => [...organisationQueryKeys.all, 'list'] as const,
};

export function useOrganisationsQuery() {
  return useQuery<PaginatedResponse<OrganisationSummary>, ApiError>({
    queryKey: organisationQueryKeys.list(),
    queryFn: () => organisationService.listOrganisations(),
  });
}
