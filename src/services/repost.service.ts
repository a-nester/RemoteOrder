import { apiClient } from './api.client';
import { API_URL } from '../constants/api';
import { useAuthStore } from '../store/auth.store';

export interface RepostOptions {
  startDate?: string;
  endDate?: string;
  types?: string[];
  action?: 'REPOST' | 'POST' | 'UNPOST';
}

export const RepostService = {
  startReposting: async (options?: RepostOptions): Promise<{ message: string }> => {
    const response = await apiClient.post<{ message: string }>(
      '/service/repost-documents',
      options || {}
    );
    return response.data;
  },

  getLogsStreamUrl: (): string => {
    const token = useAuthStore.getState().token || '';
    return `${API_URL}/service/repost-documents/logs?token=${encodeURIComponent(token)}`;
  },
};
