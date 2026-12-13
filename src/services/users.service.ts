import { apiClient } from './api.client';
import type { Role } from '../store/auth.store';

export interface UserPermissions {
  priceEditor?: {
    priceSettings?: boolean;
    priceTypes?: boolean;
  };
  reports?: {
    stockBalances?: boolean;
    inventory?: boolean;
    sales?: boolean;
    reconciliation?: boolean;
    cashflow?: boolean;
  };
  finance?: {
    transactions?: boolean;
    cashboxes?: boolean;
  };
  documents?: {
    orders?: boolean;
    realizations?: boolean;
    routeSheets?: boolean;
    goodsReceipts?: boolean;
    buyerReturns?: boolean;
    supplierReturns?: boolean;
    inventoryCount?: boolean;
    stockTransfers?: boolean;
  };
  canUnpostRealization?: boolean;
}

export interface User {
  id: string | number;
  email: string;
  role: Role;
  warehouseId?: string | null;
  visibleWarehouses?: string[];
  visibleTerritories?: string[];
  visiblePriceTypes?: string[];
  counterpartyId?: string | null;
  organizationId?: number | null;
  permissions?: UserPermissions;
}

export const UsersService = {
  getUsers: async (): Promise<User[]> => {
    const response = await apiClient.get<User[]>('/admin/users');
    return response.data;
  },

  createUser: async (data: Partial<User> & { password?: string }): Promise<User> => {
    const response = await apiClient.post<User>('/admin/users', data);
    return response.data;
  },

  updateUser: async (
    id: string | number,
    data: Partial<User> & { password?: string }
  ): Promise<User> => {
    const response = await apiClient.put<User>(`/admin/users/${id}`, data);
    return response.data;
  },

  deleteUser: async (id: string | number): Promise<void> => {
    await apiClient.delete(`/admin/users/${id}`);
  },
};
