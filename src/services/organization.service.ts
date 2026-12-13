import { apiClient } from './api.client';
import { useAuthStore } from '../store/auth.store';
import { Organization } from '../types/organization';
import { Warehouse } from '../types/warehouse';

export const OrganizationService = {
  getOrganization: async (): Promise<Organization> => {
    const response = await apiClient.get<Organization>('/organization');
    return response.data;
  },

  getAllOrganizations: async (): Promise<Organization[]> => {
    const response = await apiClient.get<Organization[]>('/organization/all');
    return response.data;
  },

  createOrganization: async (data: Partial<Organization>): Promise<Organization> => {
    const response = await apiClient.post<Organization>('/organization', data);
    return response.data;
  },

  updateOrganization: async (data: Partial<Organization>): Promise<Organization> => {
    const response = await apiClient.put<Organization>('/organization', data);
    return response.data;
  },

  setDefaultOrganization: async (id: string): Promise<Organization[]> => {
    const response = await apiClient.put<Organization[]>(`/organization/set-default/${id}`, {});
    return response.data;
  },

  getWarehouses: async (): Promise<Warehouse[]> => {
    const response = await apiClient.get<Warehouse[]>('/organization/warehouses');
    const warehouses = response.data || [];
    const user = useAuthStore.getState().user;
    if (user?.role === 'manager') {
      const allowed = new Set<string>();
      if (user.warehouseId) allowed.add(String(user.warehouseId));
      if (Array.isArray(user.visibleWarehouses)) {
        user.visibleWarehouses.forEach((w) => allowed.add(String(w)));
      }
      if (allowed.size > 0) {
        return warehouses.filter((w) => allowed.has(String(w.id)));
      }
    }
    return warehouses;
  },

  createWarehouse: async (data: Partial<Warehouse>): Promise<Warehouse> => {
    const response = await apiClient.post<Warehouse>('/organization/warehouses', data);
    return response.data;
  },

  updateWarehouse: async (id: string, data: Partial<Warehouse>): Promise<Warehouse> => {
    const response = await apiClient.put<Warehouse>(`/organization/warehouses/${id}`, data);
    return response.data;
  },

  deleteWarehouse: async (id: string): Promise<void> => {
    await apiClient.put(`/organization/warehouses/${id}/delete`, {});
  },
};
