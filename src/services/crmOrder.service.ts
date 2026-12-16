import { apiClient } from './api.client';
import { Order, OrderStatus } from '../models/Order';

export interface CrmOrderFilter {
  startDate?: string;
  endDate?: string;
  search?: string;
  includeDeleted?: boolean;
}

const mapOrder = (raw: any): Order => {
  let items: any[] = [];
  if (Array.isArray(raw.items)) {
    items = raw.items;
  } else if (typeof raw.items === 'string') {
    try {
      items = JSON.parse(raw.items);
    } catch {
      items = [];
    }
  }
  return {
    id: String(raw.id),
    date: raw.createdAt || raw.date || new Date().toISOString(),
    counterpartyId: String(raw.counterpartyId || raw.userId || ''),
    counterpartyName: raw.counterpartyName || 'Невідомий клієнт',
    amount: Number(raw.total ?? raw.amount ?? 0),
    currency: raw.currency || 'UAH',
    status: (raw.status || 'NEW') as OrderStatus,
    docNumber: raw.docNumber,
    comment: raw.comment,
    priceIncludesVat: raw.priceIncludesVat !== false,
    isDraft: 0,
    isDeleted: !!raw.isDeleted,
    createdAt: raw.createdAt ? new Date(raw.createdAt).getTime() : Date.now(),
    updatedAt: raw.updatedAt ? new Date(raw.updatedAt).getTime() : undefined,
    items: items.map((it: any, idx: number) => ({
      id: String(it.id || idx),
      orderId: String(raw.id),
      productId: String(it.productId || it.id || ''),
      productName: it.productName || it.name || 'Товар',
      quantity: Number(it.quantity ?? it.count ?? 0),
      price: Number(it.price ?? 0),
      unit: it.unit || 'шт',
      total: Number(it.total ?? (Number(it.quantity ?? it.count ?? 0) * Number(it.price ?? 0))),
    })),
  };
};

export const CrmOrderService = {
  getOrders: async (filter: CrmOrderFilter = {}): Promise<Order[]> => {
    const params: Record<string, string> = {};
    if (filter.startDate) params.startDate = filter.startDate;
    if (filter.endDate) params.endDate = filter.endDate;
    if (filter.search) params.search = filter.search;
    if (filter.includeDeleted) params.includeDeleted = 'true';
    const response = await apiClient.get('/admin/orders', { params });
    const data = Array.isArray(response.data) ? response.data : [];
    return data.map(mapOrder);
  },

  getOrder: async (id: string): Promise<Order> => {
    const response = await apiClient.get(`/admin/orders/${id}`);
    return mapOrder(response.data);
  },

  updateOrder: async (id: string, data: Partial<Order>): Promise<Order> => {
    const response = await apiClient.put(`/admin/orders/${id}`, data);
    return mapOrder(response.data);
  },

  deleteOrder: async (id: string): Promise<void> => {
    await apiClient.delete(`/admin/orders/${id}`);
  },

  hardDeleteOrder: async (id: string): Promise<void> => {
    await apiClient.delete(`/admin/orders/${id}/hard`);
  },
};
