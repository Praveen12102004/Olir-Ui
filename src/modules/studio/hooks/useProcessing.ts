import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { processingService } from '../services/processingService';

export const processingQueryKeys = {
  all: ['processing'] as const,
  capabilities: () => [...processingQueryKeys.all, 'capabilities'] as const,
  jobs: (organisationId: string, status: string) =>
    [...processingQueryKeys.all, 'jobs', organisationId, status] as const,
  jobDetail: (organisationId: string, jobId: string) =>
    [...processingQueryKeys.all, 'job', organisationId, jobId] as const,
};

export function useCapabilitiesQuery() {
  return useQuery({
    queryKey: processingQueryKeys.capabilities(),
    queryFn: () => processingService.listCapabilities(),
    staleTime: 300_000,
  });
}

export function useProcessingJobsQuery(organisationId: string | undefined, statusFilter = '') {
  return useQuery({
    queryKey: processingQueryKeys.jobs(organisationId ?? '', statusFilter),
    queryFn: () =>
      processingService.listJobs({
        organisationId: organisationId ?? '',
        status: statusFilter || undefined,
        limit: 50,
        offset: 0,
      }),
    enabled: Boolean(organisationId),
  });
}

export function useProcessingJobDetailQuery(
  organisationId: string | undefined,
  jobId: string | null,
) {
  return useQuery({
    queryKey: processingQueryKeys.jobDetail(organisationId ?? '', jobId ?? ''),
    queryFn: () => processingService.getJobDetail(organisationId ?? '', jobId ?? ''),
    enabled: Boolean(organisationId && jobId),
  });
}

export function useCancelJobMutation(organisationId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (jobId: string) => {
      if (!organisationId) {
        return Promise.reject(new Error('Workspace unavailable.'));
      }
      return processingService.cancelJob(organisationId, jobId);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: processingQueryKeys.all });
    },
  });
}

export function useInvalidateJobsMutation() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: processingQueryKeys.all });
  };
}
