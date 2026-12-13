import { apiClient } from './api.client';

export interface InventoryCountItem {
  id?: string;
  productId: string;
  productName?: string;
  productCode?: string;
  unit?: string;
  accountingQty: number;
  actualQty: number;
  differenceQty?: number;
  price: number;
  accountingTotal?: number;
  actualTotal?: number;
  differenceTotal?: number;
}

export interface InventoryCountDocument {
  id?: string;
  number?: string;
  date: string;
  warehouseId: string;
  warehouseName?: string;
  status: 'DRAFT' | 'SAVED' | 'POSTED' | 'CANCELLED';
  comment?: string;
  totalAccountingAmount?: number;
  totalActualAmount?: number;
  totalSurplusAmount?: number;
  totalShortageAmount?: number;
  creatorName?: string;
  posterName?: string;
  items?: InventoryCountItem[];
}

export const InventoryCountService = {
  getAll: async (filters?: {
    warehouseId?: string;
    status?: string;
    dateFrom?: string;
    dateTo?: string;
  }): Promise<InventoryCountDocument[]> => {
    const params: Record<string, string> = {};
    if (filters?.warehouseId) params.warehouseId = filters.warehouseId;
    if (filters?.status) params.status = filters.status;
    if (filters?.dateFrom) params.dateFrom = filters.dateFrom;
    if (filters?.dateTo) params.dateTo = filters.dateTo;
    const response = await apiClient.get<InventoryCountDocument[]>('/inventory-count', { params });
    return response.data;
  },

  getStockFill: async (warehouseId: string): Promise<InventoryCountItem[]> => {
    const response = await apiClient.get<InventoryCountItem[]>(
      `/inventory-count/stock-fill/${warehouseId}`
    );
    return response.data;
  },

  getById: async (id: string): Promise<InventoryCountDocument> => {
    const response = await apiClient.get<InventoryCountDocument>(`/inventory-count/${id}`);
    return response.data;
  },

  create: async (data: Partial<InventoryCountDocument>): Promise<InventoryCountDocument> => {
    const response = await apiClient.post<InventoryCountDocument>('/inventory-count', data);
    return response.data;
  },

  update: async (
    id: string,
    data: Partial<InventoryCountDocument>
  ): Promise<{ success: boolean; message: string }> => {
    const response = await apiClient.put<{ success: boolean; message: string }>(
      `/inventory-count/${id}`,
      data
    );
    return response.data;
  },

  postDocument: async (id: string): Promise<{ success: boolean; message: string }> => {
    const response = await apiClient.post<{ success: boolean; message: string }>(
      `/inventory-count/${id}/post`,
      {}
    );
    return response.data;
  },

  unpostDocument: async (id: string): Promise<{ success: boolean; message: string }> => {
    const response = await apiClient.post<{ success: boolean; message: string }>(
      `/inventory-count/${id}/unpost`,
      {}
    );
    return response.data;
  },

  deleteDocument: async (id: string): Promise<{ success: boolean; message: string }> => {
    const response = await apiClient.delete<{ success: boolean; message: string }>(
      `/inventory-count/${id}`
    );
    return response.data;
  },
};
