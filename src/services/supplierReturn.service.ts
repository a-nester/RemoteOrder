import { apiClient } from './api.client';

export interface SupplierReturnItem {
  id?: string;
  supplierReturnId?: string;
  productId: string;
  quantity: number;
  price: number;
  total: number;
  sortOrder?: number;
  productName?: string;
  sku?: string;
}

export interface SupplierReturn {
  id: string;
  number: string;
  date: string;
  supplierId: string;
  warehouseId: string;
  comment?: string;
  status: 'DRAFT' | 'POSTED';
  totalAmount: number;
  createdAt?: string;
  updatedAt?: string;
  createdBy?: string;
  supplierName?: string;
  warehouseName?: string;
  authorName?: string;
  items?: SupplierReturnItem[];
}

export const supplierReturnService = {
  getAll: async (filters?: { startDate?: string; endDate?: string }): Promise<SupplierReturn[]> => {
    const response = await apiClient.get<SupplierReturn[]>('/supplier-returns', {
      params: filters,
    });
    return response.data;
  },

  getById: async (id: string): Promise<SupplierReturn> => {
    const response = await apiClient.get<SupplierReturn>(`/supplier-returns/${id}`);
    return response.data;
  },

  create: async (data: any): Promise<{ id: string; message: string }> => {
    const response = await apiClient.post<{ id: string; message: string }>(
      '/supplier-returns',
      data
    );
    return response.data;
  },

  update: async (id: string, data: any): Promise<SupplierReturn> => {
    const response = await apiClient.put<SupplierReturn>(`/supplier-returns/${id}`, data);
    return response.data;
  },

  postDocument: async (id: string): Promise<{ success: boolean }> => {
    const response = await apiClient.post<{ success: boolean }>(
      `/supplier-returns/${id}/post`,
      {}
    );
    return response.data;
  },

  unpostDocument: async (id: string): Promise<{ success: boolean }> => {
    const response = await apiClient.post<{ success: boolean }>(
      `/supplier-returns/${id}/unpost`,
      {}
    );
    return response.data;
  },

  delete: async (id: string): Promise<{ success: boolean }> => {
    const response = await apiClient.delete<{ success: boolean }>(`/supplier-returns/${id}`);
    return response.data;
  },
};
