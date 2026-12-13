import { apiClient } from './api.client';
import { RouteSheet, RouteSheetFormData } from '../types/routeSheet';

export const RouteSheetService = {
  getAll: async (filter?: {
    startDate?: string;
    endDate?: string;
    status?: string;
    search?: string;
  }): Promise<RouteSheet[]> => {
    const response = await apiClient.get<RouteSheet[]>('/route-sheets', {
      params: filter,
    });
    return response.data;
  },

  getById: async (id: string): Promise<RouteSheet> => {
    const response = await apiClient.get<RouteSheet>(`/route-sheets/${id}`);
    return response.data;
  },

  create: async (data: RouteSheetFormData): Promise<RouteSheet> => {
    const response = await apiClient.post<RouteSheet>('/route-sheets', data);
    return response.data;
  },

  update: async (id: string, data: Partial<RouteSheetFormData>): Promise<RouteSheet> => {
    const response = await apiClient.put<RouteSheet>(`/route-sheets/${id}`, data);
    return response.data;
  },

  delete: async (id: string): Promise<void> => {
    await apiClient.delete(`/route-sheets/${id}`);
  },
};
