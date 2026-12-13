import { apiClient } from './api.client';

export interface BuyerReturnItem {
  id?: string;
  buyerReturnId?: string;
  productId: string;
  quantity: number;
  price: number;
  total: number;
  sortOrder?: number;
  productName?: string;
  sku?: string;
}

export interface BuyerReturn {
  id: string;
  number: string;
  date: string;
  counterpartyId: string;
  warehouseId: string;
  comment?: string;
  status: 'DRAFT' | 'POSTED';
  totalAmount: number;
  profit: number;
  createdAt?: string;
  updatedAt?: string;
  createdBy?: string;
  counterpartyName?: string;
  warehouseName?: string;
  authorName?: string;
  items?: BuyerReturnItem[];
}

export const buyerReturnService = {
  getAll: async (filters?: { startDate?: string; endDate?: string }): Promise<BuyerReturn[]> => {
    const response = await apiClient.get<BuyerReturn[]>('/buyer-returns', {
      params: filters,
    });
    return response.data;
  },

  getById: async (id: string): Promise<BuyerReturn> => {
    const response = await apiClient.get<BuyerReturn>(`/buyer-returns/${id}`);
    return response.data;
  },

  create: async (data: any): Promise<{ id: string; message: string }> => {
    const response = await apiClient.post<{ id: string; message: string }>('/buyer-returns', data);
    return response.data;
  },

  update: async (id: string, data: any): Promise<BuyerReturn> => {
    const response = await apiClient.put<BuyerReturn>(`/buyer-returns/${id}`, data);
    return response.data;
  },

  postDocument: async (id: string): Promise<{ success: boolean; profit: number }> => {
    const response = await apiClient.post<{ success: boolean; profit: number }>(
      `/buyer-returns/${id}/post`,
      {}
    );
    return response.data;
  },

  unpostDocument: async (id: string): Promise<{ success: boolean }> => {
    const response = await apiClient.post<{ success: boolean }>(
      `/buyer-returns/${id}/unpost`,
      {}
    );
    return response.data;
  },

  delete: async (id: string): Promise<{ success: boolean }> => {
    const response = await apiClient.delete<{ success: boolean }>(`/buyer-returns/${id}`);
    return response.data;
  },
};
