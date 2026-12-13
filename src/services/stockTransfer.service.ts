import { apiClient } from './api.client';

export interface StockTransferItem {
  id?: string;
  productId: string;
  productName?: string;
  productCode?: string;
  unit?: string;
  quantity: number;
  availableQty?: number;
  price: number;
  total?: number;
  weight?: number;
}

export interface StockTransferDocument {
  id?: string;
  number?: string;
  date: string;
  fromWarehouseId: string;
  fromWarehouseName?: string;
  toWarehouseId: string;
  toWarehouseName?: string;
  status: 'DRAFT' | 'POSTED' | 'CANCELLED';
  comment?: string;
  totalAmount?: number;
  creatorName?: string;
  posterName?: string;
  items?: StockTransferItem[];
}

export const StockTransferService = {
  getAll: async (filters?: {
    fromWarehouseId?: string;
    toWarehouseId?: string;
    status?: string;
    dateFrom?: string;
    dateTo?: string;
  }): Promise<StockTransferDocument[]> => {
    const params: Record<string, string> = {};
    if (filters?.fromWarehouseId) params.fromWarehouseId = filters.fromWarehouseId;
    if (filters?.toWarehouseId) params.toWarehouseId = filters.toWarehouseId;
    if (filters?.status) params.status = filters.status;
    if (filters?.dateFrom) params.dateFrom = filters.dateFrom;
    if (filters?.dateTo) params.dateTo = filters.dateTo;
    const response = await apiClient.get<StockTransferDocument[]>('/stock-transfers', { params });
    return response.data;
  },

  getStockFill: async (warehouseId: string): Promise<StockTransferItem[]> => {
    const response = await apiClient.get<StockTransferItem[]>(
      `/stock-transfers/stock-fill/${warehouseId}`
    );
    return response.data;
  },

  getById: async (id: string): Promise<StockTransferDocument> => {
    const response = await apiClient.get<StockTransferDocument>(`/stock-transfers/${id}`);
    return response.data;
  },

  create: async (data: Partial<StockTransferDocument>): Promise<StockTransferDocument> => {
    const response = await apiClient.post<StockTransferDocument>('/stock-transfers', data);
    return response.data;
  },

  update: async (
    id: string,
    data: Partial<StockTransferDocument>
  ): Promise<{ success: boolean; message: string }> => {
    const response = await apiClient.put<{ success: boolean; message: string }>(
      `/stock-transfers/${id}`,
      data
    );
    return response.data;
  },

  postDocument: async (id: string): Promise<{ success: boolean; message: string }> => {
    const response = await apiClient.post<{ success: boolean; message: string }>(
      `/stock-transfers/${id}/post`,
      {}
    );
    return response.data;
  },

  deleteDocument: async (id: string): Promise<{ success: boolean; message: string }> => {
    const response = await apiClient.delete<{ success: boolean; message: string }>(
      `/stock-transfers/${id}`
    );
    return response.data;
  },
};
