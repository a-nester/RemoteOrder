import { apiClient } from './api.client';
import {
  ClientPriceDocument,
  ClientPriceDocumentItem,
  PrepareClientPriceItemsResponse,
  ActiveClientDiscount,
} from '../types/clientPriceDocument';
import * as ClientDiscountsDb from '../db/clientDiscountsDb';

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
    if (!counterpartyId) return [];
    try {
      const response = await apiClient.get<ActiveClientDiscount[]>(
        `/client-price-documents/discounts/${counterpartyId}`
      );
      const list = Array.isArray(response.data) ? response.data : [];
      try {
        ClientDiscountsDb.replaceDiscountsForCounterparty(counterpartyId, list);
      } catch {}
      return list;
    } catch (error) {
      // Offline fallback: return cached SQLite discounts for this client
      return ClientDiscountsDb.getDiscountsForCounterparty(counterpartyId);
    }
  },

  getCachedDiscountsMap: (counterpartyId: string): Record<string, ActiveClientDiscount> => {
    return ClientDiscountsDb.getDiscountsMapForCounterparty(counterpartyId);
  },

  /**
   * Pre-syncs individual client discounts for every counterparty that has an APPLIED price document
   * so offline orders compute the exact client-specific discounted prices.
   */
  syncAllActiveDiscounts: async (): Promise<void> => {
    try {
      const response = await apiClient.get<ClientPriceDocument[]>('/client-price-documents', {
        params: { status: 'APPLIED' },
      });
      const docs = Array.isArray(response.data) ? response.data : [];
      const uniqueCpIds = Array.from(
        new Set(docs.map((d) => String(d.counterpartyId || '')).filter(Boolean))
      );

      ClientDiscountsDb.pruneCounterpartiesNotIn(uniqueCpIds);

      // Fetch active discounts in small parallel batches of 5
      const BATCH_SIZE = 5;
      for (let i = 0; i < uniqueCpIds.length; i += BATCH_SIZE) {
        const batch = uniqueCpIds.slice(i, i + BATCH_SIZE);
        await Promise.all(
          batch.map(async (cpId) => {
            try {
              const res = await apiClient.get<ActiveClientDiscount[]>(
                `/client-price-documents/discounts/${cpId}`
              );
              const list = Array.isArray(res.data) ? res.data : [];
              ClientDiscountsDb.replaceDiscountsForCounterparty(cpId, list);
            } catch {
              // Keep existing cached rows for this client if single fetch fails
            }
          })
        );
      }
      console.log(`[ClientDiscounts] Synced active discounts for ${uniqueCpIds.length} clients.`);
    } catch (error) {
      console.log('[ClientDiscounts] Bulk sync skipped (offline or unavailable):', error);
    }
  },
};
