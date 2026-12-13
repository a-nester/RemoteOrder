import { apiClient } from './api.client';
import { GoodsReceipt } from '../types/goodsReceipt';

export const GoodsReceiptService = {
  getAll: async (filters?: { startDate?: string; endDate?: string }): Promise<GoodsReceipt[]> => {
    const response = await apiClient.get<GoodsReceipt[]>('/goods-receipt', {
      params: filters,
    });
    return response.data;
  },

  getById: async (id: string): Promise<GoodsReceipt> => {
    const response = await apiClient.get<GoodsReceipt>(`/goods-receipt/${id}`);
    return response.data;
  },

  create: async (data: Partial<GoodsReceipt>): Promise<GoodsReceipt> => {
    const response = await apiClient.post<GoodsReceipt>('/goods-receipt', data);
    return response.data;
  },

  update: async (id: string, data: Partial<GoodsReceipt>): Promise<GoodsReceipt> => {
    const response = await apiClient.put<GoodsReceipt>(`/goods-receipt/${id}`, data);
    return response.data;
  },

  post: async (id: string): Promise<GoodsReceipt> => {
    const response = await apiClient.post<GoodsReceipt>(`/goods-receipt/${id}/post`, {});
    return response.data;
  },

  unpost: async (id: string): Promise<GoodsReceipt> => {
    const response = await apiClient.post<GoodsReceipt>(`/goods-receipt/${id}/unpost`, {});
    return response.data;
  },

  delete: async (id: string): Promise<{ success: boolean }> => {
    const response = await apiClient.delete<{ success: boolean }>(`/goods-receipt/${id}`);
    return response.data;
  },
};
