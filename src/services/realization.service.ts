import { apiClient } from './api.client';
import {
  Realization,
  OfficialDocsMetadata,
  TtnPresetsResponse,
} from '../types/realization';

export const RealizationService = {
  getAll: async (filter?: {
    includeDeleted?: boolean;
    dateFrom?: string;
    dateTo?: string;
  }): Promise<Realization[]> => {
    const params: Record<string, string> = {};
    if (filter?.includeDeleted) params.includeDeleted = 'true';
    if (filter?.dateFrom) params.dateFrom = filter.dateFrom;
    if (filter?.dateTo) params.dateTo = filter.dateTo;
    const response = await apiClient.get<Realization[]>('/realizations', { params });
    return response.data;
  },

  getById: async (id: string): Promise<Realization> => {
    const response = await apiClient.get<Realization>(`/realizations/${id}`);
    return response.data;
  },

  createFromOrder: async (orderId: string): Promise<Realization> => {
    const response = await apiClient.post<Realization>(`/realizations/from-order/${orderId}`, {});
    return response.data;
  },

  create: async (data: Partial<Realization>): Promise<{ id: string; message: string }> => {
    const response = await apiClient.post<{ id: string; message: string }>('/realizations', data);
    return response.data;
  },

  update: async (id: string, data: Partial<Realization>): Promise<Realization> => {
    const response = await apiClient.put<Realization>(`/realizations/${id}`, data);
    return response.data;
  },

  postRealization: async (id: string): Promise<{ success: boolean; profit: number }> => {
    const response = await apiClient.post<{ success: boolean; profit: number }>(
      `/realizations/${id}/post`,
      {}
    );
    return response.data;
  },

  bulkPostRealizations: async (ids: string[]): Promise<{
    totalRequested: number;
    posted: Array<{ id: string; number: string; counterpartyName: string; profit: number }>;
    skipped: Array<{ id: string; number: string; counterpartyName: string; reason: string }>;
    failed: Array<{ id: string; number: string; counterpartyName: string; error: string; code?: string; details?: any }>;
  }> => {
    const response = await apiClient.post('/realizations/bulk-post', { ids });
    return response.data;
  },

  unpostRealization: async (id: string): Promise<{ success: boolean }> => {
    const response = await apiClient.post<{ success: boolean }>(
      `/realizations/${id}/unpost`,
      {}
    );
    return response.data;
  },

  deleteRealization: async (id: string): Promise<void> => {
    await apiClient.delete(`/realizations/${id}`);
  },

  getTtnPresets: async (): Promise<TtnPresetsResponse> => {
    const response = await apiClient.get<TtnPresetsResponse>('/realizations/ttn-presets');
    return response.data;
  },

  saveOfficialDocs: async (
    id: string,
    data: OfficialDocsMetadata
  ): Promise<OfficialDocsMetadata & { id: string }> => {
    const response = await apiClient.patch<OfficialDocsMetadata & { id: string }>(
      `/realizations/${id}/official-docs`,
      data
    );
    return response.data;
  },
};
