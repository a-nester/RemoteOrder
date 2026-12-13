import { apiClient } from './api.client';

export interface CollectionItem {
  id: number;
  dayOfWeek: number;
  client_id: string;
  client_name: string;
  status: 'planned' | 'in_progress' | 'done';
  order_count?: number;
  product_count?: number;
  userId?: string;
}

export interface DaySummary {
  client_count: number;
  order_count: number;
  item_count: number;
}

class CollectionService {
  async getSchedule(userId?: string): Promise<CollectionItem[]> {
    const params: Record<string, string> = {};
    if (userId) params.userId = userId;
    const response = await apiClient.get<CollectionItem[]>('/collection-schedule', { params });
    return response.data;
  }

  async addScheduleItem(
    dayOfWeek: number,
    clientId: string,
    userId?: string
  ): Promise<CollectionItem> {
    const response = await apiClient.post<CollectionItem>('/collection-schedule', {
      dayOfWeek,
      clientId,
      userId,
    });
    return response.data;
  }

  async updateStatus(
    id: number,
    status: 'planned' | 'in_progress' | 'done'
  ): Promise<CollectionItem> {
    const response = await apiClient.patch<CollectionItem>(`/collection-schedule/${id}`, {
      status,
    });
    return response.data;
  }

  async updateDay(id: number, dayOfWeek: number): Promise<CollectionItem> {
    const response = await apiClient.patch<CollectionItem>(`/collection-schedule/${id}/day`, {
      dayOfWeek,
    });
    return response.data;
  }

  async deleteScheduleItem(id: number): Promise<void> {
    await apiClient.delete(`/collection-schedule/${id}`);
  }

  async getDaySummary(dayOfWeek: number, userId?: string): Promise<DaySummary> {
    const params: Record<string, any> = { dayOfWeek };
    if (userId) params.userId = userId;
    const response = await apiClient.get<DaySummary>('/collection-schedule/day-summary', {
      params,
    });
    return response.data;
  }
}

export const collectionService = new CollectionService();
