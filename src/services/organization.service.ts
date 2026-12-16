import { apiClient } from './api.client';
import { useAuthStore } from '../store/auth.store';
import { Organization } from '../types/organization';
import { Warehouse } from '../types/warehouse';
import {
  normalizeAllowedCategories,
  setCachedAllowedCategories,
  loadCachedAllowedCategories,
  getActiveOrgIdSync,
  setActiveOrgIdSync,
} from '../utils/categories.utils';

function normalizeOrg(org: Organization): Organization {
  if (!org) return org;
  return {
    ...org,
    categories: normalizeAllowedCategories(org.categories) ?? undefined,
  };
}

export const OrganizationService = {
  getOrganization: async (): Promise<Organization> => {
    const response = await apiClient.get<Organization>('/organization');
    const org = normalizeOrg(response.data);
    if (org?.id) {
      setActiveOrgIdSync(org.id);
    }
    const normalized = normalizeAllowedCategories(response.data?.categories);
    await setCachedAllowedCategories(normalized);
    return org;
  },

  getAllowedCategories: async (): Promise<string[] | null> => {
    try {
      const response = await apiClient.get<Organization>('/organization');
      if (response.data?.id) {
        setActiveOrgIdSync(response.data.id);
      }
      const normalized = normalizeAllowedCategories(response.data?.categories);
      await setCachedAllowedCategories(normalized);
      return normalized;
    } catch {
      const cached = await loadCachedAllowedCategories();
      return cached !== undefined ? cached : null;
    }
  },

  getAllOrganizations: async (): Promise<Organization[]> => {
    const response = await apiClient.get<Organization[]>('/organization/all');
    return (response.data || []).map(normalizeOrg);
  },

  createOrganization: async (data: Partial<Organization>): Promise<Organization> => {
    const response = await apiClient.post<Organization>('/organization', data);
    return normalizeOrg(response.data);
  },

  updateOrganization: async (data: Partial<Organization>): Promise<Organization> => {
    const response = await apiClient.put<Organization>('/organization', data);
    const updated = normalizeOrg(response.data);
    const activeId = getActiveOrgIdSync();
    if (
      data.categories !== undefined &&
      (updated?.isDefault || !activeId || updated?.id === activeId)
    ) {
      if (updated?.id) setActiveOrgIdSync(updated.id);
      await setCachedAllowedCategories(normalizeAllowedCategories(response.data?.categories));
    }
    return updated;
  },

  setDefaultOrganization: async (id: string): Promise<Organization[]> => {
    const response = await apiClient.put<Organization[]>(`/organization/set-default/${id}`, {});
    const list = (response.data || []).map(normalizeOrg);
    const newDefault = list.find((o) => o.id === id) || list.find((o) => o.isDefault);
    if (newDefault) {
      setActiveOrgIdSync(newDefault.id);
      await setCachedAllowedCategories(normalizeAllowedCategories(newDefault.categories));
    }
    return list;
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
