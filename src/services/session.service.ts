import { apiClient } from './api.client';

export interface UserSessionItem {
  id: string;
  userId: number;
  userEmail: string;
  userRole: string;
  ipAddress: string;
  userAgent: string;
  device: string;
  region: string;
  loginTime: string;
}

export interface UserSessionsResponse {
  sessions: UserSessionItem[];
  total: number;
  limit: number;
  offset: number;
}

export const SessionService = {
  getSessions: async (params?: {
    search?: string;
    role?: string;
    dateFrom?: string;
    dateTo?: string;
    limit?: number;
    offset?: number;
  }): Promise<UserSessionsResponse> => {
    const response = await apiClient.get<UserSessionsResponse>('/service/sessions', { params });
    return response.data;
  },
};
