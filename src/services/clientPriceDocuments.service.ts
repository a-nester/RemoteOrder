import { apiClient } from './api.client';
import {
  ClientPriceDocument,
  ClientPriceDocumentItem,
  PrepareClientPriceItemsResponse,
  ActiveClientDiscount,
} from '../types/clientPriceDocument';

export const ClientPriceDocumentsService = {
  fetchDocuments: async (filters?: {
    counterpartyId?: string;
    status?: string;
    search?: string;
  }): Promise<ClientPriceDocument[]> => {
    const response = await apiClient.get<ClientPriceDocument[]>('/client-price-documents', {
      params: filters,
    });
    return response.data;
  },

  fetchDocument: async (id: string): Promise<ClientPriceDocument> => {
    const response = await apiClient.get<ClientPriceDocument>(`/client-price-documents/${id}`);
    return response.data;
  },

  prepareItems: async (counterpartyId: string): Promise<PrepareClientPriceItemsResponse> => {
    const response = await apiClient.get<PrepareClientPriceItemsResponse>(
      '/client-price-documents/prepare-items',
      { params: { counterpartyId } }
    );
    return response.data;
  },

  createDocument: async (data: {
    counterpartyId: string;
    date?: string;
    comment?: string;
    roundingMethod?: 'UP' | 'DOWN';
    roundingValue?: number;
    items: ClientPriceDocumentItem[];
  }): Promise<ClientPriceDocument> => {
    const response = await apiClient.post<ClientPriceDocument>('/client-price-documents', data);
    return response.data;
  },

  updateDocument: async (
    id: string,
    data: {
      date?: string;
      comment?: string;
      roundingMethod?: 'UP' | 'DOWN';
      roundingValue?: number;
      items: ClientPriceDocumentItem[];
    }
  ): Promise<ClientPriceDocument> => {
    const response = await apiClient.put<ClientPriceDocument>(`/client-price-documents/${id}`, data);
    return response.data;
  },

  applyDocument: async (id: string): Promise<ClientPriceDocument> => {
    const response = await apiClient.post<ClientPriceDocument>(
      `/client-price-documents/${id}/apply`,
      {}
    );
    return response.data;
  },

  unpostDocument: async (id: string): Promise<ClientPriceDocument> => {
    const response = await apiClient.post<ClientPriceDocument>(
      `/client-price-documents/${id}/unpost`,
      {}
    );
    return response.data;
  },

  deleteDocument: async (id: string): Promise<void> => {
    await apiClient.delete(`/client-price-documents/${id}`);
  },

  copyDocument: async (id: string): Promise<ClientPriceDocument> => {
    const response = await apiClient.post<ClientPriceDocument>(
      `/client-price-documents/${id}/copy`,
      {}
    );
    return response.data;
  },

  fetchActiveDiscounts: async (counterpartyId: string): Promise<ActiveClientDiscount[]> => {
    const response = await apiClient.get<ActiveClientDiscount[]>(
      `/client-price-documents/discounts/${counterpartyId}`
    );
    return response.data;
  },
};
