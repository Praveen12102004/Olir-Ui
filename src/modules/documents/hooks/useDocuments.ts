import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { documentService } from '../services/documentService';
import type { DocumentDetail } from '../types/document';

export const documentQueryKeys = {
  all: ['documents'] as const,
  list: (organisationId: string, search: string) =>
    [...documentQueryKeys.all, 'list', organisationId, search] as const,
  detail: (organisationId: string, documentId: string) =>
    [...documentQueryKeys.all, 'detail', organisationId, documentId] as const,
};

export function useDocumentsQuery(organisationId: string | undefined, search = '') {
  return useQuery({
    queryKey: documentQueryKeys.list(organisationId ?? '', search),
    queryFn: () =>
      documentService.listDocuments({
        organisationId: organisationId ?? '',
        search,
        limit: 50,
        offset: 0,
      }),
    enabled: Boolean(organisationId),
  });
}

export function useDocumentDetailQuery(
  organisationId: string | undefined,
  documentId: string | undefined,
) {
  return useQuery({
    queryKey: documentQueryKeys.detail(organisationId ?? '', documentId ?? ''),
    queryFn: () => documentService.getDocumentDetail(organisationId ?? '', documentId ?? ''),
    enabled: Boolean(organisationId && documentId),
  });
}

export function useUploadDocumentMutation(organisationId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation<DocumentDetail, Error, File>({
    mutationFn: (file: File) => {
      if (!organisationId) {
        return Promise.reject(new Error('Active workspace is not loaded yet.'));
      }
      return documentService.uploadPdf(organisationId, file);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: documentQueryKeys.all });
    },
  });
}

export function useDeleteDocumentMutation(organisationId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (documentId: string) => {
      if (!organisationId) {
        return Promise.reject(new Error('Active workspace is not loaded yet.'));
      }
      return documentService.deleteDocument(organisationId, documentId);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: documentQueryKeys.all });
    },
  });
}
